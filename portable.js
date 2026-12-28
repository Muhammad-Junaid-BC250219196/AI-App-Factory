// Build a self-contained, provider-free edition. Only reviewed template files are embedded.
import { build } from "esbuild";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { approvedScripts } from "./engine.js";
const read = (p) => readFileSync(p, "utf8");
const resources = [
  "admin.txt",
  "oauth.txt",
  "service.txt",
  "core/build.mjs",
  "core/serve.mjs",
  "dist/three.js",
  ...["core/apps", "core/server"].flatMap((d) =>
    readdirSync(d)
      .filter((n) => /\.(sql|css|js)$/.test(n))
      .map((n) => d + "/" + n),
  ),
];
const templates = Object.fromEntries(resources.map((p) => [p, read(p)]));
const offline = `
import {generate,check} from './engine.js'
import {bundle} from './export.js'
import {readFileSync} from 'node:fs'
export async function offlineFetch(path,options){
 const b=options?.body?JSON.parse(options.body):{}
 if(path==='/three.js')return new Response(readFileSync('dist/three.js'))
 if(path==='/api/state')return Response.json({browserOnly:true,brand:'AI App Factory'})
 if(path==='/api/local'){
 const [source,summary]=await generate({...b,use_ai:false,browserOnly:true})
 return Response.json({source,summary,report:check(source)})
 }
 if(path==='/api/export')return new Response(bundle({...b,report:check(b.source)}))
 throw Error('This feature requires the hosted service.')
}`;
const result = await build({
  entryPoints: ["main.jsx"],
  bundle: true,
  write: false,
  outfile: "portable/app.js",
  minify: true,
  legalComments: "inline",
  define: { "process.env": "{}", "process.env.NODE_ENV": '"production"' },
  loader: { ".woff2": "dataurl" },
  plugins: [
    {
      name: "portable",
      setup(b) {
        b.onResolve(
          { filter: /^(node:fs|local-adapter|.*\/db\.js)$/ },
          (args) => ({ path: args.path, namespace: "standalone" }),
        );
        b.onLoad({ filter: /.*/, namespace: "standalone" }, ({ path }) => ({
          resolveDir: process.cwd(),
          contents:
            path === "node:fs"
              ? "const files=" +
                JSON.stringify(templates) +
                ";export const readFileSync=k=>files[k],existsSync=k=>Object.hasOwn(files,k)"
              : path === "local-adapter"
                ? offline
                : 'export function q(){throw Error("Offline")};export const tx=q',
        }));
        b.onLoad(
          { filter: /\/(main\.jsx|ProjectPanel\.jsx|browser-store\.js)$/ },
          ({ path }) => ({
            loader: "jsx",
            contents:
              'import {offlineFetch as fetch} from "local-adapter";\n' +
              read(path).replace(
                "Saved in this browser",
                "Offline · saved here",
              ),
          }),
        );
        b.onLoad({ filter: /\/engine\.js$/ }, ({ path }) => {
          const raw = read(path),
            fn = raw
              .slice(
                raw.indexOf("function run(kind)"),
                raw.indexOf("export function check("),
              )
              .trim();
          if (!approvedScripts[0].includes(fn))
            throw Error("Check legacy preview hashes");
          return {
            contents: raw.replaceAll("run.toString()", () =>
              JSON.stringify(fn),
            ),
          };
        });
        b.onLoad({ filter: /\/export\.js$/ }, ({ path }) => ({
          contents: read(path).replaceAll("Buffer.from(", "Uint8Array.from("),
        }));
      },
    },
  ],
});
const js = result.outputFiles
  .find((f) => f.path.endsWith(".js"))
  .text.replaceAll("<!--", "\\x3c!--")
  .replace(/<\/script/gi, "<\\/script")
  .replaceAll("\r\n", "\n");
const css = result.outputFiles.find((f) => f.path.endsWith(".css")).text;
const hashes = [js, ...approvedScripts]
  .map(
    (s) => "'sha256-" + createHash("sha256").update(s).digest("base64") + "'",
  )
  .join(" ");
writeFileSync(
  "dist/AI-App-Factory-Offline.html",
  `<!doctype html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src ${hashes}; script-src-attr 'none'; style-src 'unsafe-inline'; frame-src 'self' about:; font-src data:; img-src data:; form-action 'none'; base-uri 'none'"><title>AI App Factory · Offline</title><style>${css}</style></head><body style="margin:0"><div id="root"></div><script>${js}</script></body></html>`,
);
