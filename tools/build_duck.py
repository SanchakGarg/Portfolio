"""Bundle the Open Duck Mini v2 URDF (link tree, joints, visual meshes, colours) into one classic
<script> data file for the portfolio's 3D viewer. Meshes are simplified by vertex clustering and
quantised so the file stays small and loads from file:// as well as over HTTP.

usage: python3 build_duck.py <dir with robot.urdf + its STLs> <out .js> [cell_mm]
Get the inputs from github.com/apirrone/Open_Duck_Mini, folder mini_bdx/robots/open_duck_mini_v2
(branch v2). Model: Open Duck Mini v2 by Antoine Pirrone and contributors, Apache-2.0.
"""
import base64, json, math, struct, sys, xml.etree.ElementTree as ET
from pathlib import Path
import numpy as np

src, out = Path(sys.argv[1]), Path(sys.argv[2])
cell = (float(sys.argv[3]) if len(sys.argv) > 3 else 0.7) / 1000.0
robot = ET.parse(src / 'robot.urdf').getroot()


def vec(s, default='0 0 0'):
    return [float(x) for x in (s or default).split()]


def quat_rpy(rpy):
    """URDF rpy (fixed X, then Y, then Z) -> quaternion [w, x, y, z]."""
    r, p, y = (a / 2 for a in rpy)
    cr, sr, cp, sp, cy, sy = math.cos(r), math.sin(r), math.cos(p), math.sin(p), math.cos(y), math.sin(y)
    return [round(v, 7) for v in (cr * cp * cy + sr * sp * sy, sr * cp * cy - cr * sp * sy,
                                  cr * sp * cy + sr * cp * sy, cr * cp * sy - sr * sp * cy)]


def origin(el):
    o = el.find('origin') if el is not None else None
    return (vec(o.get('xyz')), quat_rpy(vec(o.get('rpy')))) if o is not None else ([0, 0, 0], [1, 0, 0, 0])


def read_stl(path):
    d = path.read_bytes()
    if d[:5] == b'solid' and b'facet' in d[:300]:
        v = [list(map(float, l.split()[1:4])) for l in d.decode(errors='ignore').splitlines() if l.strip().startswith('vertex')]
        return np.array(v, dtype=np.float64).reshape(-1, 3, 3)
    n = struct.unpack('<I', d[80:84])[0]
    a = np.frombuffer(d, dtype=np.dtype([('n', '<3f4'), ('v', '<9f4'), ('a', '<u2')]), count=n, offset=84)
    return a['v'].astype(np.float64).reshape(-1, 3, 3)


def simplify(tris):
    pts = tris.reshape(-1, 3)
    keys = np.floor(pts / cell).astype(np.int64)
    uniq, inv = np.unique(keys, axis=0, return_inverse=True)
    inv = inv.reshape(-1)
    sums = np.zeros((len(uniq), 3)); np.add.at(sums, inv, pts)
    verts = sums / np.bincount(inv, minlength=len(uniq))[:, None]
    idx = inv.reshape(-1, 3)
    idx = idx[(idx[:, 0] != idx[:, 1]) & (idx[:, 1] != idx[:, 2]) & (idx[:, 0] != idx[:, 2])]
    used = np.unique(idx)
    remap = -np.ones(len(verts), dtype=np.int64); remap[used] = np.arange(len(used))
    return verts[used], remap[idx]


links = {l.get('name'): l for l in robot.findall('link')}
children = {}
for j in robot.findall('joint'):
    children.setdefault(j.find('parent').get('link'), []).append(j)
child_links = {j.find('child').get('link') for j in robot.findall('joint')}
root_link = next(n for n in links if n not in child_links)

used_meshes = set()


def body(link_name, joint=None):
    p, q = origin(joint)
    b = {'n': link_name, 'p': p, 'q': q, 'g': [], 'c': []}
    if joint is not None and joint.get('type') in ('revolute', 'continuous'):
        b['j'] = {'n': joint.get('name'), 'a': vec(joint.find('axis').get('xyz') if joint.find('axis') is not None else None, '1 0 0')}
    for v in links[link_name].findall('visual'):
        m = v.find('geometry/mesh')
        if m is None:
            continue
        name = m.get('filename').split('/')[-1]
        used_meshes.add(name)
        gp, gq = origin(v)
        rgba = v.find('material/color')
        c = [round(x, 3) for x in vec(rgba.get('rgba'))[:3]] if rgba is not None else [0.9, 0.9, 0.9]
        b['g'].append({'m': name, 'p': gp, 'q': gq, 'c': c})
    b['c'] = [body(j.find('child').get('link'), j) for j in children.get(link_name, [])]
    return b


tree = body(root_link)
meshes, raw, small = {}, 0, 0
for name in sorted(used_meshes):
    tris = read_stl(src / name)
    raw += len(tris)
    v, i = simplify(tris)
    small += len(i)
    lo, hi = v.min(0), v.max(0)
    span = np.maximum(hi - lo, 1e-9)
    qv = np.round((v - lo) / span * 65535).astype('<u2')
    it = '<u2' if len(v) < 65536 else '<u4'
    meshes[name] = {'lo': lo.round(6).tolist(), 'sp': span.round(6).tolist(), 'w': 2 if it == '<u2' else 4,
                    'v': base64.b64encode(qv.tobytes()).decode(), 'i': base64.b64encode(i.astype(it).tobytes()).decode()}

out.write_text('/* Open Duck Mini v2 by Antoine Pirrone and contributors (github.com/apirrone/Open_Duck_Mini, Apache-2.0),\n'
               '   built from its robot.urdf and simplified for the web by tools/build_duck.py. */\n'
               'window.DUCK = ' + json.dumps({'tree': tree, 'meshes': meshes}, separators=(',', ':')) + ';\n')
print(f'{len(meshes)} meshes, {raw} -> {small} triangles, {out.stat().st_size // 1024} KB')
