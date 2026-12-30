/**
 * Bundles the game (src/ts/main.ts) and all its libraries into dist/floatsim.bundle.js,
 * and each test page script (src/ts/tests/*.ts) into dist/tests/<name>.bundle.js.
 *
 *   npm run build        type check + production bundle
 *   npm run build-dev    development bundle (faster, readable)
 *   npm run watch        development bundle, rebuilt on every change
 *
 * Type checking is done by `tsc --noEmit` (npm run typecheck); ts-loader only transpiles.
 */

const path = require("path");

module.exports = (_env, argv) => ({
  mode: argv.mode || "production",
  // Entry names are the output paths relative to dist/ (without ".js").
  entry: {
    "floatsim.bundle": "./src/ts/main.ts",
    "tests/perlinterrain_test.bundle": "./src/ts/tests/perlinterrain_test.ts",
    "tests/cutscene_test.bundle": "./src/ts/tests/cutscene_test.ts",
    // Used by both shader_test_fancy.html and shader_test_water.html
    "tests/shader_test.bundle": "./src/ts/tests/shader_test.ts"
  },
  output: {
    path: path.resolve(__dirname, "dist"),
    filename: "[name].js",
    // Lazily loaded chunks (Rapier) and WebAssembly modules
    chunkFilename: "chunks/[name].js",
    webassemblyModuleFilename: "wasm/[modulehash].wasm"
  },

  // Rapier (@dimforge/rapier3d) imports its .wasm file as a module.
  experiments: {
    asyncWebAssembly: true
  },
  devtool: "source-map",

  resolve: {
    extensions: [".ts", ".tsx", ".js"],
    alias: {
      // The page used a compiled (CommonJS) build of rpg-dialogue-js; the npm package only
      // contains the TypeScript sources. Bundle the same compiled build (vendored).
      "rpg-dialogue-js$": path.resolve(__dirname, "vendor/rpg-dialogue-js/lib-cjs/RPGDialogue.js")
    }
  },

  module: {
    rules: [
      {
        test: /\.tsx?$/,
        exclude: /node_modules/,
        use: {
          loader: "ts-loader",
          options: {
            // Type checking is done separately by `tsc --noEmit`.
            transpileOnly: true,
            compilerOptions: {
              // ES modules let webpack tree-shake; no need for ES5 any more.
              module: "esnext",
              // tsconfig.json has noEmit (tsc only type checks); the loader must emit.
              noEmit: false,
              target: "es2019",
              declaration: false,
              sourceMap: true
            }
          }
        }
      }
    ]
  },

  performance: {
    hints: false
  }
});
