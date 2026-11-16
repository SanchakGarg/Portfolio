"""Bundle the Hexagon wall URDF placements + STL meshes into one classic <script> data file
so the portfolio's 3D viewer works when opened straight from disk (file://)."""
import base64, json, math, sys, xml.etree.ElementTree as ET
from pathlib import Path

src = Path(sys.argv[1])          # .../Hexagon_Calculator/hexagon
out = Path(sys.argv[2])          # .../Portfolio/assets/data/hexwall-data.js

def rpy_matrix(r, p, y):
    cr, sr, cp, sp, cy, sy = math.cos(r), math.sin(r), math.cos(p), math.sin(p), math.cos(y), math.sin(y)
    return [[cy*cp, cy*sp*sr - sy*cr, cy*sp*cr + sy*sr],
            [sy*cp, sy*sp*sr + cy*cr, sy*sp*cr - cy*sr],
            [-sp,   cp*sr,            cp*cr]]

def tf(origin):
    xyz = [float(v) for v in (origin.get('xyz', '0 0 0') if origin is not None else '0 0 0').split()]
    rpy = [float(v) for v in (origin.get('rpy', '0 0 0') if origin is not None else '0 0 0').split()]
    R = rpy_matrix(*rpy)
    return [R[0] + [xyz[0]], R[1] + [xyz[1]], R[2] + [xyz[2]], [0, 0, 0, 1]]

def mul(a, b):
    return [[sum(a[i][k] * b[k][j] for k in range(4)) for j in range(4)] for i in range(4)]

I = [[1,0,0,0],[0,1,0,0],[0,0,1,0],[0,0,0,1]]
root = ET.parse(src / 'robot.urdf').getroot()
parent_of = {j.find('child').get('link'): (j.find('parent').get('link'), tf(j.find('origin'))) for j in root.findall('joint')}

def world(link):
    if link not in parent_of:
        return I
    p, t = parent_of[link]
    return mul(world(p), t)

parts, meshes = [], set()
for link in root.findall('link'):
    W = world(link.get('name'))
    for vis in link.findall('visual'):
        mesh = vis.find('geometry/mesh').get('filename').split('/')[-1].replace('.stl', '')
        M = mul(W, tf(vis.find('origin')))
        col_major = [round(M[r][c], 6) for c in range(4) for r in range(4)]
        parts.append({'mesh': mesh, 'm': col_major})
        meshes.add(mesh)

stl = {m: base64.b64encode((src / 'assets' / f'{m}.stl').read_bytes()).decode() for m in sorted(meshes)}
out.write_text('/* Generated from SanchakGarg/Hexagon-generator (hexagon/robot.urdf + assets/*.stl). */\n'
               'window.HEXWALL = ' + json.dumps({'parts': parts, 'stl': stl}, separators=(',', ':')) + ';\n')
print(len(parts), 'parts;', {m: sum(p['mesh'] == m for p in parts) for m in meshes}, out.stat().st_size // 1024, 'KB')
