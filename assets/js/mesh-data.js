/* Decode the compact meshes written by tools/build_duck.py and tools/build_hexwall.py:
   base64 uint16 positions quantised over the bounding box (lo + q/65535 * sp), plus uint16/uint32 indices. */
import * as THREE from 'three';

const bytes = s => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u.buffer; };

export function decodeMesh(m) {
  const q = new Uint16Array(bytes(m.v)), pos = new Float32Array(q.length);
  for (let i = 0; i < q.length; i++) pos[i] = m.lo[i % 3] + (q[i] / 65535) * m.sp[i % 3];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(new THREE.BufferAttribute(m.w === 2 ? new Uint16Array(bytes(m.i)) : new Uint32Array(bytes(m.i)), 1));
  return g;
}

// Run fn(item) for each item while the browser is idle, so heavy one-off work (outline edges) never blocks a frame.
export function whenIdle(items, fn) {
  const idle = window.requestIdleCallback
    ? cb => requestIdleCallback(cb, { timeout: 300 })
    : cb => setTimeout(() => { const end = performance.now() + 8; cb({ timeRemaining: () => end - performance.now() }); }, 16);
  let i = 0;
  const step = deadline => {
    do fn(items[i++]); while (i < items.length && deadline.timeRemaining() > 2);
    if (i < items.length) idle(step);
  };
  if (items.length) idle(step);
}
