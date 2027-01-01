# Prime Time engine

The sport-agnostic parts of Prime Time Cricket, extracted into `packages/engine` (`@prime-time/engine`) so a second game can use them. This is a fork: the original `prime-time-cricket` repo is untouched. **Gameplay is unchanged**: every cricket test passes (742), plus 23 engine tests, 2 template tests, 27 golf tests and 19 baseball tests (at the extraction; as of v0.10.0 the engine has 32 tests, tennis 38, baseball 20 and golf 39).

## Layout

```
src/        the engine modules (this repo is the package root; import paths are the paths under src/)
test/       engine tests, including the boundary test
docs/       the finer-output plan (with its status) and the figure rig audit
```

The games live in separate repos and depend on a tagged release of this one: `prime-time-tennis`, `prime-time-baseball` and `prime-time-golf`. Cricket (`prime-time-cricket`) is the flagship: since its 9.9.0 it takes its figures from here (`figure/rig.js`, with its gear, and `figure/gait.js`, pinned at v0.24.0) and keeps its own copy of everything else.

Up to v0.8.0 everything lived in one monorepo. The sections from "What stays in the cricket game" to "Verified, and not verified", apart from "Rules", are the record from that time: the `games/...` paths and the commands are the monorepo's, not this repo's.

Use it from a game as `import { rand } from '@prime-time/engine/core/rng.js'`.

## What the engine holds (48 modules)

The pattern for anything sport-flavoured: the engine holds the generic code, or a factory that takes the sport's data; the game keeps a thin *binder* file with the old name and exports, so callers and tests did not change.

| Folder | Module | What it gives you |
| --- | --- | --- |
| `core/` | `rng.js` | Seeded RNG: `seedRandom`, `rand`, `forkRng(seed, salt)`, `toSeed`, `drawCount`. The base of replays, daily seeds and shareable links. |
| | `safe.js`, `layout.js`, `padnav.js`, `hints.js`, `esc.js` | NaN guards for rigs, phone/portrait rules, gamepad menu navigation, hint markup, the one HTML escape. |
| | `eventlog.js` | Event log, fingerprint and `describeLog(log, unit)`; the `game` option names the log. |
| | `states.js` | `createStates({ transitions, roleAllows, home, hasContext })`: a game state machine from a table. |
| | `input.js`, `pad.js`, `touchlog.js` | Key tables (`actionOf`, `slotOf`, `lineStep`), gamepad diffing (`padKeys`, `padDiff`), the touch log (`createTouchLog`, `stepsBetween`). |
| | `bugreport.js` | `createBugReport({ marker, title, describeRun })`: the copyable report, error capture and device lines. |
| `render/` | `quality.js` | Low/Standard/High tiers, `pixelRatioFor`, the auto-lowering step for fanless laptops, consoles and phones. |
| | `post.js`, `depth.js`, `fxrender.js`, `fxclock.js` | Tone-mapping pass, roof/stand depth shading, pooled sparks and rings, the slow-motion/hit-stop clock. |
| | `glguard.js`, `perf.js`, `framepace.js` | No-WebGL / lost-context panel, frame-time sampler, frame pacing. |
| `weather/` | `weather.js` | Weather presets as data (tints, fog, particles). |
| `scenery/` | `backdrop`, `cities`, `landmarks`, `skyline`, `skylife`, `terrain`, `lifeplan`, `rural` | Code-generated skylines, landmarks, terrain, rural dressing and moving life. |
| `stadium/` | `stadium.js` | The whole stadium builder. Options: `scoreboard {size, initial, keys, draw}`, `celebrations {kind: fx => ...}`, `sightscreens`. |
| | `venueregistry.js` | `createVenueRegistry({ venues, defaultId, continentOrder, countryContinent })` and `validateVenueBase`. |
| | `groundprofile.js`, `grounddress.js` | Per-ground profile generator (`createProfileFor(profiles, venues)`) and ground dressing. |
| | `crowd.js` | The crowd: `CrowdMood(rnd, { reactions, sides })`, detail tiers, `splitFor`, `sideOf`. |
| | `stadiumshape`, `stripes`, `turf` | Seating-bowl parameters, mowing stripes, procedural turf. |
| `audio/` | `audio.js` | The synth and crowd bed (`SoundFX`); a game extends it with its own hits. |
| `camera/` | `replay.js`, `replayrig.js` | Frame ring, bracket/blend, `createReplayTiming`, the replay camera rig. |
| | `lens.js` | `fovForAspect`, `lensFov`, `projectedHeightPx`, `screenY`, phone zoom. |
| | `figuresize.js` | `figureHeightPx` (how tall a player appears for a shot, 16:9 and portrait, with a cap), `vfovFromHfov`. |
| `menu/` | `worldmap`, `venuecard`, `mapzoom` | World map data and drawing, the venue card, the map zoom (`drawMapFrame`, `playMapZoom`). |
| `modes/` | `competition.js` | `shuffled`, `drawPots` (seeded pot draw), `roundRobin`. |
| | `series.js` | `createSeries({ key, lengths, sides, cleanMatch })`: best-of-N counting, end rule, score line, saving. |
| | `savecode.js` | `encodeSaveCode` / `decodeSaveCode`: text save with checksum, tolerant of wrapped lines. |
| | `share.js` | `dailySeed`, `makeShareHash`, `readShareParams`, `shareNote`, `dateKey`. |

## What stays in the cricket game, and why

Only code that is cricket in role, not just in vocabulary:

- `stadium/venues.js` (the 80 grounds with pitch conditions), the `PROFILES` data, `stadium/scoreboard.js` (cricket's score screen and celebrations), and the thin binders (`stadium.js`, `crowd.js`, `audio.js`, `camera/replay.js`, `core/*`, `modes/*`).
- Cricket rules in binders: the key and pad tables, `pressureOf`, `worthReplaying`, the batting/bowling sounds, the tournament's cup, league and net-run-rate tables, the save code's contents, and the daily match's setup.
- `audio/crowdaudio.js`, `audio/commentary.js`, `camera/broadcast`, `cutscene`, `flyover` (cricket geometry), and `hud/*` (score, charts, over breaks, intro cards).
- `match/pressure.js`, `ai/learn.js`, `ball/conditions.js`: sport-light, but named in cricket terms.

## Games on the engine

| Game | What it is | Engine modules it uses |
| --- | --- | --- |
| `games/cricket` | The full game, 15.6k lines on 5.8k lines of engine | most of the 48 |
| `games/baseball` | Prime Time Baseball, full 3 or 9 inning games, 14 parks, broadcast graphics, cutscenes and replay; about 7,000 lines of game code | `core/rng`, `core/states`, `core/esc`, `render/quality`, `render/glguard`, `render/fxclock`, `stadium/crowd` (mood and sides), `camera/replay` and `camera/replayrig` (frame ring, ball recorder), `audio/audio` (SoundFX subclass), `modes/share` |
| `games/tennis` | Prime Time Tennis, singles, doubles, two-player, challenges and a Grand Slam tour at four slams (hard, clay, grass), broadcast graphics, cutscenes and replay; about 3,000 lines of game code | `core/rng`, `core/states`, `core/esc`, `render/quality`, `render/glguard`, `render/fxclock`, `stadium/crowd` (mood and sides), `camera/replay` and `camera/replayrig`, `audio/audio` (SoundFX subclass), `modes/share` |
| `games/golf` | Prime Time Golf, three courses of six holes with terrain, about 2,300 lines of game code | `core/rng`, `core/states`, `core/esc`, `render/quality`, `render/glguard`, `camera/lens`, `audio/audio` (SoundFX subclass), `modes/share` (daily round and share links) |
| `games/_template` | The smallest game | `core/rng`, `render/quality`, `render/glguard` |

What the golf game showed about reuse: the *infrastructure* modules (seeds, screens, quality, the WebGL guard, sound, share links, camera lens) carried over with no changes. The *stadium* modules (stadium builder, crowd, replay, scenery, venues) did not apply, because golf has no stands or crowd; it draws its own hole from shapes (`view.js`). The ground is a height function plus shaped regions (`terrain.js`, `design.js`), the ball follows its slopes, and trees are solid. Ball flight and rolling are in `games/golf/src/sim.js`: they are a candidate for an engine `ball/` module if a third game (for example a baseball or football game) needs the same drag, bounce and surface rules. Not done now, by rule 4 below.

What the baseball game showed: the crowd mood model, replay recorder, fx clock, seeds, states, share links and sound base all carried over with **no engine change**. The stadium builder did not fit (a ballpark is a fan around home plate, not a cricket oval), so the park, wall, stands, skyline, sky and rain are game-local in `games/baseball/src/view.js`. Ball physics (pitch, bat, flight, fielding) are game-local too (rule 4). Cricket and baseball now both need a ball-flight-with-drag module, so that is a good candidate for extraction next.

What the tennis game showed: the same modules as baseball carried over with **no engine change**. The stadium builder did not fit (a tennis arena is a rectangular bowl around a small court), so the arena, crowd instancing, roof and skylines are game-local in `games/tennis/src/view.js` and `skyline.js`. The crowd mood and sides model, replay recorder and fx clock were reused as they are. Tennis and baseball now both build a crowd, a sky and a skyline game-locally; if a third game needs them, that is the case for moving them into the engine (rule 4).

## Rules

1. Games import the engine; the engine never imports a game (`npm run test:engine`).
2. Engine code is pure or three.js only, and anything random goes through `core/rng.js`.
3. Assets are code-generated: no third-party files ship.
4. Add a module to the engine only when a second game needs it and it passes rule 1 without edits.

## Commands

```
npm install                 once, at the root (workspaces)
npm run dev                 cricket in dev mode
npm run build               cricket build to games/cricket/dist
npm test                    engine, cricket and template suites
npm run dev:baseball        baseball in dev mode (build: npm run build:baseball)
npm run dev:golf            golf in dev mode (build: npm run build:golf)
npm run dev:tennis          tennis in dev mode (build: npm run build:tennis)
```

## Verified, and not verified

- Verified: all tests pass, `npm run build` succeeds for the cricket game and the template, the boundary test fails when an engine file imports a game and passes after removing it. For the second extraction (v0.2.0), before/after differential checks against the untouched original gave identical output for: the stadium scene graph and big-screen drawing on all 80 grounds, the event log, states, input, pad, touch and bug-report text, replay timing, the fx clock, camera maths, the crowd, venues and profiles, tournaments (many seeds, cup and league), series, save codes and share links. The one visible difference: the order of validation messages for a broken venue entry; the same messages appear.
- **Not run in the build session** (no browser could be installed there): `tools/smoke.cjs`, `tools/determinism.cjs` and `tools/fingerprints.cjs`. Run `npm run build && npx vite preview --port 5199` in `games/cricket`, then those three, before trusting replays across the move. The CI workflow already does the first two.

## Figures
`figure/rig.js`: the articulated player (two-bone IK arms and legs, face, hair, kit). The game gives `update()` a pose (hips, torso angles, hand and foot targets in the figure's own frame: +z forward, +x the figure's left) and attaches its own props. `setLod(0|1|2)` trades detail for nodes per figure (74, 51, 43 nodes); `setCharacterDetail` is the global quality tier. `setKit` takes `sleeves` ('long' | 'short'), `legwear` ('long' | 'shorts' | 'bare'), `shirtTrim: 'plain'` `headwear: 'none'` for a sports kit that holds up close, and `build: 'athletic'` (0.19) for figures seen large. `build: 'smooth'` (0.20, `figure/body.js`) draws one continuous skinned body in place of the stacked parts; with it, `figure` (0.21: 'man' | 'woman'), `design`, `neck`, `socks` and more `sleeves` dress it, `update({ shoeR, shoeL })` rolls the shoes and `setBackLight` adds a warm rim. `fit: 'loose'` (0.22) is a polo and trousers that hang off the body, and `face: 'sculpted'` a head with its face painted on the surface, easing expressions and a blink. `figure: 'athlete' | 'athleteMan'` (0.25) are sporting frames for a woman and a man, each with its own face. Since 0.26 two shoulder bones turn half way with each upper arm, so a raised arm keeps a rounder shoulder. `update` also takes `elbowR`/`elbowL`/`kneeR`/`kneeL` directions and `setKit` a `capColor` (0.23).

Beside the rig (0.23): `gait.js` (planted feet), `motion.js` (carried momentum, cross-fade, eased turn) and `props.js` (bat, batting helmet, glove, mitt). `gear.js` (0.24) is what `setKit({ pads, gloves, headwear: 'helmet', helmetColor })` puts on the figure.
