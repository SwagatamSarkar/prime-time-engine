// Series mode for any game: a best of N between two sides, its score, and the saved series. Pure.
// The sides are fixed when the series starts; only a finished match is added. A tied match counts for neither side. The
// series ends as soon as the side behind cannot draw level. A game supplies how to check two sides and how to clean one
// match result; the counting, the end rule, the score line and the saving are shared.

/**
 * @param {object} o
 * @param {string}   o.key           the storage key (cricket: 'cricket-series-v1')
 * @param {number[]} [o.lengths]     allowed series lengths
 * @param {(user: string, opp: string) => ({user: string, opp: string}|null)} o.sides  the two sides cleaned, or null when they cannot meet
 * @param {(m: object) => (object|null)} o.cleanMatch  a clean finished-match record ({ outcome: 'won'|'lost'|'tied', ... }) or null
 */
export function createSeries({ key, lengths = [3, 5], sides, cleanMatch }) {
  const def = lengths[0];
  const str = (v) => (typeof v === 'string' ? v : null);

  function newSeries({ user, opp, length = def, id }) {
    const s = sides(user, opp);
    if (!s) return null;
    return { id: String(id), user: s.user, opp: s.opp, length: lengths.includes(length) ? length : def, matches: [] };
  }

  /** { userWins, oppWins, ties, played, next, over, winner: 'user' | 'opp' | 'draw' | null } */
  function seriesState(s) {
    let userWins = 0, oppWins = 0, ties = 0;
    for (const m of s.matches) {
      if (m.outcome === 'won') userWins++;
      else if (m.outcome === 'lost') oppWins++;
      else ties++;
    }
    const played = s.matches.length, left = Math.max(0, s.length - played);
    const over = Math.abs(userWins - oppWins) > left || left === 0;
    const winner = !over ? null : userWins > oppWins ? 'user' : oppWins > userWins ? 'opp' : 'draw';
    return { userWins, oppWins, ties, played, next: over ? null : played + 1, over, winner };
  }

  /** The series with one finished match added; unchanged if it is already over or the result is unreadable. */
  function addMatch(s, result) {
    const m = cleanMatch(result);
    if (!m || seriesState(s).over) return s;
    return { ...s, matches: [...s.matches, m] };
  }

  /** A clean series, or null if `raw` is not one. Matches past the deciding one are dropped. */
  function normalizeSeries(raw) {
    if (!raw || typeof raw !== 'object' || !lengths.includes(raw.length) || !Array.isArray(raw.matches)) return null;
    const base = newSeries({ user: raw.user, opp: raw.opp, length: raw.length, id: str(raw.id) || 'series' });
    return base && raw.matches.reduce(addMatch, base);
  }

  /** One line for the score, e.g. "India lead 2-1", "Series level 1-1", "India win the series 3-1". */
  function scoreLine(s, names) {
    const st = seriesState(s);
    const hi = Math.max(st.userWins, st.oppWins), lo = Math.min(st.userWins, st.oppWins);
    const ties = st.ties ? ` (${st.ties} tied)` : '';
    if (st.userWins === st.oppWins) return `Series ${st.over ? 'drawn' : 'level'} ${hi}-${lo}${ties}`;
    const who = st.userWins > st.oppWins ? names.user : names.opp;
    return `${who} ${st.over ? 'win the series' : 'lead'} ${hi}-${lo}${ties}`;
  }

  function loadSeries(storage) {
    try { return normalizeSeries(JSON.parse(storage.getItem(key) || 'null')); } catch { return null; }
  }
  /** Saves the series, or removes it when `s` is null. */
  function saveSeries(storage, s) {
    try {
      if (s) storage.setItem(key, JSON.stringify(s)); else storage.removeItem(key);
      return true;
    } catch { return false; }
  }

  return { SERIES_KEY: key, SERIES_LENGTHS: lengths, newSeries, seriesState, addMatch, normalizeSeries, scoreLine, loadSeries, saveSeries };
}
