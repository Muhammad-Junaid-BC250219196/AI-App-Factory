import { build } from "esbuild";
import { readFileSync, existsSync, mkdirSync, copyFileSync } from "node:fs";
mkdirSync("dist", { recursive: true });
const spec = JSON.parse(readFileSync("project.json"));
if (spec.kind === "racing") {
  await build({
    stdin: {
      contents: 'import * as THREE from "three";window.THREE=THREE;',
      resolveDir: process.cwd(),
    },
    bundle: true,
    minify: true,
    outfile: "dist/three.js",
  });
}
for (const file of ["base.js", "app.js", "style.css"])
  await build({
    entryPoints: ["src/" + file],
    outfile: "dist/" + file,
    platform: "browser",
    target: "es2022",
    minify: false,
    legalComments: "none",
  });
if (existsSync("server.js"))
  await build({
    entryPoints: ["server.js"],
    bundle: true,
    platform: "node",
    format: "esm",
    packages: "external",
    outfile: "runtime.mjs",
  });
for (const file of spec.kind === "business"
  ? ["index.html", "services.html", "contact.html"]
  : ["index.html"])
  copyFileSync("src/" + file, "dist/" + file);
console.log("Compiled " + spec.kind);
