import { createHash } from "node:crypto";
import { approvedScripts } from "./engine.js";
import { readFileSync, writeFileSync } from "node:fs";
// Use Node to hash the exact script text emitted by the Node generator.
const hashes = approvedScripts
  .map(
    (s) => "'sha256-" + createHash("sha256").update(s).digest("base64") + "'",
  )
  .join(" ");
const page = "dist/index.html";
writeFileSync(
  page,
  readFileSync(page, "utf8").replace(
    "<head>",
    `<head><meta http-equiv="Content-Security-Policy" content="script-src 'self' ${hashes}; script-src-attr 'none'; object-src 'none'; base-uri 'none'">`,
  ),
);
