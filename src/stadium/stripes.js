// v8.10, pure: the mowing pattern of a ground. Every ground gets its own from its id, so no two grounds are striped alike.
// A plan is { kind, width, angle, phase, contrast, rings }: kind 'along' (parallel to the pitch), 'across', 'diagonal', 'rings' (concentric) or
// 'checker'; width in metres of one band; contrast 0.6..1.0 of the base strength. No rendering here (see drawStripes in src/main.js).
import { lcg } from './turf.js';

export const STRIPE_KINDS = ['along', 'across', 'diagonal', 'rings', 'checker'];
// 'along' and 'rings' are the common ones on real grounds, so they come up more often.
const KIND_WEIGHTS = [0.28, 0.14, 0.16, 0.30, 0.12];

export function hashId(id) { let h = 2166136261; for (const ch of String(id)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; } return h >>> 0; }

export function stripePlan(id) {
  const r = lcg(hashId(id) ^ 0x9e3779b9);
  r(); r();
  let u = r(), kind = STRIPE_KINDS[0];
  for (let i = 0; i < KIND_WEIGHTS.length; i++) { if (u < KIND_WEIGHTS[i]) { kind = STRIPE_KINDS[i]; break; } u -= KIND_WEIGHTS[i]; }
  const width = kind === 'checker' ? 5 + r() * 3 : 3 + r() * 3.5;
  const angle = kind === 'diagonal' ? (r() < 0.5 ? 1 : -1) * (Math.PI / 4 + (r() - 0.5) * 0.5) : 0;
  return { kind, width: +width.toFixed(2), angle: +angle.toFixed(3), phase: +(r() * width * 2).toFixed(2), contrast: +(0.6 + r() * 0.4).toFixed(2) };
}

/** Which band (0 or 1) a ground point (x, z in metres, origin at the middle) falls in under a plan. */
export function bandAt(plan, x, z) {
  const w = plan.width;
  let v;
  switch (plan.kind) {
    case 'along': v = x; break;
    case 'across': v = z; break;
    case 'rings': v = Math.hypot(x, z); break;
    case 'diagonal': v = x * Math.cos(plan.angle) + z * Math.sin(plan.angle); break;
    case 'checker': return (Math.floor((x + plan.phase) / w) + Math.floor((z + plan.phase) / w)) & 1;
    default: v = x;
  }
  return Math.floor((v + plan.phase) / w) & 1;
}
