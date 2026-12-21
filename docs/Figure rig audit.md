# Figure rig audit (phase 2, step 1)

Read-only audit of cricket `src/players/` (checkout at v9.7.0 plus main, read from `~/Games/Cricket/prime-time-cricket`; nothing there was changed). Nothing is moved yet. Line numbers are cricket's `humanoid.js` (749 lines) unless stated.

## Verdict
`humanoid.js` is mostly generic. About 80 percent of it is body, IK, shading, face, secondary motion and kit, and can move as is. Cricket-specific parts are a short, separable list (below). `animation.js` (1,161 lines) is almost all cricket (batting, bowling and fielding poses) and stays; only its pose blender, turn ease and pose shape are candidates.

## Generic: move to engine `figure/`
| Part | Where | Note |
| --- | --- | --- |
| Two-bone IK (`solveTwoBone`, `placeLimb`, `placeStripe`, `solveArm`, `solveLeg`) | 40-70, 540-580 | Pure maths on three.js vectors. |
| Torso, head, hips hierarchy; face (eyes, brows, 6 mouths, 5 expressions via `setFace`); hair styles; beard styles; ears and nose | 190-420 | Uses `looks.js` only for `stubbleColor`. |
| Build: height 0.95..1.06 and girth 0.9..1.15, left-hander mirror (`setMirror`, `applyBuild`) | 600-640 | Mirror is root `scale.x = -1`; any sport with left-handers needs it. |
| Detail switch (`setCharacterDetail`, `rigDetail`) | 8-12 | Module-global; a quality tier flips all figures. Becomes the detail-tier API. |
| Secondary motion springs (`setSecondaryMotion`, `secondaryStep`, `spring`) | 13-22, 417-450 | View only; honours Reduced motion. |
| Head tracking | 620-630 | Already uses `core/safe.js` (`headLookAngles`, `stepHead`), which is in the engine. |
| Rim light and half-Lambert wrap (`addRim`, `WRAP`), `?flatlight`, `?toon` outline, contact shadow blob | 60-130, 585 | Shading; sport-free. |
| Kit recolour (`setKit`): shirt, pants, skin, hair, trim, pattern, number, name, sleeves, wristbands, sponsor | 560-640 | Generic in shape; takes colours and strings. |
| `update(pose)` and pose fields: `hipsX/Y/Z, yaw, pitch, roll, handR/L, footR/L, lookAt, dt` | 620-640 | This is the rig's API. A tennis or baseball pose is a function that fills these fields. |
| Pose blender `makeBlender`, `lerpPose`, `makeTurnEase` | animation.js 26-95, 130 | Generic; belongs with the rig as pose blending. |

## Cricket-specific: stays in cricket (or becomes a prop or option)
- **`pads` option**: batter and keeper leg pads, straps, knee roll, pad-shaped shin profile, no knee ball (about 12 lines at 240-310). Becomes a generic `legwear` option or a cricket add-on part.
- **`helmet` with grille and peak, `hat`, `cap`, `turban`** (147-190). Cricket headwear; tennis needs a cap and visor, baseball a cap and helmet. Keep as named headwear parts a game can register.
- **`gloves`** (keeper and batter cream gloves, cuffs). Baseball needs a different glove; make it a prop.
- **Shirt back with name over number, sleeve trim, V-neck placket, hoops, trouser stripe**: cricket kit look, but reusable in shape. Keep the machinery (canvas back, trim), pass the look in.
- **Bat, ball, stumps** (animation.js `createBatter`, 136 on): props, stay in the game.
- **All of `animation.js` poses**: `SHOT_POSES`, `BOWL_ACTIONS`, `createBatter`, `createBowler`, `createFielder`, `BATTER_MODES`, walk speeds. Cricket.
- `teams.js` (436 lines, rosters, flags, sponsors, leagues), `kits.js`, `whites.js`, `looks.js` (`lookFor`, `HEADGEAR` for `umpire`), `hand.js`, `traits.js`, `reactions.js`: cricket data and rules. `stubbleColor` (looks.js:67) is the one function `humanoid.js` needs from them and should move with the rig.

## Things that will bite the extraction
1. **Limbs and shoes live in the scene, not under `root`** (`sceneMeshes`, `setVisible`, comment "v7.2"). Hiding or moving `root` alone leaves limbs behind. The replay recorder stores every scene node, so the engine rig needs these under one group, or an explicit list handed to the recorder.
2. **Node count.** A figure has many meshes (limbs, joints, stripes, face features merged per material, wrists, cuffs). Football's 22 and baseball's 9 fielders plus runners need the low-node tier from the plan; today's `detail` flag only hides face detail, it does not cut nodes.
3. **Module-global state** (`characterDetail`, `secondaryOn`, `rigDetail`, a shared `_contactMat`, `outlineMat`, `globalThis.__toon`). Fine in one game; in the engine it should be an explicit settings object, or a game that never calls it gets cricket's defaults. `?flatlight` and `?toon` read `location.search` at import time.
4. **Canvas use at build** (contact shadow, shirt back, pattern, sponsor). Tests need a canvas stub (tennis and baseball tests already do this).
5. **Body proportions are fixed** (`L = upperArm .38, foreArm .36, thigh .46, shin .46`, hips at 0.88 m): about 1.8 m. Tennis women and any child figure need `height`, which exists.
6. **Cricket facing convention**: local +z faces forward, +x is the figure's left; `createBatter` then rotates the root by 90 degrees. Tennis and baseball figures use their own conventions; a binder must convert.

## What tennis and baseball hold today
- Tennis `figures.js` (320 lines): `buildFigure`, `dress`, `uniform`, `pose(f, mode, ...)` with modes `stroke, serve, smash, volley, ...`, plus a ball. Rotation-posed shapes, no IK.
- Baseball `players.js` (164 lines): `buildFigure`, `dress`, `pose`, boxes and cylinders, rotation-posed.
- Both call `pose(fig, mode, { p, v, dt, t, ... })`. A binder with that same signature over the shared rig lets game code stay put while poses are rebuilt.

## Proposed engine `figure/` split
- `figure/rig.js`: `createFigure(scene, options)` returning what `createHumanoid` returns today (`root, hips, torso, head, update, setKit, setMirror, setFace, setVisible, lengths, joints`) plus an explicit `nodes()` list for the recorder.
- `figure/ik.js` (two-bone), `figure/blend.js` (`makeBlender`, `lerpPose`, `makeTurnEase`), `figure/shade.js` (rim, outline, contact shadow), `figure/settings.js` (detail tier, secondary motion, as an object rather than module globals).
- Headwear, legwear and gloves as registered parts, so cricket registers pads, helmet and keeper gloves, and a game can add a cap, visor or mitt.
- Cricket keeps `players/humanoid.js` as a thin binder that calls the engine and registers its parts.

## Tests and checks that guard the move
- Cricket unit tests touching the rig: `secondary.test.js` (41 lines), `player_looks.test.js` (71), `shot_poses.test.js` (32), also `kits`, `franchises_and_looks`. These run with `npm test` in the cricket repo.
- Browser tools, never run in this session: `tools/fingerprints.cjs` (hashes seeded scenario logs against `tools/fingerprints.json`; it compares sim logs, so it may not see a visual change), `tools/playershots.cjs`, `playersheet.cjs`, `playercompare.cjs`, `lookshots.cjs`, `poses.cjs`, `headshots.cjs`, `padcheck.cjs` (these capture images). They need `npm run build`, a preview server and Playwright.
- **Gap:** the fingerprint tool checks sim output, not the figure's look. A rig move that changes only drawing could pass it. The plan's gate ("identical after the move") needs a pixel or scene-graph comparison for figures too. Suggest a new engine test that builds every cricket role (batter, bowler, fielder, keeper, umpire) before and after and compares node counts, bounding boxes and joint positions for a fixed set of poses.

## Decisions for you
1. Do the extraction in the cricket repo (a branch there, which means changing it) or only copy the code into the engine and leave cricket on its own copy for now? The plan says the cricket repo is untouched; copy-only means the engine and cricket rigs diverge until cricket adopts the engine.
2. Who runs the browser tools before and after, and where is the reference recorded?
3. Is the low-node tier allowed to change the look (fewer limb parts) or must it match?
