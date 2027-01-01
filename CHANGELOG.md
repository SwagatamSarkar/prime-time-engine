# Changelog (engine)

## 0.27.0: the shoulder at the top of a swing, and far figures that read as people
- **The stubbed shoulder.** An arm raised across the body points almost straight away from its bind pose, where the shortest turn has no settled axis, so the half-turned shoulder bone pointed wherever the numbers fell. It now turns through a point forward and out, and the skin weights are evened out across the shoulder, which also removes a toothed edge.
- **Lite hands were balls.** `setLod(1)` and `setLod(2)` drew a sphere for each hand; they now draw a hand (smooth and classic builds), turned with the forearm.
- **Rounder lite meshes:** the smooth body's lite cell is 0.027 m (was 0.033) and coarse vertices are put back on the surface; classic limbs have 12 sides (was 10).
- **`setLod(2)` keeps the elbow and knee balls** (classic and athletic builds), so a far limb does not break at the joint: 43 nodes, was 39.
- **Cost per smooth figure (baseball fielder kit):** level 1 14,222 to 18,662 triangles, level 2 13,406 to 17,846; draw calls unchanged (15 and 10). Level 0 unchanged at 36,188 and 12.
- No API changes.
- Still there: a rounded lump behind the shoulder when an arm is held straight across the chest.
- Not verified: a real phone or GPU, or how it looks in motion.

## 0.26.0: rounder shoulders on the smooth body
- **Two shoulder bones (`shoulderR`, `shoulderL`)** turn half as far as the upper arm does from the trunk, and the trunk now blends to the arm through them over a wider span. A raised or overhead arm keeps a rounder shoulder instead of a stubbed, notched one.
- **Changes an existing look (smooth build only):** every smooth figure picks this up. The public API and the `classic` and `athletic` builds are unchanged.
- `figure.bones` has 12 entries; the first ten keep their order. A replay records the two new nodes like the others.
- **Only partly fixed:** an arm drawn across the chest still shows a knob at the top of the shoulder.
- Not verified: a real phone or GPU, or how it looks in motion.

## 0.25.0: sporting frames for men and women, each with its own face
For golf's two tours. Opt-in: a game that does not ask for them looks as it did on 0.24.0.
- **`setKit({ figure: 'athlete' | 'athleteMan' })`** on the smooth build: a woman's and a man's sporting frame, with a lower, smoother shoulder, closer sleeves and cleaner legs than `'woman'` and `'man'`.
- With `face: 'sculpted'` each has its own head and painted features: a tapered chin, small nose, larger eyes, lashes and fuller lips; or a broad jaw, a heavier brow ridge and straight brows.
- Not verified: a real phone or GPU, how they look in motion, running and strokes (golf shows a standing swing), tennis, baseball or cricket on this version.

## 0.24.0: cricket gear on the rig
Opt-in: a game that uses none of it looks as it did on 0.23.0.
- **`figure/gear.js`** (new): batting pads, batting and keeper gloves, and a helmet with an open grille.
- **`setKit({ pads, gloves: 'batting' | 'keeper' | 'none', headwear: 'helmet', helmetColor })`**: the rig places the gear from its solved joints, so it works on the smooth build, mirrors, follows height and girth, and is freed by `dispose()`. A lite figure (setLod 1 or 2) drops the straps, canes and finger rolls.
- Not verified: the gear in a game at camera distance, replays (a game must record the groups in `figure.body`), frame rate.

## 0.23.0: shared motion, baseball props, and a pose that can aim an elbow or a knee
For baseball's figure sample. Everything is new or opt-in: a game that uses none of it looks as it did on 0.22.0.
- **`figure/gait.js`** (from tennis): `makeGait`, `stepGait`, `cadence`. A planted foot stays put until it is picked up again.
- **`figure/motion.js`**: `makeCarry` (a change of pose carries momentum, from tennis), `makeBlender` (a timed cross-fade) and `makeTurnEase` (limits how fast a figure spins), the last two from cricket.
- **`figure/props.js`**: `buildBat`, `buildHelmet`, `buildGlove`, `buildMitt` and `wearOnHand`.
- **`update({ elbowR, elbowL, kneeR, kneeL })`**: the way an elbow (torso space) or a knee (figure space) points, for poses the default cannot draw, such as a cocked throwing arm.
- **`setKit({ capColor })`**: a cap of its own colour; without it the crown is the shirt's.
- **Not verified:** a real phone or GPU; tennis and golf on this version (they stay pinned to 0.22.0); the mitt in a game (nothing wears it yet).

## 0.22.0: a sculpted face, and a loose fit (polo and trousers)
For golf, whose camera comes close to one player.
- **`setKit({ face: 'sculpted' })`** on the smooth build: a head with eye sockets, a bridge and nostrils, cheekbones, lips, a chin and shaped ears. The eyes, lids, brows, lips and sideburns are painted on its surface in the shader, so nothing floats off the head. Expressions ease from one to the next (a grin and a roar show teeth), and the eyes blink. `figure: 'woman'` has its own head and lashes. The cap is shaped to the head, with a curved peak. `eyes` sets the iris colour. Fewer draws than the old face, and it stays on when character detail is off (Low). Default `'classic'`.
- The loose fit is for players who wear long trousers: until now the smooth body only had a shorts shape, so `legwear: 'long'` was painted on bare legs and read as tights.
- **`setKit({ fit: 'loose' })`** on the smooth build, with long trousers and sleeves: a shirt that hangs from the chest, wider and longer short sleeves, and straight trousers down to the shoe, with a belt, a buckle and a fly. No side panel or stripe. Works with `figure` 'any', 'man' and 'woman'. In shorts, a skirt or a tank it does nothing. Default `'fitted'`, as before.
- The rig's rim light is weaker on loose trousers: at full strength it turned dark cloth grey below the knee.
- **Changes an existing look (smooth build only):** the mouth sits 2 cm lower. The shaped head has a longer nose than the ball head, and the grin and the frown ran into it.
- **Not verified:** a real phone or GPU; tennis on this version (it takes only the mouth change unless it asks for the face); long sleeves in the loose fit; beards, moustaches and turbans on the sculpted head.

## 0.21.0: men's and women's builds, clothes in detail, rolling feet, a back light
All opt-in: a game that passes none of these looks as it did on 0.20.0.
- **`setKit({ figure: 'man' | 'woman' })`** on the smooth build: broader shoulders and a deeper chest, or narrower shoulders, a waist and wider hips. The joints are the same, so every pose fits both. Default `'any'`, the 0.20 body.
- **Clothes on the smooth build:** `sleeves: 'none'` (a tank with cut-in armholes) and `'cap'`; `neck: 'polo'` (collar, placket, buttons); `design` 1 to 6 (chest hoop, yoke, slash, pinstripes, fade, colour block); `socks: 'ankle'`; pockets and hem piping on shorts; shaped seams on the woman's top.
- **Shoes that roll:** `update({ shoeR, shoeL })`, each `{ pitch, yaw }`: heel up over a planted toe, toe up over a planted heel, and a planted foot may point away from the body.
- **`setBackLight({ color, strength })`**: a coloured rim from behind and above every figure. It never lights the ground.
- **Fix: replays of the smooth body.** Its bones held only world matrices, so `camera/replayrig.js` recorded nothing for them and a replayed player would have stood still. They are plain nodes under `body` now (10 more a figure), and `figure.bones` lists them.
- **Faster to build:** the mesher skips empty space; a body takes about 0.35 s here against 0.53 s before, with the same triangles.
- **Not verified:** a real phone; long sleeves and long legwear on the smooth build close up; cricket, baseball and golf (none asks for any of it).

## 0.20.0: a smooth body (opt-in), and lettering on left-handers
- `setKit({ build: 'smooth' })`, a sample for a game to judge: trunk and limbs are one skinned surface with no joins (`figure/body.js`), with slimmer proportions, and a shaped head, hair, hands and shoes. Same pose inputs; hands and feet go to the same targets (the shoulders and hips sit a few centimetres differently). Kit colours, short or long sleeves and legs, wristbands, the chest mark and the shirt back are painted on it; `legwear: 'bare'` draws a body with no shorts shape, for a skirt. The default, `'classic'`, and `'athletic'` are unchanged.
- **Fix:** the chest mark of a mirrored (left-handed) figure read backwards.
- The body is meshed in code the first time it is asked for (about 0.35 s on an Apple M2, then shared).
- **Not verified:** a real phone; long sleeves and long legwear; headwear and beards on the new head; knees can look lumpy in a deep bend.

## 0.19.2: fixes 0.19.1
- The `v0.19.1` tag does not parse (a comment swallowed the end of a line in `figure/rig.js`, and it was tagged over a failing test): use 0.19.2.

## 0.19.1: fewer shadow draws on the athletic build
- Only the waist of the added parts casts a shadow (the others lie on parts that already do).

## 0.19.0: an athletic build (opt-in)
- `setKit({ build: 'athletic' })`, for a game that shows its figures large: a shaped torso and waist, shorts and short sleeves that stand off the limb, a jaw, fuller hair and rounded shoes. Five more meshes a figure. The default, `'classic'`, is unchanged, so no existing game changes.
- **Not verified:** how it looks in cricket, baseball or golf (none asks for it); long sleeves and long legwear with the build (tennis uses short and shorts).

## 0.18.1: a smoother ponytail
- The 0.18.0 ponytail was a chain of balls that read as a braid from behind; it is now one smooth tail with a tie.

## 0.18.0: tied hair
- `setKit({ hairStyle })` takes `'ponytail'`, `'bun'` and `'braids'`. Each is one mesh, and it stays visible when character detail is off (Low), unlike the other styles. No existing style changes.
- **Not verified:** how the three look in cricket, baseball or golf (none asks for them yet).

## 0.17.1: cheaper anti-aliasing for the post chain
The `v0.17.0` tag is incomplete (it holds only an import, and `package.json` still says 0.16.0): use 0.17.1.
- `createPost(..., { samples, fxaa })`: MSAA samples (default 4, as before) and an FXAA last pass (default off). Measured on an Apple M2 with tennis at 1470x830, device ratio 2: ratio 2 with 4 samples was 31 to 34 ms a frame; ratio 1.5 with no samples and FXAA was about 13 ms. Tennis's High tier takes the second.
- **Not verified:** other GPUs.

## 0.16.0: the post chain's resolution cap is an option
- `createPost(renderer, scene, camera, { maxRatio })`: the most pixels per CSS pixel the post chain draws. Default 1, as before, so no existing caller changes. Tennis's High tier passes 2: at 1 its picture was softer than the tier below on a Retina screen.
- **Not verified:** frame rate of the post chain at ratio 2 on any GPU.

## 0.15.0: hands with fingers (opt-in), cheaper lite figures, two seam fixes
Look only; no pose or size change. From the comparison with cricket's players (tennis slice 2.1e): cricket's `humanoid.js` is behind this rig on face and limbs, so what makes its figures read better is kit, light and camera (tennis does those in the game); the rig gaps were the mitt hands and two seams.
- **`setKit({ hands: 'fist' })`** (default `'ball'`, unchanged): each hand becomes one merged mesh, a palm with four curled fingers and a thumb, turned to the forearm every frame (thumb on the inner side, also on a mirrored figure). Same node count; about 350 more triangles a hand. A lite figure (setLod 1 or 2) draws the mitt ball again.
- **Lite figures are cheaper:** `setLod(1)` and `setLod(2)` swap every limb to 10 sides and every joint and hand ball to 10 x 7 segments (built on first use, put back by `setLod(0)`). In tennis on court that is about 40,000 triangles fewer, which pays for the fingers.
- **Seam fixes (every kit):** the elbow ball is 0.0635 (was 0.057): the forearm's top disc (0.0608) poked out of the upper arm as a jagged ring; the knee ball is 0.081 (was 0.077): it nearly coincided with the thigh end (0.0756) and z-fought at the shorts hem.
- Not ported on purpose: cricket's `?toon` outline (a trial, off by default there, one more draw call per body mesh) and `?flatlight` (a debugging aid).
- Tests: `test/figure.test.js` (fist: same nodes, more triangles, hand turned, lite has fewer triangles, ball restored, mirror, dispose).
- **Not verified:** how the fist looks in cricket, baseball or golf (opt-in; the seam fixes do change them on a bump); hand shape at game distance on a phone; frame rate on any GPU.

## 0.14.0: close-up figure art pass (opt-in kit options plus smoother joints)
Look only; no pose or size change. Hand play on tennis (Dec 24, 2026) found the figure poor on a close shot (400 to 700 px tall), where the rig, drawn for a camera 15 to 20 m away, shows its seams.
- **New `setKit` options (defaults unchanged, so cricket-style kits look as before):** `shirtTrim: 'plain'` (no hoops or V-neck placket, and a longer, wider hem so no pelvis shows under the shirt); `sleeves: 'short'` (the sleeve ends mid upper arm in a clean ring and the cuff band is hidden; `'long'` as before; anything else is the old three-quarter sleeve); `legwear: 'shorts'` now ends mid thigh (it used to run to the knee and read as trousers). Short sleeves and shorts split the limb into two material zones (`limb(..., cut)` adds two geometry groups), so the join is a ring, not a zigzag where two shapes cross.
- **For every kit:** limbs 16 sides (was 12) and joint, shoulder and hand balls 16 x 12 (were 10 x 8 and 12 x 8), so the seams at shoulder, elbow and knee are smooth; elbow and knee balls are no wider than the limb ends they join (no lumps); eyes: smaller whites, larger pupils (less googly). `dispose()` handles a material list.
- Cost: about 1,100 more triangles a figure (7,300 to 8,400); no new nodes; two more draw calls on a figure with short sleeves or shorts.
- Tests: `test/figure.test.js` (plain shirt hides four bits and restores, the split limbs have two contiguous groups, defaults give whole-limb materials, dispose after the options). The legwear test counts list materials.
- **Not verified:** how any of it looks in cricket, baseball or golf (they pin older tags and take it only on a bump; the sixteen-side limbs and eyes change their look); hands are still plain mitts (no fingers or thumb); the face and skin shading were not redone; women's kit (a skirt over bare legs) and long sleeves at close range; frame rate.

## 0.13.0: a level of detail per figure
- `figure/rig.js`: `figure.setLod(level)` and `figure.lod`. 0 is the full figure (the default, unchanged). 1 (lite) takes the trim out of the scene graph: shirt hoops, V-neck plackets, collar, sleeve cuffs, wristbands, trouser stripes, shirt back, sponsor, pattern, ears, nose, catchlights and the turban. 2 (minimal) also drops the face (eyes, brows, mouth, stubble) and the elbow and knee balls, and the figure stops casting a shadow. Rig nodes per figure: 74, 51, 39 (meshes 63, 41, 31). Parts are removed from the scene graph (not just hidden), so they cost no matrix update and no draw call; `setLod(0)` puts them back, `dispose()` frees them either way.
- This is separate from `setCharacterDetail` (the global quality tier, which still only skips the fine face): a game picks a level per figure, for example lite for every player on a phone and minimal for officials and ball kids. No existing caller changes; cricket is untouched.
- Tests: `test/figure.test.js` (node counts fall by level, level 0 restores every part, a lite or minimal figure still poses and its hand still reaches, bad levels clamp, dispose after a level change empties the scene).
- **Not verified:** how a lite or minimal figure looks at game distance in any game (tennis checks it on frames next); frame rate on any GPU; a lite figure with a turban, a sponsor or a pattern (those parts are dropped, so a game that needs them keeps level 0).

## 0.12.1: hair on a bare head
- `setKit({ headwear: 'none' })` now also shows the top hair cap (it was always hidden under headgear, so a bare-headed figure looked bald on top). Capped and hatted figures are unchanged.
- **Not verified:** every hair style and colour on a bare head at game distance.

## 0.12.0: legwear and a bare head on the figure rig
- `figure/rig.js` `setKit`: `legwear: 'long' | 'shorts' | 'bare'` (trousers on thigh and shin, trousers on the thigh only, or skin all the way up for a skirt or dress; the trouser stripe shows only with 'long') and `headwear: 'none'` (no cap, no turban). Defaults are unchanged, so golf and every existing caller look the same. Added for tennis slice 2.1.
- Tests: `test/figure.test.js` (legwear counts the trouser-coloured limb meshes; headwear counts the visible head groups).
- **Not verified:** how 'shorts' looks (the thigh trousers run to the knee, so they read as long shorts), at game distance.

## 0.11.0: a better face on the shared figure rig
- `figure/rig.js` only, look only (no API change, no pose or size change). From a close-up render of the golfer's head: the hair no longer rings the whole head and hid the brows (the top cap now ends at brow height; the nape is the back and sides only); the cap peak sits on the cap's rim and droops forward (it floated above the band and tilted up); brows are rounded strokes; the resting mouth is a soft shallow arc (not a bar); the grin is slimmer; a bridge and tip on the nose; tapered sideburns; a catchlight on each pupil.
- Changes how tennis, baseball and golf figures look (cricket keeps its own copy).
- **Not verified:** how it looks at game distance in each game (checked only in a close-up render of the golfer's kit, in software GL), the other hairstyles, hats, beards, turbans and the Low-detail tier by eye; the games' fingerprints (view only, so they should not move).

## 0.10.0: shared figure rig
- New `figure/rig.js` (`createFigure(scene, options)`, `setCharacterDetail`, `setSecondaryMotion`) and `figure/color.js`, copied from cricket's `players/humanoid.js`. Left out: batting pads, helmet, keeper gloves, `?toon` and `?flatlight`. Limbs and shoes now sit in one `body` group, and there is a `dispose()`.
- Cricket is unchanged and keeps its own copy.
- Tests: `test/figure.test.js`.
- **Not verified:** no side-by-side pixel comparison with cricket's figures; there is no low-node tier yet (needed before soccer).

## 0.9.0: figure-size helper (camera standard, phase 1)
- New `camera/figuresize.js`: `figureHeightPx(shot, { heightM, cap, subject, shapes })` gives how tall a player appears for a camera shot (`pos`, `target` or `look`, `hfov` or `vfov`) at 1080p in 16:9 (1080 px high) and in portrait (1080x1920, so 1920 px high), built on `lens.js` `projectedHeightPx`. It returns `{ wide, portrait, distM, cap, over }`; `cap` is optional and `over` names the shapes taller than it. Also `vfovFromHfov`, `SHAPES` and `CRICKET_BROADCAST_PX` (110 to 130).
- Additive only; nothing existing changed. Games adopt it by bumping their pin.
- Tests: `test/figuresize.test.js`.
- **Not verified:** the helper's numbers against a rendered frame (they are maths, checked only against `projectedHeightPx`); cricket's 110 to 130 px figure is taken from the plan, not measured here. Distance is camera to subject in a straight line, so a tilted camera or a player off-centre is slightly different from what a render shows.

## 0.8.0: the engine in its own repo
- The engine moved out of the monorepo into this repo, so each game can live in its own repo and pin a tagged release. Cricket v9.7.0 display changes were ported in: `render/fxclock.js` (Reduced motion turns hit-stop, slow motion, shake and punch off), `render/fxrender.js`, `render/glguard.js` (`createRenderer`), `render/post.js` (split-tone grade, depth of field), `scenery/backdrop.js`, `cities.js`, `skylife.js`, `stadium/grounddress.js` and `stadium/stadium.js` (rim flags, light beams).
- **Not verified:** how the ported looks render (compare a night stadium with the standalone cricket build by eye).

# Earlier history (monorepo)


## 0.8.0: cricket brought up to v9.7.0
- `games/cricket` moves from v9.2.0 to v9.7.0 (polish parts one to three: ball look, whites and kits, floodlight shadows, secondary motion, screen finish, flags and bunting, tower lights, city glow, light beams, ball-tracking line, colour-blind cues, simguard, non-striker side). Done as a three-way merge (v9.2.0 base, this fork, v9.7.0) so the engine binders were kept; the standalone cricket repo was only read, never changed.
- **Engine changes (ports of upstream display changes):** `render/fxclock.js` `scaleProfile` (Reduced motion now turns hit-stop, slow motion, shake and punch fully off); `render/fxrender.js`, `render/glguard.js` (`createRenderer`), `render/post.js` (split-tone grade, depth of field); `scenery/backdrop.js`, `cities.js`, `skylife.js` (warm windows, floodlit landmarks, tower lights, city glow); `stadium/grounddress.js` and `stadium/stadium.js` (rim flags, light beams). The cricket binder `render/connect.js` gained `grassProfile` and `SIX_NUDGE`.
- Tests: engine 23, cricket 742 (the upstream suite is 755; 13 of its tests are the engine-owned `frame_pacing`, `layout`, `safe` and `turf` files that already live in `packages/engine/test`), template 2, golf 27, baseball 19, tennis 37. `npm run site` builds.
- **Not verified:** the cricket smoke, determinism and fingerprint tools (browser, not run); how the new looks render here (the engine ports are text merges, so a stadium or backdrop frame should be compared by eye with the standalone build); the engine test count was not raised for the new engine code.

## 0.7.1: one GitHub Pages site for every game
- `npm run site` builds every game and `scripts/assemble-site.mjs` puts them in `site/<game>/` with a landing page; `pages.yml` now publishes `site/` instead of the cricket build. The result is `https://<user>.github.io/<repo>/` with `/tennis/`, `/baseball/`, `/golf/` beside it.
- New games are one line in the `GAMES` list of the script. Cricket is only linked from the landing page (it keeps its own repo and site); remove its `url` and add a build to publish a copy here instead.
- `checks.yml` runs the tests and `npm run build:all`, so a game that does not build fails the check before deploy. The cricket-only browser jobs (smoke run, determinism, balance) and the "skip the browser checks" option are removed from the workflows; the cricket tools stay in `games/cricket/tools` and can be run by hand. Cricket's unit tests still run.
- New: `DEPLOY.md`, the deployment plan, and `CLAUDE.md`, the repo rules and commands for Claude Code sessions.
- Games already use relative asset paths and per-game storage keys (`tennis-*`, `baseball-*`, `cricket-*`), so they do not clash on one site. New games must prefix their keys.
- **No engine or game change.**

## 0.7.0: Tennis doubles, Grand Slam tour, two players, challenges
- **Doubles:** you and an AI partner against two AI players. Exactly one human; the partner and both opponents are AI. Four figures on court, wide doubles alleys, serve rotation across all four players, the server's partner at the net, partners kept apart, partner kit matches the team leader, names merged on the score bug (e.g. FER/MOR). You can take a ball off your partner by getting to it before they swing.
- **Two human players** on one keyboard (singles only): P1 WASD with F G H T Y and X, P2 arrows with J K L I O and Enter, one shared camera, gold and cyan rings under the players.
- **Line-call challenges:** 3 per set. Close calls (within 0.3 m of a line) can be wrong. Press X (Enter for P2) after a call to review it: slow-motion replay, a ball-mark graphic with millimetres and an IN or OUT verdict. An overturn is free, a wrong challenge costs one. Overturned faults replay the serve, overturned out calls give the point or a replay, overturned aces and winners are handled. The AI challenges too. A CHALLENGES row sits on the score bug.
- **Grand Slam tour** (`src/tour.js`, pure and tested): a calendar year of four slams, each an 8-player draw (quarter-final, semi-final, final) in your draw, seeded by points. You play your own matches, the rest are settled from ratings with a seeded RNG. Points 180 / 360 / 720 / 1300 carry over, losing plays out the slam, season table and summary (calendar slam, year-end No. 1). Progress is saved in localStorage.
- Menu: match type select (singles, doubles, two players) with partner and second opponent pickers, and a Grand Slam tour button. Tests: tennis 37.
- **No engine change.**
- **Not verified:** audio, a real GPU, how any of it feels to a person (play was driven by scripts through key events), touch devices, the browser announcer voice. Share links do not carry the doubles line-up. The challenge rate is a little high (about 2 per match) and has not been tuned by play.

## 0.6.0: Prime Time Tennis
- New game `games/tennis` on the engine: singles against an AI opponent, one set, a quick set or best of 3, at four Grand Slam venues in real cities with generic names and no real logos: Melbourne (hard, retractable roof), Paris (clay), London (grass, roof) and New York (hard, roof). Each has its own court surface and painted markings, a stadium bowl with crowd, umpire chair, line judges, ball kids, player chairs and parasols, a retractable roof that closes in rain, and a procedural city skyline in the right style.
- 16 fictional players (8 men, 8 women) with distinct styles and ratings per surface (baseline grinder, big server, serve and volley and so on). Easy, standard and pro assist and rookie, pro and champion difficulty.
- Controls: arrows or WASD move you and aim the shot; J topspin, K flat, L slice, I lob, O drop shot. Serving is a two-press toss and timing meter (J flat, K slice, L kick). Touch stick and buttons are included but untested on a device.
- Sim: fixed-step (120 Hz) seeded physics with spin, bounce by surface, net tape, line calls, a shot solver, a human-error model and an AI that plans intercepts. Full scoring (deuce, tie-breaks, sets), serve rotation and ends swapping, and a win-probability model. Tuned with `tools/balance.mjs` to tennis-like numbers (about 70% first serves in, 3 to 7% aces, 8 shots a point).
- TV presentation: fly-over and city shots, venue and matchup bumpers, player cards, a score bug with serve marker and a win-probability bar, serve speed tag, break and set point banners, a line-call close-up, commentary captions (optional browser voice), changeover and set-break scenes with stat cards, instant replays (automatic for aces, winners and long rallies) from the side and from above, and a trophy ceremony with confetti and final stat card.
- Sound is synthesised: racket and bounce by surface, net cord, line calls, rain, roof motor, fanfare.
- Daily match and share links (`#tennis=...`). Uses engine rng, states, esc, quality, glguard, fxclock, crowd mood and sides, replay, replayrig, audio and share. **No engine change.**
- Also fixed in baseball: the banner, bumper, replay tag and wipe lost their `position: fixed` when the script reset their class, so they could draw in the page flow instead of over the screen. The CSS now sets the position on those elements.
- Tests: tennis 17 (rules, win probability, full seeded matches at every venue, determinism, tennis-like statistics, view construction for every venue, camera shots, stage and broadcast). Whole workspace adds `npm test -w games/tennis`.
- **Not in the first cut:** player-chosen serve direction beyond holding a direction key. (Doubles, the tour, two players and challenges arrived in 0.7.0.)
- **Not verified:** audio (never heard, headless only), the look and speed on a real GPU (checked with headless software rendering, so the frame rate was never measured), real touch devices, how the controls feel to a person (play was only driven by a scripted bot through key events), the browser announcer voice.

## 0.5.0: Prime Time Baseball
- New game `games/baseball` on the engine. Full 3 or 9 inning game: you pitch and bat, an AI opponent does the other half, fielders and baserunners are all AI. Balls, strikes, outs, walks, errors, force and tag plays, runs scoring, extra innings, walk-off, a result screen.
- 14 ballparks in real US cities with generic names and no real stadium brands or logos: 8 major league (San Francisco, Chicago, St. Louis, New York, Atlanta, Denver, Phoenix, Houston) and 6 minor league (Raleigh and Omaha and Salt Lake City at Triple-A, Chattanooga at Double-A, Eugene and Dayton at Single-A). Each has its own fence shape, turf colours, crowd size and procedural city skyline (metropolis, lakefront, arch, bay, peaks, mesa, sunbelt, small town, grain, river bridge, pines, steeple). 14 clubs with real cities and fictional nicknames.
- Day, dusk and night with clear, overcast, rain and fog; stadium lights come on, rain streaks and thunder, fog and sky change with the choice. Menu has "auto" for time and weather (seeded).
- TV broadcast presentation: centre-field camera with named shots and cuts, score bug with count and bases, win-probability bar, strike-zone pitch tracker, pitch speed and type, batter and pitcher lower-thirds, line score, bumper cards, instant replay with tag and wipe, optional browser-speech announcer.
- Cutscenes: opening fly-over with LIVE, venue and matchup bumpers; half-inning orbit with line score; home-run sequence (bleachers then crowd, horn, organ); final card with Rematch, New game, Copy link. All skippable and switchable in the menu.
- Sound, all synthesised: bat crack, mitt pop, umpire calls, organ riffs, crowd (reacts to pressure), rain, thunder, chimes. Touch controls and portrait layout.
- Daily game and share links (`?a=&h=&i=&p=&t=&w=`). Uses engine rng, states, esc, quality, glguard, fxclock, crowd, replay, replayrig, audio and share. **No engine change.**
- Tests: baseball 19 (park data, geometry, flight, rules, win probability, determinism, 30 seeded full games, view construction for every park, time and weather, camera shots). Whole workspace: engine 23, cricket 714, template 2, golf 27, baseball 19. Seeded-sim balance over 30 nine-inning games: about 2.9 runs per team, 17% strikeouts, 6% walks, 2% home runs.
- **Not in the first cut:** stealing, bunting, pitching changes, pinch hitters, fielding or baserunning control, Home Run Derby.
- **Not verified:** audio (never heard; headless only), the look on a real GPU (checked with headless software rendering at low quality), real touch devices, the browser announcer, the home-run cutscene, replay, rain and human pitching and batting flows were only exercised in part. Cricket smoke, determinism and fingerprint tools were not run.

## 0.4.0: realistic golf courses
- Golf courses rebuilt. The ground has real elevation (a height function with fall, rolling hills, mounds, plateaus, bunker bowls, carved lakes, tilted and humped greens). The ball now follows it: bounces use the surface normal, rolling accelerates down slopes, putts break.
- Natural hole shapes: curved fairway ribbons with first cut, dogleg paths, irregular greens, fringe, kidney bunkers, ponds, creeks, island greens. A hole designer (`design.js`) turns a short spec into the shapes, a 2 m surface grid, trees and a validator (slopes, surfaces, length).
- Three courses of six holes, each with its own look and wind: Meridian Links (links), Cedar Ridge (parkland), Mesa Verde (desert). Tree kinds are pine, oak, palm, cactus, rock and shrub; trees are solid and stop low shots.
- New view: a 3D terrain mesh with a baked texture (mown stripes, fringe, bunker edges, shallow-water rings), water planes, instanced trees with shadow blobs, a sky dome with clouds, theme lighting and fog, a minimap, and a predicted-shot line.
- New HUD and controls: pin height above or below the ball, lie and slope, surface, a caddie on C (suggests a club, aim and power), course choice in the menu, best score per course, share links carry the course.
- Tests: golf 27 (was 16): terrain, slopes, trees, predicted shots, a caddie playing every hole of every course, view construction. Whole workspace: engine 23, cricket 714, template 2, golf 27. No engine change.
- Not run here: the game in a real browser (none available), so the look in 3D and the feel of the controls are unchecked. The painted ground textures and top-down layouts were rendered to images and checked by eye. Cricket smoke, determinism and fingerprint tools were not run.

## 0.3.0: Prime Time Golf
- New game `games/golf` on the engine: six holes (Meridian Links), four clubs, seeded wind, sand, water and out-of-bounds, sloped greens, a scorecard, a daily round and share links. Playable with keyboard, mouse drag or touch.
- Pure sim in `src/sim.js` (ball flight with drag and wind, bounce and roll by surface, cup capture, strokes and penalties, a flat-ground distance guide) and course data in `src/course.js`.
- Browser layer in `src/main.js` and `src/view.js`: the ground is painted from the hole's shapes onto one canvas texture, nothing is a file.
- Uses engine `rng`, `states`, `esc`, `quality`, `glguard`, `lens`, `audio` and `share`. No engine change was needed.
- Tests: golf 16 (physics, determinism, every hole finished by a computer player over 40 seeds, water, slope, putting, scoring, course data, view construction). Whole workspace: engine 23, cricket 714, template 2, golf 16.
- Not run here: the game in a real browser (none available), so the look and the feel of the controls are unchecked. The six holes were painted to an image and the layout checked by eye.

## 0.2.0: more extraction, a thinner game layer
- Engine grows from 26 to 48 modules. Game files that mixed generic code and cricket data now keep a thin binder with the same exports, so callers and tests are unchanged.
- Venues and stadium: `venueregistry`, `stadium` (scoreboard, celebration and sight-screen options), `groundprofile` generator, `grounddress`, `rural`, `crowd` base, `mapzoom`.
- Core: `eventlog`, `states`, `input`, `pad`, `touchlog`, `bugreport`.
- Presentation: `audio` synth base, `fxclock`, `replay`, `replayrig`, `lens`.
- Modes: `competition`, `series`, `savecode`, `share`.
- Tests: engine 23 (was 16), cricket 714, template 2; no cricket test edited.
- Differential checks against the original repo are identical except the order of validation messages for a broken venue entry (details in ENGINE.md).
- Not run here: smoke, determinism and fingerprint tools (no browser available).

## 0.1.0: engine extraction
- Forked from prime-time-cricket v9.2.0 (the original repo is untouched).
- npm workspaces: `packages/engine` (26 modules), `games/cricket` (the game, version unchanged at 9.2.0), `games/_template`.
- 119 imports rewritten to `@prime-time/engine/...`; no behavior change intended or made.
- Added `packages/engine/test/boundary.test.js` (the engine may not import a game), the template game and ENGINE.md.
- Tests: 727 before the split (714 + 13 moved to the engine), 732 now with the new boundary and template tests. Three tests changed paths only (esc, landmarks, release/version).
- CI: workflows run the browser tools from `games/cricket` and publish `games/cricket/dist`.
- Not run here: smoke, determinism and fingerprint tools (no browser available).
