# Prime Time engine: notes for Claude Code
This repo is only the engine. Games live in their own repos (tennis, golf, baseball, American football, and cricket for its figures) and pin a tagged release. Read `ENGINE.md`, then `CHANGELOG.md`, then `docs/Prime Time finer output plan.md`.

## Hard rules
1. The engine never imports a game or anything outside `src/` except `three` (`npm test` enforces it).
2. Engine code is pure or three.js only. All randomness goes through `core/rng.js`.
3. No third-party assets: everything is drawn or synthesised in code.
4. Add a module only when a second game needs it. Anything sport-flavoured takes the sport's data as an argument.
5. A change that games depend on needs a CHANGELOG entry, a version bump and a tag. Games upgrade at their own pace; do not break an old API without a major bump.
6. The cricket repo (`prime-time-cricket`) is never touched from here.

## Working style
- Run `npm test` before finishing. Say plainly what could not be verified (audio, real-GPU speed, touch, how motion looks).
- To try an engine change in a game before releasing, in the game run `npm install ../prime-time-engine`; switch back to a tag before pushing.
