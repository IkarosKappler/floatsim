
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