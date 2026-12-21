// Pure: the shape of a touch entry in the event log, for any game. A game names its touch types and which of them are raw
// contact (analysis only: replay ignores them). Entry layout: [type, x, y, dx, dy, ms], all whole numbers so a replayed value
// equals the live one (a string `x` is kept: buttons use it as an id).

const r = (n) => (Number.isFinite(n) ? Math.round(n) : 0);

export function createTouchLog({ types, rawTypes = [] }) {
  /** Build a log value. */
  const touchEntry = (type, x = 0, y = 0, dx = 0, dy = 0, ms = 0) => [type, typeof x === 'string' ? x : r(x), r(y), r(dx), r(dy), r(ms)];
  /** A value that replay can use: a known type and six fields. */
  const validTouch = (v) => Array.isArray(v) && v.length >= 6 && types.includes(v[0]);
  /** True for the entries replay executes (everything except the raw contacts). */
  const isCommitted = (v) => validTouch(v) && !rawTypes.includes(v[0]);
  /** For a bug report: how many touch entries and the last few committed ones. */
  function touchSummary(inputs, last = 5) {
    const t = (inputs || []).filter((e) => Array.isArray(e) && e[1] === 'tch' && validTouch(e[2]));
    const committed = t.filter((e) => isCommitted(e[2]));
    return { total: t.length, committed: committed.length, last: committed.slice(-last).map((e) => `${e[0]}:${e[2].join(',')}`) };
  }
  return { touchEntry, validTouch, isCommitted, touchSummary };
}

/** Steps from index `cur` to `want` as +1 / -1 repeats, so a pointer target drives the same step calls the keys do. */
export function stepsBetween(cur, want) {
  const n = want - cur;
  return Array.from({ length: Math.abs(n) }, () => Math.sign(n));
}
