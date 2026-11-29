/* 3D views of the Hexagon node PCBs (GLB exported from KiCad). Loads lazily, needs HTTP. */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const root = document.querySelector('[data-pcb]');
const canvas = root && root.querySelector('canvas');
const status = root && root.querySelector('.pcb-status');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

function start() {
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); } catch (e) { status.textContent = '3D view needs WebGL.'; return; }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(renderer), 0.04).texture;
  scene.add(new THREE.HemisphereLight(0xffffff, 0x2a2550, 0.8));
  const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(3, 5, 4); scene.add(key);

  const camera = new THREE.PerspectiveCamera(30, 1, 0.001, 100);
  const controls = new OrbitControls(camera, canvas);
  controls.enableZoom = false; controls.enablePan = false; controls.enableDamping = true;
  controls.autoRotate = !reduce; controls.autoRotateSpeed = 1.4;
  canvas.style.touchAction = 'pan-y';
  if (matchMedia('(pointer: coarse)').matches) controls.enabled = false;

  const loader = new GLTFLoader();
  const cache = {};
  let current = null;

  function frame(obj) {
    const box = new THREE.Box3().setFromObject(obj), size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
    obj.position.sub(mid);
    const r = size.length() / 2;
    // boards are flat: look at the component side from above at an angle
    const thin = [size.x, size.y, size.z].indexOf(Math.min(size.x, size.y, size.z));
    const up = new THREE.Vector3().setComponent(thin, 1);
    camera.up.copy(up);
    const side = new THREE.Vector3().setComponent((thin + 1) % 3, 1);
    camera.position.copy(up.clone().multiplyScalar(r * 2.4).add(side.multiplyScalar(r * 1.6)));
    controls.target.set(0, 0, 0);
    controls.update();
  }

  // GLBs are pre-merged and quantised by tools/optimize_pcb.py (KHR_mesh_quantization, read natively by GLTFLoader)
  const pending = {};
  const fetchBoard = name => pending[name] || (pending[name] = new Promise((ok, fail) => loader.load(`../assets/models/circuits/${name}.glb`, gltf => {
    const obj = new THREE.Group(); obj.add(gltf.scene);
    ok(cache[name] = obj);
  }, undefined, fail)));
  const selected = () => root.querySelector('[data-board][aria-pressed="true"]').dataset.board;

  function show(name) {
    root.querySelectorAll('[data-board]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.board === name)));
    if (current) { scene.remove(current); current = null; }
    if (cache[name]) { current = cache[name]; scene.add(current); frame(current); status.hidden = true; return; }
    status.textContent = 'Loading the board…'; status.hidden = false;
    fetchBoard(name).then(obj => {
      if (selected() !== name) return;
      current = obj; scene.add(obj); frame(obj); status.hidden = true;
      // warm the other board so switching is instant
      root.querySelectorAll('[data-board]').forEach(b => { if (!cache[b.dataset.board]) fetchBoard(b.dataset.board).catch(() => {}); });
    }, () => { delete pending[name]; if (selected() === name) status.textContent = 'Could not load the board (open the site over http:// to see it).'; });
  }
  root.querySelectorAll('[data-board]').forEach(b => b.addEventListener('click', () => show(b.dataset.board)));

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize); resize();
  let visible = true;
  new IntersectionObserver(e => { visible = e[0].isIntersecting; }).observe(root);
  (function tick() { requestAnimationFrame(tick); if (!visible) return; controls.update(); renderer.render(scene, camera); })();
  show(root.querySelector('[data-board][aria-pressed="true"]').dataset.board);
}

if (root && canvas) {
  const io = new IntersectionObserver(e => { if (e[0].isIntersecting) { io.disconnect(); start(); } }, { rootMargin: '400px' });
  io.observe(root);
}
