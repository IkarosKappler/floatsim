/**
 * Bundles the game (src/ts/main.ts) and all its libraries into dist/floatsim.bundle.js.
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
  entry: "./src/ts/main.ts",
  output: {
    path: path.resolve(__dirname, "dist"),
    filename: "floatsim.bundle.js"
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
