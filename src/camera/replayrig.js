// v7.7: the three.js side of the last-ball replay. Pure pose capture and apply over a fixed list of scene nodes.
import { FLOATS } from './replay.js';

/** Every node under `roots`, in a stable order. */
export function collectNodes(roots) {
  const out = [];
  for (const r of roots) if (r) r.traverse((o) => out.push(o));
  return out;
}
export const frameSize = (nodes) => nodes.length * FLOATS;

/** Write the nodes' local transforms into `slot`. */
export function capture(nodes, slot) {
  let o = 0;
  for (const n of nodes) {
    const p = n.position, q = n.quaternion, s = n.scale;
    slot[o] = p.x; slot[o + 1] = p.y; slot[o + 2] = p.z;
    slot[o + 3] = q.x; slot[o + 4] = q.y; slot[o + 5] = q.z; slot[o + 6] = q.w;
    slot[o + 7] = s.x; slot[o + 8] = s.y; slot[o + 9] = s.z;
    slot[o + 10] = n.visible ? 1 : 0;
    o += FLOATS;
  }
}

/** Put the nodes back into the pose in `frame`. */
export function apply(nodes, frame) {
  let o = 0;
  for (const n of nodes) {
    n.position.set(frame[o], frame[o + 1], frame[o + 2]);
    n.quaternion.set(frame[o + 3], frame[o + 4], frame[o + 5], frame[o + 6]);
    n.scale.set(frame[o + 7], frame[o + 8], frame[o + 9]);
    n.visible = frame[o + 10] > 0.5;
    o += FLOATS;
  }
}
