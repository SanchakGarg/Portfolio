/* Open Duck Mini v2 viewer.
   Model: Open Duck Mini v2 by Antoine Pirrone and contributors (github.com/apirrone/Open_Duck_Mini, Apache-2.0),
   bundled into assets/data/duck-data.js by tools/build_duck.py. */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const DATA = window.DUCK;
const root = document.querySelector('[data-duck]');
const canvas = root && root.querySelector('canvas');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

let renderer = null;
if (root && canvas && DATA) {
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); } catch (e) { renderer = null; }
}

if (renderer) {
  root.classList.add('ready');
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.01, 10);
  camera.up.set(0, 0, 1);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x6a6290, 1.7));
  const sun = new THREE.DirectionalLight(0xffffff, 2.4);
  sun.position.set(0.6, -0.8, 1.2);
  scene.add(sun);

  const ramp = new THREE.DataTexture(new Uint8Array([95, 95, 95, 255, 180, 180, 180, 255, 255, 255, 255, 255]), 3, 1);
  ramp.minFilter = ramp.magFilter = THREE.NearestFilter; ramp.needsUpdate = true;

  const bytes = s => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u.buffer; };
  const geoCache = {};
  function geometry(name) {
    if (geoCache[name]) return geoCache[name];
    const m = DATA.meshes[name];
    const q = new Uint16Array(bytes(m.v)), pos = new Float32Array(q.length);
    for (let i = 0; i < q.length; i++) pos[i] = m.lo[i % 3] + (q[i] / 65535) * m.sp[i % 3];
    const idx = m.w === 2 ? new Uint16Array(bytes(m.i)) : new Uint32Array(bytes(m.i));
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.computeVertexNormals();
    const edges = new THREE.EdgesGeometry(g, 35);
    return (geoCache[name] = { g, edges });
  }

  const lineMat = new THREE.LineBasicMaterial({ color: 0x17142e });
  const mats = {};
  const material = c => {
    const k = c.join(',');
    if (!mats[k]) { const col = new THREE.Color().setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace); mats[k] = new THREE.MeshToonMaterial({ color: col, gradientMap: ramp }); }
    return mats[k];
  };

  const joints = {};
  function build(b, parent) {
    const g = new THREE.Group();
    g.position.fromArray(b.p);
    g.quaternion.set(b.q[1], b.q[2], b.q[3], b.q[0]);
    if (b.j) joints[b.j.n] = { g, base: g.quaternion.clone(), axis: new THREE.Vector3().fromArray(b.j.a).normalize(), angle: 0, target: 0 };
    b.g.forEach(geo => {
      const { g: gg, edges } = geometry(geo.m);
      const mesh = new THREE.Mesh(gg, material(geo.c));
      mesh.position.fromArray(geo.p);
      mesh.quaternion.set(geo.q[1], geo.q[2], geo.q[3], geo.q[0]);
      mesh.add(new THREE.LineSegments(edges, lineMat));
      g.add(mesh);
    });
    b.c.forEach(c => build(c, g));
    parent.add(g);
    return g;
  }
  const duck = new THREE.Group();
  const trunk = build(DATA.tree, duck);
  scene.add(duck);

  // centre the duck and sit it on a ground shadow
  const box = new THREE.Box3().setFromObject(duck), size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
  duck.position.set(-mid.x, -mid.y, -box.min.z);
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(Math.max(size.x, size.y) * 0.55, 48), new THREE.MeshBasicMaterial({ color: 0x17142e, transparent: true, opacity: 0.16, depthWrite: false }));
  shadow.scale.set(1, 0.7, 1); shadow.position.z = 0.0005;
  scene.add(shadow);

  const look = new THREE.Vector3(0, 0, size.z * 0.48);
  const dist = Math.max(size.x, size.y, size.z) * 2.55;
  camera.position.set(dist * 0.75, -dist * 0.62, size.z * 0.9);
  const controls = new OrbitControls(camera, canvas);
  controls.target.copy(look);
  controls.enableZoom = false; controls.enablePan = false; controls.enableDamping = true;
  controls.minPolarAngle = 0.5; controls.maxPolarAngle = 1.62;
  controls.autoRotate = !reduce; controls.autoRotateSpeed = 1.1;
  canvas.style.touchAction = 'pan-y';
  if (matchMedia('(pointer: coarse)').matches) controls.enabled = false;
  controls.update();

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize); resize();

  // ---- poses. Signs are per joint because the left and right legs are mirrored.
  const S = { left_hip_pitch: 1, left_knee: 1, left_ankle: 1, right_hip_pitch: -1, right_knee: -1, right_ankle: -1, left_hip_roll: 1, right_hip_roll: 1 };
  const set = (n, a) => { if (joints[n]) joints[n].target = a * (S[n] || 1); };
  let mode = 'idle', t0 = performance.now() / 1000;
  const modes = {
    idle(t) {
      const bend = 0.18;
      ['left', 'right'].forEach(s => { set(s + '_hip_pitch', bend); set(s + '_knee', -bend * 2); set(s + '_ankle', bend); });
      set('neck_pitch', 0.1 * Math.sin(t * 0.9)); set('head_pitch', -0.08 * Math.sin(t * 0.9)); set('head_yaw', 0.25 * Math.sin(t * 0.55));
      return 0.004 * Math.sin(t * 1.8);
    },
    waddle(t) {
      const w = t * 5.2, a = Math.sin(w), c = Math.cos(w);
      set('left_hip_roll', 0.12 * a); set('right_hip_roll', 0.12 * a);
      const legs = { left: a, right: -a };
      for (const s in legs) {
        const ph = legs[s], lift = Math.max(0, -Math.cos(w + (s === 'left' ? 0 : Math.PI)));
        set(s + '_hip_pitch', 0.22 + 0.32 * ph + 0.18 * lift);
        set(s + '_knee', -0.44 - 0.55 * lift);
        set(s + '_ankle', 0.22 - 0.32 * ph + 0.37 * lift);
      }
      set('neck_pitch', 0.05 * c); set('head_yaw', -0.1 * a); set('head_roll', 0.08 * a);
      return 0.006 * Math.abs(c);
    },
    look(t) {
      ['left', 'right'].forEach(s => { set(s + '_hip_pitch', 0.18); set(s + '_knee', -0.36); set(s + '_ankle', 0.18); });
      const k = (t % 6) / 6, seq = [0.6, 0.6, -0.6, -0.6, 0, 0];
      const i = Math.floor(k * 6), f = k * 6 - i, yaw = seq[i] + (seq[(i + 1) % 6] - seq[i]) * Math.min(1, f * 3);
      set('head_yaw', yaw); set('neck_pitch', 0.15 * Math.sin(t * 1.3)); set('head_pitch', -0.25 + 0.15 * Math.sin(t * 2.1)); set('head_roll', 0.15 * Math.sin(t * 0.8));
      return 0;
    },
  };
  root.querySelectorAll('[data-mode]').forEach(b => b.addEventListener('click', () => {
    mode = b.dataset.mode; t0 = performance.now() / 1000;
    for (const n in joints) joints[n].target = 0;
    root.querySelectorAll('[data-mode]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
  }));
  window.duckView = { joints, camera, controls }; // handy for poking at it from the console

  const q = new THREE.Quaternion();
  let visible = true;
  new IntersectionObserver(e => { visible = e[0].isIntersecting; }).observe(root);
  function tick() {
    requestAnimationFrame(tick);
    if (!visible) return;
    const t = performance.now() / 1000 - t0;
    const bob = reduce ? 0 : modes[mode](t);
    for (const n in joints) {
      const j = joints[n];
      j.angle += ((reduce ? 0 : j.target) - j.angle) * 0.15;
      j.g.quaternion.copy(j.base).multiply(q.setFromAxisAngle(j.axis, j.angle));
    }
    trunk.position.z = DATA.tree.p[2] + bob;
    controls.update();
    renderer.render(scene, camera);
  }
  tick();
}
