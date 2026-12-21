// v8.28 moving life in the sky, on the water and on the ring road: the plan, pure (no three.js, no Math.random, no sim `rand`).
// Everything comes from the ground's id and its skyline entry, so a ground always has the same sky. The 3D side is src/scenery/skylife.js.
import { hashSeed } from './skyline.js';
// `plan` is planSkyline's result ({ towers, landmarks }).

const frac = (id, key) => (hashSeed(id + ':' + key) % 100000) / 100000;
const BEACON_H = { 'tall-needle': 172, spire: 88, 'arts-centre': 98, 'sail-hotel': 110, 'cable-car-mast': 83 }; // metres at scale 1, to the top of the mast

/** @returns {{birds:{r,y,a,speed,dir,n}[], air:null|'aircraft'|'blimp', airA:number, boats:{strip:number,kind:string,x:number,z:number,speed:number,len:number}[], cars:number, beacons:{x,y,z,phase}[]}} */
export function planLife(plan, id) {
  const landmarks = (plan && plan.landmarks) || [], towerList = (plan && plan.towers) || [];
  const towers = towerList.length;

  // birds: two or three loose flocks crossing at different depths and heights
  const flocks = 2 + Math.floor(frac(id, 'flocks') * 2);
  const birds = [];
  for (let i = 0; i < flocks; i++) {
    birds.push({
      r: 120 + frac(id, 'br' + i) * 120, y: 34 + frac(id, 'by' + i) * 44, a: frac(id, 'ba' + i) * Math.PI * 2,
      speed: 0.012 + frac(id, 'bs' + i) * 0.014, dir: frac(id, 'bd' + i) < 0.5 ? -1 : 1, n: 5 + Math.floor(frac(id, 'bn' + i) * 5),
    });
  }

  // one aircraft over the big cities, a blimp over some of the others, nothing over the rest
  const pick = Math.floor(frac(id, 'air') * 4);
  const air = towers >= 14 ? (pick === 0 ? 'blimp' : 'aircraft') : (pick === 0 ? 'blimp' : pick === 1 ? 'aircraft' : null);

  // boats only on a sea or lake strip; `strip` indexes the strips in `landmarks` order (each is drawn at both ends of the ground)
  const strips = landmarks.filter((l) => l.id === 'sea-strip' || l.id === 'lake-strip');
  const boats = [];
  strips.forEach((s, si) => {
    const sea = s.id === 'sea-strip';
    const kinds = sea ? ['sail', 'cargo', 'ferry', 'sail', 'sail'] : ['sail', 'sail', 'ferry'];
    kinds.forEach((kind, k) => {
      const far = kind === 'cargo';
      boats.push({
        strip: si, kind, x: (frac(id, `bx${si}${k}`) * 2 - 1) * 150, z: far ? -22 + frac(id, `bz${si}${k}`) * 8 : -8 + frac(id, `bz${si}${k}`) * 46,
        speed: (far ? 1.2 : 2.2) * (frac(id, `bd${si}${k}`) < 0.5 ? -1 : 1) * (0.7 + frac(id, `bv${si}${k}`) * 0.6),
        len: kind === 'cargo' ? 38 : kind === 'ferry' ? 17 : 8,
      });
    });
  });

  // aviation lights on the tallest towers and masts (they blink red at dusk and night)
  const beacons = [];
  for (const t of towerList) if (t.h >= 16) beacons.push({ x: Math.cos(t.a) * t.r, y: t.h + 1, z: Math.sin(t.a) * t.r, phase: frac(id, 'bk' + beacons.length) });
  beacons.sort((p, q) => q.y - p.y);
  beacons.length = Math.min(beacons.length, 4);
  for (const l of landmarks) {
    const h = BEACON_H[l.id];
    if (h) beacons.push({ x: Math.cos(l.a) * l.r, y: h * l.scale + 1, z: Math.sin(l.a) * l.r, phase: frac(id, 'bl' + beacons.length) });
  }
  if (beacons.length > 8) beacons.length = 8;

  // a few cars on the ring road behind the stands
  const cars = towers >= 14 ? 12 : towers >= 8 ? 8 : 5;

  return { birds, air, airA: frac(id, 'aira') * Math.PI * 2, boats, cars, beacons };
}
