// A state machine as a table. Pure. A game lists, for each state, the states it may move to, and (optionally) a rule
// about who is playing; the engine answers `canChange`. A change that is not listed should still happen in the game (a
// gap in the table must never freeze a match): the game reports it, and the smoke and determinism runs fail on it.

/**
 * @param {Record<string,string[]>} transitions  from each state, the states it may move to. Any state may also return to `home`.
 * @param {(from:string,to:string,ctx:object)=>boolean} [roleAllows]  a rule on top of the table, used when the context sets it
 * @param {string} [home]  the state every state may return to
 * @param {(ctx:object)=>boolean} [hasContext]  true when `roleAllows` should be asked (default: ctx has a defined value)
 */
export function createStates({ transitions, roleAllows = () => true, home = 'menu', hasContext = (ctx) => Object.values(ctx).some((v) => v !== undefined) }) {
  const STATES = Object.keys(transitions);
  function canChange(from, to, ctx = {}) {
    if (!STATES.includes(from) || !STATES.includes(to)) return false;
    if (from === to || to === home) return true;
    if (!transitions[from].includes(to)) return false;
    return !hasContext(ctx) || roleAllows(from, to, ctx);
  }
  return { STATES, canChange };
}
