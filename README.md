# Prime Time engine

The sport-agnostic parts of Prime Time Cricket, as a versioned package (`@prime-time/engine`). Games depend on a tagged release:

```json
"@prime-time/engine": "github:SwagatamSarkar/prime-time-engine#v0.10.0"
```

and import by path under `src/`, for example `import { rand } from '@prime-time/engine/core/rng.js'`.

Games: [tennis](https://github.com/SwagatamSarkar/prime-time-tennis), [baseball](https://github.com/SwagatamSarkar/prime-time-baseball), [golf](https://github.com/SwagatamSarkar/prime-time-golf). The flagship [cricket](https://github.com/SwagatamSarkar/prime-time-cricket) keeps its own copy of this code and is not built from this repo.

See [ENGINE.md](ENGINE.md) for what is in the engine. The work plan is `docs/Prime Time finer output plan.md`.

## Releasing
1. Change the engine, run `npm test`, add a CHANGELOG entry, bump `version` in `package.json`.
2. Commit, then `git tag vX.Y.Z && git push origin main vX.Y.Z`.
3. In a game: `npm install github:SwagatamSarkar/prime-time-engine#vX.Y.Z`, run its tests, push.

Never push a game that depends on a `file:` path: CI cannot build it.

## npm 12 note
npm 12 blocks git dependencies by default. Games commit an `.npmrc` with `allow-git=root` (allows only the engine, which the game lists itself).
