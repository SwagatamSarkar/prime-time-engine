# Prime Time engine

## About
The shared engine behind the Prime Time browser sports games, as a versioned package (`@prime-time/engine`). It holds what is the same in every sport: a seeded random source, game states, quality tiers and the WebGL guard, an articulated 3D figure rig (with an optional smooth, skinned body), stadium and crowd pieces, scenery (skylines, cities, terrain), cameras and replay, weather, sound, share links and menu helpers. Each game keeps its own rules, sim and look and imports only what it needs, by path.

It is plain JavaScript (ES modules) on [Three.js](https://threejs.org) 0.187 (a peer dependency). No build step, no third-party assets: everything is drawn or synthesised in code.

| Game | Repo | Play | Version | Engine pin | State |
| --- | --- | --- | --- | --- | --- |
| Tennis | [prime-time-tennis](https://github.com/SwagatamSarkar/prime-time-tennis) | [play](https://swagatamsarkar.github.io/prime-time-tennis/) | 0.36.1 | v0.23.0 | frozen: bug fixes only; a polish pass (0.37.0, engine v0.26.0) is on a local branch |
| Golf | [prime-time-golf](https://github.com/SwagatamSarkar/prime-time-golf) | [play](https://swagatamsarkar.github.io/prime-time-golf/) | 0.30.1 | v0.25.0 | paused: bug fixes; a polish pass (0.31.0, engine v0.26.0) is on a local branch |
| Baseball | [prime-time-baseball](https://github.com/SwagatamSarkar/prime-time-baseball) | [play](https://swagatamsarkar.github.io/prime-time-baseball/) | 0.41.0 | v0.24.0 | a polish pass (0.42.0, engine v0.26.0) is on a local branch |
| American football | [prime-time-american-football](https://github.com/SwagatamSarkar/prime-time-american-football) | [play](https://swagatamsarkar.github.io/prime-time-american-football/) | 0.10.0 | v0.25.0 | early build: teams, stadiums and a guided drive; no full game yet |
| Cricket (the flagship) | [prime-time-cricket](https://github.com/SwagatamSarkar/prime-time-cricket) | [play](https://swagatamsarkar.github.io/prime-time-cricket/) | 9.10.1 | v0.24.0 | figures only (`figure/rig.js` and `figure/gait.js`); the rest is still its own copy of this code. A polish pass (9.11.0, engine v0.26.0) is on a local branch |

The current release is **v0.26.0** ([what changed](CHANGELOG.md)): rounder shoulders on the smooth body when an arm is raised. An arm drawn across the chest still shows a knob at the top of the shoulder.

The table shows what is live from each game's `main`, as of Jan 1, 2027; a game's `package.json` is the source of truth.

## Using it
Depend on a tagged release, and import by path under `src/`:

```json
"@prime-time/engine": "github:SwagatamSarkar/prime-time-engine#v0.26.0"
```
```js
import { forkRng } from '@prime-time/engine/core/rng.js';
import { createFigure } from '@prime-time/engine/figure/rig.js';
```

## What is in `src/`
| Folder | What it does |
| --- | --- |
| `core/` | seeded RNG (`rng.js`: every random choice in a sim goes through it), state tables, input and gamepad, layout and safe areas, HTML escaping, event and bug-report logs, hint helpers |
| `figure/` | the articulated person (`rig.js`): two-bone IK arms and legs, face, hair, kit options (`setKit`), fingers (`hands: 'fist'`), level of detail (`setLod(0\|1\|2)`), secondary motion. `gait.js`, `motion.js` and `props.js` (0.23) are planted feet, pose blending and the baseball props; `gear.js` (0.24) is cricket's pads, gloves and grille helmet. `body.js` is the opt-in smooth body (`build: 'smooth'`): one skinned surface, men's and women's builds and sporting athlete frames (`figure: 'athlete' \| 'athleteMan'`, 0.25), detailed clothes, a sculpted face, a loose fit, rolling feet, and half-turning shoulder bones that keep a raised arm rounded (0.26). A game gives it a pose each frame and attaches its own props. See `docs/Figure rig audit.md` |
| `stadium/` | crowd mood and sides, stadium shape and builder, turf, ground dress, venue registry |
| `scenery/` | skylines, cities, landmarks, terrain, backdrops, sky life |
| `camera/` | lens helpers, replay recording and playback, the figure-size cap (`figuresize.js`) |
| `render/` | quality tiers, the WebGL-lost guard, frame pacing, depth, post and fx helpers |
| `weather/` | rain and weather state |
| `audio/` | a synthesised sound base class games extend |
| `modes/` | competition and series structure, share links and daily seeds, save codes |
| `menu/` | world map and venue card helpers |

`ENGINE.md` has the longer account (what moved out of cricket, what each game used, what stayed game-local and why). `CHANGELOG.md` lists every release.

## Rules
1. The engine never imports a game or anything outside `src/` except `three` (`npm test` enforces it).
2. Engine code is pure or Three.js only; all randomness goes through `core/rng.js`.
3. Add a module only when a second game needs it. Anything sport-flavoured takes the sport's data as an argument.
4. A change games depend on needs a CHANGELOG entry, a version bump and a tag. New behaviour is opt-in, so a game that has not upgraded looks the same.

## Releasing
1. On a feature branch, change the engine, run `npm test`, add a CHANGELOG entry, bump `version` in `package.json`.
2. Open a pull request and merge it once the checks pass. Never push straight to `main`.
3. From the updated `main`: `git tag vX.Y.Z && git push origin vX.Y.Z`.
4. In a game: `npm install github:SwagatamSarkar/prime-time-engine#vX.Y.Z`, run its tests, push.

To try a change before releasing, run `npm install ../prime-time-engine` in the game, and switch back to a tag before pushing: never push a game that depends on a `file:` path, because CI cannot build it. Documentation-only changes need no tag.

## npm 12 note
npm 12 blocks git dependencies by default. Games commit an `.npmrc` with `allow-git=root` (allows only the engine, which the game lists itself).
