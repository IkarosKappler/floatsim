
# Prompt
Start with the quick wins

>>
All four quick wins are done. The project builds and the page loads and renders without errors in headless Chrome. I haven't committed anything.

**1. Physics clock bug fixed** ([PhysicsHandler.ts](src/ts/components/PhysicsHandler.ts), [SceneContainer.ts](src/ts/components/SceneContainer.ts))
`PhysicsHandler.render()` no longer calls `clock.getDelta()`. The main loop now passes in its own `deltaTime`. With the demo on and the game started, a test object fell 14.1 units in 1.62 s, close to the 12.9 units of real-time free fall. With the old bug it would have barely moved.

**2. Ammo.js demo off by default**
- The demo's hidden terrain and test objects are only created with the URL param `physicsDemo=true`. Otherwise rendering starts straight away instead of waiting for Ammo to load.
- The demo code is kept, so you can still turn it on.
- I checked both variants. One error appeared in the demo run: the browser blocked audio. That came from my test starting the game from a script without a click, and isn't a bug in the game.

**3. FogHandler script path fixed** ([dist/main.html](dist/main.html))
`main.html` now loads `components/environment/FogHandler.js`. I removed the old `dist/components/FogHandler.*` files.

**4. Dead files removed** (with `git rm`, so `git checkout` can bring them back)
- `src/ts/utils/texture/CausticShaderMaterial.ts` and its shader `caustic_shader_material.glsl.ts`. Only the `…2` versions are used.
- `src/ts/dom/frontend/Test.tsx`. Nothing imported it.
- Their compiled files in `dist/` and their three `<script>` tags in `main.html`.

**Not touched:** `src/ts/components/_FloatingParticles_.ts_`. Your `.gitignore` excludes it, so it isn't in git and deleting it couldn't be undone. Delete it yourself if it's no longer needed.

**Pre-existing, not fixed:** the page requests `img/bgtile2.png`, which doesn't exist (404).

The next step from the list is the bundler migration. That's a bigger change, so you might want to commit this round first.






## Prompt
Please continue with: 3. SceneContainer does too much (791 lines)

Please split up the SceneContainer the way you recommend.


>>
`SceneContainer` is split up. It went from 796 lines to 357 and now mainly builds the parts and wires them together. The public API is unchanged, so none of the other ~20 files that use `SceneContainer` needed changes. The type check passes, and the game runs in headless Chrome.

**The new parts**

| File | Lines | Responsibility |
|---|---|---|
| [GameLoop.ts](src/ts/components/GameLoop.ts) | 76 | Reads the clock **once** per frame and passes the same time step to every registered system, in a fixed order |
| [GameWorld.ts](src/ts/components/GameWorld.ts) | 108 | The scene, lights, endless terrain, collidable objects and `getGroundDepthAt()` |
| [HudDataProvider.ts](src/ts/components/hud/HudDataProvider.ts) | 88 | Creates `hudData` from the URL params and updates it each frame (pitch, roll, speed, depth, pressure, temperature) |
| [LevelLoader.ts](src/ts/gamelogic/LevelLoader.ts) | 210 | The OBJ, Collada and FBX models, nav buoys, navpoints, the geometer and `Chapter00` |
| [SceneContainer.ts](src/ts/components/SceneContainer.ts) | 357 | Renderer, camera, cockpit, HUD, controls, game state (start, pause, chapter end, docking), resize |

The four frame systems run in this order: `simulation`, `hudData`, `render`, `gameLogic`. They're added to [dist/main.html](dist/main.html) before `SceneContainer.js`.

**Fixes that came with the split**
- **Another clock bug:** `SystemStatusFragment` called `clock.getElapsedTime()` up to three times per frame to blink its warning icons. Each call reset the shared clock, so the sub's time step got shorter while icons blinked. It now reads `clock.elapsedTime`.
- **The HUD was one frame behind:** the HUD data used to be updated *after* the HUD was drawn. It's now updated before.
- **The centre terrain tile was in `terrainSegments` twice.** The test now shows 9 unique tiles.
- **No jump after pausing rendering:** when rendering resumes after being switched off, the whole pause used to arrive as one big time step. `GameLoop` now discards that time.
- **Less duplicated code:** the two near-identical buoy loaders are now one. The three model loaders share one placement and callback helper. Per-frame allocations in the inclination calculations are gone.
- **Cleanup:** I removed the commented-out cube and helper code, the stray `fogDensity: 0.006;` statement, and the debug logging in level loading.

**Checked in headless Chrome**
- The page renders with no errors. All HUD fragments, the cockpit and the sonar show up.
- All 9 terrain tiles were generated, and all 6 navpoints exist: the three models, Nav A, Nav B and Anning Anchorage.
- After starting the game with set speed 5, the sub moved 12.2 units in 4 s, and the HUD speed matched the controls (4.48).

The one error in the test run was the browser blocking audio, because my test started the game without a click. That isn't a bug.

`SceneContainer` still owns the game state and the render order. If it grows again, the next candidate to pull out is a small `GameSession` class for start, pause, chapter end, docking and the shutter. Nothing is committed yet.



## Prompt
--- migrate build pipeline ---



>>
The game page now loads a single webpack bundle instead of roughly 80 hand-ordered `<script>` tags. Everything I tested in headless Chrome works the same as before.

**New commands**

| Command | What it does |
|---|---|
| `npm run build` | Type check (`tsc --noEmit`), then a production bundle, `dist/floatsim.bundle.js` (about 1 MB with all libraries) |
| `npm run build-dev` | Faster development bundle, not minified |
| `npm run watch` | Development bundle, rebuilt on every save |
| `npm run typecheck` | Type check only |
| `npm run build-legacy` | The old per-file `tsc` output, only for the test pages in `dist/tests/` |

**What changed**
- **[webpack.config.js](webpack.config.js):** rewritten. Entry is `src/ts/main.ts`. ts-loader now only transpiles (type checking is the separate `tsc` step) and outputs modern ES2019 modules instead of ES5/CommonJS. I removed the duplicate `webpack-dev.config.js`; it's replaced by `--mode development`.
- **Libraries from npm instead of globals:** three.js (same version, 0.150.1), its loaders, preact, axios, Tweakpane and Stats are now normal imports. `main.ts` no longer reads `globalThis["preact"]` or `window["Tweakpane"]`. Stats uses the three.js module, so the hand-written `Stats.d.ts` is gone.
- **rpg-dialogue-js:** its npm package only contains TypeScript sources, so the bundle uses the same compiled copy the page ran before. I moved it from `dist/lib/` to [vendor/rpg-dialogue-js/](vendor/rpg-dialogue-js/), so no build input lives in the output folder.
- **Two real bugs found:** `Chatper00.ts` and `MediaStorage.ts` used `import THREE from "three"`. three.js has no default export, so that only worked because of the fake `require`; in the bundle `THREE` would have been `undefined`. Fixed to `import * as THREE`.
- **[dist/main.html](dist/main.html):** only the stylesheets and `<script src="floatsim.bundle.js" defer>` remain.
- **Debug handle:** `globalThis.floatsim.sceneContainer` gives you access to the game from the browser console. The bundle has no other globals.

**Checked in headless Chrome**
- Only the bundle loads, and none of the old globals (`THREE`, `require`, `preact`, …) exist.
- The preact start screen renders.
- The OBJ, FBX and Collada models load, and all 9 terrain tiles and 6 navpoints are there.
- Tweakpane, Stats and the HUD work, and the sub moves (12.1 units in 4 s at set speed 5).
- Docking opens the station dialogue (rpg-dialogue-js with axios).
- The only errors were the browser blocking audio (my test started the game without a click), plus the 404s for `img/bgtile2.png` and the favicon, which were there before.

**Not done yet (step 2)**
1. **The four test pages** in `dist/tests/` still use the old setup: `module.js`, per-file output, and the UMD libraries in `dist/lib/`. They also reference `CausticShaderMaterial.js`, which I deleted as "dead" in the quick wins without noticing these pages. That causes only 404s, because their code doesn't use it, but I should have caught it. Once they're moved to the bundler too, the old output can go: `dist/components/`, `dist/utils/` and so on, `module.js`, `main.js`, `dist/lib/three`, `preact`, `tweakpane`, `axios` and `plotboilerplate`, plus the rollup scripts.
2. **Whether to track the bundle in git:** `dist/floatsim.bundle.js` is currently untracked. If you deploy by pulling the repo onto a server, commit it. Otherwise it should go in `.gitignore`.

Nothing is committed, and the Ammo.js removal from the previous step is also still uncommitted. This would be a good point to commit before step 2.



# Prompt
---Migrate the test pages


The four test pages now run on the bundler too, so step 2 is done. Each page loads one bundle, and the old build setup is gone. I opened all four pages and the game in headless Chrome: they render with no errors. The only 404s are the favicon and `/img/bgtile2.png`, which were already failing before. `npm run build` type-checks and builds without errors. Nothing is committed.

**The test scripts**
- They moved from `dist/tests/*.js` to [src/ts/tests/](src/ts/tests/) as TypeScript modules. I used `git mv`, so their history is kept.
- They now import three.js, OrbitControls, Stats, Tweakpane and the Perlin classes instead of relying on globals.
- `shader_test_fancy.js` and `shader_test_water.js` were identical. Both pages now share `shader_test.ts` and still differ only in their inline GLSL, which stays in the HTML.
- Two small fixes along the way:
  - **Perlin test:** offsets are now counted in grid cells (255 per tile), matching the earlier `PerlinHeightMap` change. The two tiles join without a seam.
  - **Perlin test:** the yellow box outlines used to pile up each time you changed a slider. They are now removed on each rebuild.
- I dropped some options that had no effect, such as the shader strings passed straight into `MeshBasicMaterial`. The shader code is still injected in `onBeforeCompile`, as before.

**Build setup**
- [webpack.config.js](webpack.config.js) has three more entries. They build to `dist/tests/perlinterrain_test.bundle.js`, `cutscene_test.bundle.js` and `shader_test.bundle.js`.
- Each test page now loads only its own bundle.
- [tsconfig.json](tsconfig.json) is now `noEmit`, so running plain `tsc` can no longer write per-file `.js` into `dist/`. Webpack still compiles normally.
- I removed the `build-legacy` script and the ~22 `rollup-*` scripts from `package.json`.

**Removed with `git rm`** (about 1,100 tracked files, all still in git history):
- the per-file compiled output: `dist/components`, `dom`, `gamelogic`, `io`, `utils`, `ts`
- `dist/main.js`, `dist/index.js`, their `.d.ts` and map files, and `dist/module.js`
- the old library copies in `dist/lib/`: three, preact, axios, plotboilerplate, tweakpane and `_Stats.js_`

**Left alone, for you to decide**
- 11 untracked leftovers in `dist/lib/`: some three.js postprocessing files and `_gup.js_`.
- The rollup packages are still listed in devDependencies. I only removed the scripts; you can uninstall the packages if you don't need them.
- `webpack-shader.config.js` looks like an obsolete leftover.
- The `start-ts` and `copy-libs` scripts look stale.
- `dist/favicon-256x256.png` is untracked; it wasn't created by me.
- **Generated bundles:** the four `*.bundle.js` files are untracked, along with their `.map` and `.LICENSE.txt` files. Decide whether to commit them, for example so the game runs straight from the repo, or add them to `.gitignore`.



# Prompt
Add dist to gitignore


>>
I added the bundles to [.gitignore](.gitignore) with these rules:

```
# webpack output (npm run build)
dist/**/*.bundle.js
dist/**/*.bundle.js.map
dist/**/*.bundle.js.LICENSE.txt
```

They cover `floatsim.bundle.js` and the three test bundles in `dist/tests/`. Git no longer lists any of them as untracked. The only untracked file left in dist is `dist/favicon-256x256.png`, which isn't mine.

Because the bundles aren't in git, anyone who checks out the repo has to run `npm run build` before `dist/main.html` or the test pages will load.



# Prompt
Remove the rollup dev dependencies


>>
I removed the rollup dev dependencies, and the build still passes (`npm run build` type-checks and builds without errors).

- **Removed from `devDependencies`:** `rollup` and `babel-preset-es2015-loose-rollup`. I uninstalled them with `npm uninstall`, so they're also gone from node_modules. There's no babel config in the project, so nothing else used the preset.
- **A mistake from the previous step:** when I removed the `rollup-*` scripts, my pattern also deleted four packages from `dependencies` in package.json: `rollup-plugin-babel`, `rollup-plugin-commonjs`, `rollup-plugin-node-resolve` and `rollup-watch`. They were rollup packages too, so I've now also uninstalled them properly. No rollup packages are left in node_modules.

`npm uninstall` also changed `package-lock.json`, but that file is in .gitignore.




# Prompt
??? Some cleanup stuff


>>
I removed both:

- **`webpack-shader.config.js`:** deleted with `git rm`. Nothing referenced it, it had no entry or output, and the `webpack-glsl` loader it used isn't installed.
- **`start-ts`:** removed from package.json. The remaining scripts are `typecheck`, `build`, `build-dev`, `watch`, `copy-libs`, `serve`, `server` and `test`.

`webpack-dev-server` is still listed in `dependencies`, and nothing uses it now. I can uninstall it.

`copy-libs` only runs `shx` with no arguments, so it does nothing and can go too.



## Prompt
Remove webpack-dev-server and the copy-libs script


>>
I removed both, and `npm run build` still completes without errors.

- **`webpack-dev-server`:** uninstalled with npm, so it's no longer in package.json or node_modules.
- **`copy-libs`:** removed from package.json. No `shx` package was listed, so there was nothing else to uninstall.

The scripts left are `typecheck`, `build`, `build-dev`, `watch`, `serve`, `server` and `test`.




## Prompt
Commit the bundler migration


>>
The bundler migration is fully committed now. You had already committed most of it yourself in `27a6e4f` "Migrating the build pipeline." and `12defaa` "Removing the rollup dependencies.". I committed what was left as `9d7c586` "Removing leftover build tooling after the bundler migration.":

- deleted `webpack-shader.config.js`
- removed the `start-ts` and `copy-libs` scripts and the `webpack-dev-server` dependency from `package.json`

I left these uncommitted on purpose:
- your edits to `changelogs/20261229-2-code-optimizations.md`
- the untracked `dist/favicon-256x256.png` and the files in `screenshots/`

Nothing is pushed; the commits are only on your local branch `20261222_tweaking_game_with_claude`.



# Prompt
???


>>
I split the submarine into a body, a controller and a camera rig, in a new folder [src/ts/components/submarine/](src/ts/components/submarine/). The physics and tuning values are unchanged. `npm run build` passes, and a headless test of the running game behaves as before. Nothing is committed yet.

**The three classes**
- **[SubmarineBody.ts](src/ts/components/submarine/SubmarineBody.ts)** is the boat itself. I used `git mv` from `SubmarineControls.ts`, so its history is kept. It holds the physics state, forces, the speed setting (`setSpeed`), and the ground and surface collision.
  - It's driven by a plain commands object (strafe, turn, pitch, ballast, boost, turn impulses from the mouse). It knows nothing about the keyboard, mouse or camera, so a future NPC sub can use it with an AI controller.
  - It keeps two poses: the physical one, which the simulation uses, and `hull`, which adds the visual banking, tilt, rocking and bobbing. An NPC sub's mesh would be attached to `hull`.
  - `setPose(position, lookAt)` places the boat. This replaces the old "copy the camera's orientation" step.
- **[SubmarineController.ts](src/ts/components/submarine/SubmarineController.ts)** turns keyboard and mouse input into commands. It also handles the W/S speed steps with key repeat, the `enabled` flag (used when pausing) and `dispose()`.
- **[SubmarineCameraRig.ts](src/ts/components/submarine/SubmarineCameraRig.ts)** places the camera at the hull pose, with an optional offset. It's (0,0,0) now for the cockpit view; something like (0, 4, 20) would give a chase view.

**Wiring**
- [SceneContainer.ts](src/ts/components/SceneContainer.ts) now has `submarine`, `controls` and `cameraRig`. Each frame it updates the body with the controller's commands, then moves the camera. `controls.enabled` still works the same for pause and chapter end.
- [HudDataProvider.ts](src/ts/components/hud/HudDataProvider.ts) reads speed, depth and inclination from the submarine instead of the camera.
- The speed monitors in the Tweakpane ([main.ts](src/ts/main.ts)) now point at `sceneContainer.submarine`.

**Headless test results**
- At startup the boat faces Nav A.
- At set speed 5 it reached about speed 4.2 after 4 seconds, and the HUD showed the same values.
- Holding A turned it left (yaw +0.69 rad) and it banked into the turn.
- With the controller disabled, W didn't change the set speed; after re-enabling it, W stepped it up again.
- The camera stays exactly at the hull position and rotation.

The start screen covers the game in headless mode, so I checked these values rather than the picture.

The fog, sonar, nav points and navigation manager still read `camera.position` as the boat's position. That's correct while the camera sits in the boat, but would be off with a chase offset. If you plan a chase view, they should read `submarine.position` instead.



## Prompt
Commit the submarine split

>>
I committed the submarine split as `d12b614` "Splitting the submarine into body, controller and camera rig." It covers 6 files:
- the new `submarine/` folder with the three classes; `SubmarineControls.ts` is recorded as a rename to `SubmarineBody.ts`, so its history is kept
- the updated `SceneContainer.ts`, `HudDataProvider.ts` and `main.ts`

Your changelog edits and the untracked `dist/favicon-256x256.png` and screenshots are still uncommitted. Nothing is pushed.


## Prompt
Switch the fog, sonar and nav points to submarine.position


>>
The fog, sonar and nav points now use the boat's position, `submarine.position`, instead of the camera's. `npm run build` passes.

- **Fog** ([FogHandler.ts](src/ts/components/environment/FogHandler.ts)): the depth-dependent fog colour uses the boat's depth.
- **Sonar** ([SonarComponent.ts](src/ts/components/cockpit/SonarComponent.ts)): the seabed scan is centred on the boat.
- **Nav point markers** ([NavpointsFragment.ts](src/ts/components/hud/NavpointsFragment.ts)): distance and height difference are measured from the boat. The marker's place on screen is still calculated from the camera, because that's what the player sees.
- **Two more** that read `camera.position` for the same reason:
  - [NavigationManager.ts](src/ts/gamelogic/NavigationManager.ts) now uses the boat's position to detect entering and leaving nav points.
  - Terrain tile loading in [SceneContainer.ts](src/ts/components/SceneContainer.ts) follows the boat.
- `ISceneContainer` ([interfaces/index.ts](src/ts/components/interfaces/index.ts)) now has a `submarine` field, so components can get the position without depending on the camera.

To check it, I ran the game headless with a chase-camera offset of 20 units behind and 4 above the boat. The terrain still loaded its 9 tiles and the HUD depth matched the boat's depth, not the camera's. There were no errors.

The only code still reading `camera.position` is the camera rig itself, which sets it. Nothing is committed yet.






## Prompt
Commit the switch to submarine.position

>>
I committed the switch as `2f6e619` "Using submarine.position instead of the camera position." It contains the 6 changed files: fog, sonar, nav point markers, navigation manager, terrain tile loading in `SceneContainer`, and the `submarine` field in `ISceneContainer`.

Your changelog edits and the untracked `dist/favicon-256x256.png` and screenshots are still uncommitted. Nothing is pushed.



## Prompt
Now integrate Rapier for the collision handling

>>
Rapier now handles the submarine's collisions with the seabed and the loaded models. The boat's own physics (thrust, drag, buoyancy, banking) is unchanged; Rapier only stops and slides the movement at obstacles. The build passes, and the headless tests below behave as expected. Nothing is committed.

**How it works**
- **[PhysicsWorld.ts](src/ts/components/physics/PhysicsWorld.ts)** (new) holds a Rapier world with no gravity.
  - Each terrain tile becomes a heightfield collider.
  - Loaded models become static triangle-mesh colliders, built from their actual geometry, so gaps between walls stay open.
  - The sub is a ball of radius 3 on a moving body. Rapier's movement helper stops it at obstacles and lets it slide along them. The radius matches the old 3-unit ground clearance.
- **[SubmarineBody.ts](src/ts/components/submarine/SubmarineBody.ts)** uses a small collision interface instead of the old ground-height lookup. When the boat hits something, its velocity bounces off a little (restitution 0.3) and scrapes along the surface. This keeps the old feel but now works in every direction, not just against the floor. The water surface is still a simple height limit.
- **[GameWorld.ts](src/ts/components/GameWorld.ts)** passes new tiles and models to the physics world. [LevelLoader.ts](src/ts/gamelogic/LevelLoader.ts) registers models through a new `addCollidable()`.
- **[SceneContainer.ts](src/ts/components/SceneContainer.ts)** loads Rapier asynchronously at startup, as part of the same startup step as the audio setup. Everything created before Rapier is ready gets added afterwards. Until then (a few milliseconds, before you click Start) the sub moves without collisions.

**Test results (headless Chrome)**
- **Heightfields:** they match the game's own ground lookup to within 0.8 units over 40 random points. The lookup snaps to the nearest grid point, while Rapier interpolates.
- **Diving:** I started the sub 12 units above the seabed with the ballast set to sink. It settled about 2.7–3 units above the floor and didn't go through.
- **Ramming a model:** at full speed into the FBX concrete walls, the sub stopped at the wall, with speed about 0 even though the set speed was 10.

**Changes you should know about**
- **New dependency:** `@dimforge/rapier3d-compat` 0.21.0, added to package.json.
- **[tsconfig.json](tsconfig.json):** added `skipLibCheck: true`. Rapier's type definitions need TypeScript 5.2 or newer. Only library `.d.ts` files are skipped; your own code is still fully checked. Upgrading TypeScript would be the alternative.
- **Bundle size:** `floatsim.bundle.js` grew from 1 MB to 5.1 MB, because the compat package embeds the WebAssembly binary as base64 text. The non-compat package would load a separate, smaller `.wasm` file instead, but needs extra webpack configuration. I can switch if load time matters.
- **Old setting replaced:** `groundClearance` in the submarine's settings is now `collisionRadius`, with new `collisionRestitution` and `collisionFriction` next to it.

**For the NPC submarines later:** each one would get its own collision ball from `physics.createMover()`. Movers collide with each other, with the terrain and with the models.




## Prompt
Commit the Rapier integration


>>
I committed the Rapier integration as `a5940c9` "Integrating Rapier for the collision handling." It contains 7 files:
- the new `physics/PhysicsWorld.ts`
- the changes to `SubmarineBody.ts`, `GameWorld.ts`, `SceneContainer.ts` and `LevelLoader.ts`
- the new Rapier dependency in `package.json`
- `skipLibCheck` in `tsconfig.json`

Your changelog edits and the untracked `dist/favicon-256x256.png` and screenshots are still uncommitted. Nothing is pushed.




##  Prompt
??? Shrink Bundle Rapier

>>
I switched to the non-compat package (`@dimforge/rapier3d` 0.21.0). The main bundle is back to about 1 MB, and Rapier now loads as a separate download when the game starts. The build passes, and Rapier works in the browser: the heightfield check gives the same results as before. Nothing is committed.

| | raw | gzip |
|---|---|---|
| `floatsim.bundle.js` before (compat) | 5.1 MB | ~1.9 MB (estimated) |
| `floatsim.bundle.js` now | 1.0 MB | 264 KB |
| `chunks/rapier.js` (new, loaded on demand) | 235 KB | 42 KB |
| `wasm/<hash>.wasm` (new, loaded on demand) | 2.9 MB | 1.17 MB |

For a compressed download, that's about 1.5 MB total instead of about 1.9 MB. The game's own code no longer waits behind 4 MB of base64 text, and the browser compiles the `.wasm` while it downloads.

**What changed**
- **[PhysicsWorld.ts](src/ts/components/physics/PhysicsWorld.ts)** loads Rapier with a dynamic `import()`, so webpack splits it into its own chunk. Only types are imported statically. The rest of the code is unchanged.
- **[webpack.config.js](webpack.config.js)** turns on async WebAssembly. Lazy chunks go to `dist/chunks/` and `.wasm` files to `dist/wasm/`.
- **[.gitignore](.gitignore)** now also ignores `dist/chunks/` and `dist/wasm/`, since both are build output.
- **package.json:** `@dimforge/rapier3d-compat` was replaced by `@dimforge/rapier3d`.

**Before you deploy**
- Your web server has to send `.wasm` files with the MIME type `application/wasm`. Python's `http.server` does, and current Apache and nginx usually do too. If yours doesn't, browsers refuse to load Rapier and the sub has no collisions.
- Upload the `chunks/` and `wasm/` folders along with `floatsim.bundle.js`.



# Prompt
???


>>
I committed the switch as `fec705f` "Switching to the non-compat Rapier package to shrink the bundle." It contains 4 files:
- `PhysicsWorld.ts`, which now loads Rapier on demand
- `webpack.config.js`, with async WebAssembly and the `chunks/` and `wasm/` output folders
- `package.json`, with the new package
- `.gitignore`, which now also ignores `dist/chunks/` and `dist/wasm/`

Your changelog edits and the untracked `dist/favicon-256x256.png` and screenshots are still uncommitted. Nothing is pushed.




# Prompt
Add a second NPC submarine that moves and collides

>>
I added a second, computer-controlled submarine. It patrols a loop between your start position and Nav A, and it collides with you, the seabed and the models. The build passes, and in headless Chrome it moves, avoids the seabed and blocks the player. Nothing is committed.

**New files**
- **[PatrolController.ts](src/ts/components/submarine/PatrolController.ts):** a simple AI that drives the boat the same way the player's keyboard controller does. It steers towards the next waypoint and slows down for sharp turns. It uses the ballast to hold the waypoint's depth, but never goes lower than 8 units above the seabed.
- **[NpcSubmarine.ts](src/ts/components/submarine/NpcSubmarine.ts):** combines the submarine physics (`SubmarineBody`), the patrol AI and a model built from primitives. The model is a yellow research sub about 8 units long, with a glass dome, a conning tower, tail fins and two headlamps. Its collision ball has a radius of 3.5 units, slightly larger than the player's 3, because the hull is longer. It also turns a bit more slowly than your boat.

**Changes**
- **[LevelLoader.ts](src/ts/gamelogic/LevelLoader.ts)** has a new `createNpcSubmarines()`. It places 6 waypoints on a 70-unit circle halfway between your start and Nav A, 20 units above the ground. It also adds a "Submarine" nav point marker, so you can find the boat.
- **[SceneContainer.ts](src/ts/components/SceneContainer.ts)** holds the NPCs in `npcSubmarines`. Each frame they're updated after the player and before the physics step. They get their collision ball once Rapier has loaded.

**Test results**
- **Patrol:** in 30 seconds the NPC covered about 74 units at speed 4. It went from waypoint 0 to waypoint 1 and never got closer than 14.7 units to the seabed.
- **Ramming:** I stopped the NPC and drove into it at full speed. The two boats stopped 7.3 units apart (centre to centre); the two collision balls together are 6.5. The NPC doesn't get pushed away, because Rapier treats both boats as obstacles for each other rather than simulating a push.
- **Look:** I took screenshots from the side; the second one shows the whole boat with its nav marker.

**One quirk:** while your boat is pressed against an obstacle at a high set speed, the speed display shows about 2 instead of 0. The motor keeps pushing and the collision keeps bouncing the boat back, and the display reads the speed in between. This also happens against the seabed and walls. I can change the speed reading to use the distance actually travelled.



## Prompt
Commit the NPC submarine











