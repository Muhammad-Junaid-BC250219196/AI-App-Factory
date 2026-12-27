import { build } from "esbuild";
await build({
  stdin: {
    contents: 'import * as THREE from "three";window.THREE=THREE;',
    resolveDir: process.cwd(),
  },
  bundle: true,
  minify: true,
  outfile: "dist/three.js",
});
