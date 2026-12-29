import { readFileSync } from "node:fs";
export function nativeFiles(spec, files) {
  const id = JSON.parse(files["capacitor.config.json"]).appId;
  if (!/^app\.factory\.p[a-f0-9]{32}$/.test(id))
    throw Error("Invalid mobile identifier");
  const app = {
    name: spec.name,
    slug: "factory-" + id.slice(-12),
    version: "1.0.0",
    platforms: ["ios", "android"],
    ios: { bundleIdentifier: id },
    android: { package: id },
  };
  const out = {
    "native/app.json": JSON.stringify({ expo: app }, null, 2),
    "native/.env.example": "EXPO_PUBLIC_API_ORIGIN=\n",
  };
  for (const file of [
    "package.json",
    "package-lock.json",
    "index.js",
    "App.js",
    "api.mjs",
    "api.test.mjs",
    "README.md",
  ])
    out["native/" + file] = readFileSync("core/native/" + file, "utf8");
  return out;
}
