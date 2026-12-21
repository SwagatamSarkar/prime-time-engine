// v9.2, pure: which control a D-pad press moves the focus to. `rects` are {x, y, w, h} boxes; `cur` is an index or -1.
// The nearest box whose centre lies in the pressed direction wins; sideways drift counts double so a press goes along its row or column.
export function pickNext(rects, cur, dir) {
  if (!rects.length) return -1;
  if (cur < 0 || cur >= rects.length) return 0;
  const c = (r) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });
  const a = c(rects[cur]);
  let best = -1, bestCost = Infinity;
  rects.forEach((r, i) => {
    if (i === cur) return;
    const p = c(r), dx = p.x - a.x, dy = p.y - a.y;
    const along = dir === 'right' ? dx : dir === 'left' ? -dx : dir === 'down' ? dy : -dy;
    if (along <= 1) return;
    const across = Math.abs(dir === 'left' || dir === 'right' ? dy : dx);
    const cost = along + across * 2;
    if (cost < bestCost) { bestCost = cost; best = i; }
  });
  return best < 0 ? cur : best;
}

/** The control to start on: the first one that is switched on or marked primary, else the first. */
export function startIndex(flags) {
  const i = flags.findIndex(Boolean);
  return i < 0 ? 0 : i;
}
