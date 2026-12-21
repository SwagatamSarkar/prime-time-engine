// Pure helpers for running a competition in any game: a seeded shuffle, the draw of a group stage from pots, and a
// round-robin schedule. A game keeps its own teams, results and tables (cricket: net run rate; football: goal difference).

/** A copy of `list` in an order set by `rng` (a seeded 0..1 source, so a draw can be repeated). */
export function shuffled(list, rng) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
/**
 * Pots by rating, one side from each pot per group. `field` is a list of ids (a multiple of the group count); `rank(id)` is a
 * rating (higher is better, ties keep the order in `field`); `rng` is a seeded 0..1 source (cricket: forkRng(seed, 'draw')).
 * Returns { A: [id, id, ...], B: [...], ... } with one side from each pot, best pot first.
 */
export function drawPots(field, rng, { rank, groupNames = ['A', 'B', 'C', 'D'], pots = 4 }) {
  const size = groupNames.length;
  const sorted = [...field].sort((a, b) => rank(b) - rank(a) || field.indexOf(a) - field.indexOf(b));
  const potLists = Array.from({ length: pots }, (_, p) => shuffled(sorted.slice(p * size, p * size + size), rng));
  return Object.fromEntries(groupNames.map((g, i) => [g, potLists.map((pot) => pot[i])]));
}

/** Circle method: every side meets every other once. Returns rounds of [home, away] pairs (the sides must be an even number). */
export function roundRobin(ids) {
  const n = ids.length, rest = ids.slice(1), rounds = [];
  for (let r = 0; r < n - 1; r++) {
    const row = [ids[0], ...rest];
    const pairs = [];
    for (let i = 0; i < n / 2; i++) {
      const a = row[i], b = row[n - 1 - i];
      pairs.push((i === 0 ? r % 2 === 0 : i % 2 === 0) ? [a, b] : [b, a]);
    }
    rounds.push(pairs);
    rest.unshift(rest.pop());
  }
  return rounds;
}
