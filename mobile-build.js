import { mkdirSync, writeFileSync, copyFileSync } from "node:fs";
import { mobilePage } from "./core/pocket/mobile.js";
import { collection } from "./core/pocket/list.js";
import { createHash } from "node:crypto";
mkdirSync("dist/mobile", { recursive: true });
let links = "";
for (const [i, [slug, title, brand, color, brief]] of collection.entries()) {
  const dir = "dist/mobile/" + slug + "/",
    html = mobilePage(i);
  mkdirSync(dir, { recursive: true });
  writeFileSync(dir + "index.html", html);
  for (const n of [192, 512])
    copyFileSync("core/pocket/" + slug + n + ".png", dir + n + ".png");
  writeFileSync(
    dir + "manifest.webmanifest",
    JSON.stringify({
      id: "/mobile/" + slug + "/",
      name: title,
      short_name: brand,
      start_url: "./index.html",
      scope: "./",
      display: "standalone",
      theme_color: color,
      background_color: "#f4f5f9",
      icons: [192, 512].map((n) => ({
        src: n + ".png",
        type: "image/png",
        sizes: n + "x" + n,
      })),
    }),
  );
  writeFileSync(
    dir + "sw.js",
    `const prefix='pocket-${slug}-',key=prefix+'${createHash("sha256").update(html).digest("hex").slice(0, 12)}'; self.oninstall=e=>e.waitUntil(caches.open(key).then(c=>c.addAll(['./index.html','./192.png','./512.png','./manifest.webmanifest'])).then(()=>self.skipWaiting()));self.onactivate=e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(prefix)&&k!==key).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));self.onfetch=e=>{if(e.request.method==='GET'&&e.request.url.startsWith(self.registration.scope))e.respondWith(caches.open(key).then(c=>c.match(e.request)).then(r=>r||fetch(e.request)))}`,
  );
  links +=
    '<a href="./' +
    slug +
    '/index.html"><img width="58" height="58" src="./' +
    slug +
    '/192.png"><div><b>' +
    title.replaceAll("&", "&amp;") +
    "</b><p>" +
    brief +
    "</p></div></a>";
}
writeFileSync(
  "dist/mobile/index.html",
  '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><meta charset="utf-8"><title>Factory · Mobile collection</title><style>body{font:16px system-ui;margin:32px auto;background:#f4f5fa;color:#142344;max-width:740px;padding:12px}a{display:flex;align-items:center;gap:18px;background:white;border-radius:20px;padding:20px;margin:12px auto;color:inherit;text-decoration:none}img{border-radius:15px}p{line-height:1.55;margin:5px 0;color:#4b5876}</style><h1>Mobile collection</h1><p>Open an app, then use Safari → Share → Add to Home Screen on iPhone, or Install app in Chrome or Edge on desktop. Each app saves its own data on this device. Optional AI uses your Factory login.</p>' +
    links,
);
