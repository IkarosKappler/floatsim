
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

