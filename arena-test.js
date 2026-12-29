// Only the reviewed built-in arena adapter is run here.
import { generate } from "./engine.js";
import { bundle } from "./export.js";
import { unzipSync } from "fflate";
import { mkdtempSync, writeFileSync, mkdirSync, symlinkSync } from "node:fs";
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
const [source] = await generate({ prompt: "2D multiplayer game" });
const files = unzipSync(bundle({ source }));
const cwd = mkdtempSync("/tmp/arena-");
mkdirSync(cwd + "/src");
symlinkSync(process.cwd() + "/node_modules", cwd + "/node_modules");
for (const [name, b] of Object.entries(files))
  writeFileSync(cwd + "/" + name, b);
execFileSync(process.execPath, ["build.mjs"], { cwd });
const proc = spawn(process.execPath, ["runtime.mjs"], {
  cwd,
  env: { PORT: "43219" },
  stdio: ["ignore", "pipe", "inherit"],
});
const browser = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  await Promise.race([
    once(proc.stdout, "data"),
    once(proc, "exit").then(() => {
      throw Error("Start failed");
    }),
  ]);
  const code = crypto.randomUUID().replaceAll("-", "").slice(0, 16);
  const players = await Promise.all(
    [1, 2].map(async () => {
      const p = await browser.newPage();
      p.setDefaultTimeout(5000);
      await p.goto("http://127.0.0.1:43219");
      await p.fill("[name=email]", crypto.randomUUID() + "@example.invalid");
      await p.fill("[name=password]", crypto.randomUUID());
      await p.selectOption("select", "Register");
      await p.click("form button");
      await p.fill("[name=code]", code);
      await p.click("form button");
      return p;
    }),
  );
  for (const p of players)
    await p.locator("#hud").filter({ hasText: "P2" }).waitFor();
  const receive = (p) =>
    p.waitForResponse((r) => r.url().endsWith("/arena")).then((r) => r.json());
  const state = await receive(players[0]);
  const find = (s) => s.players.find((p) => p.slot === state.slot);
  assert.equal(state.players.length, 2);
  await players[0].keyboard.down("ArrowRight");
  await players[0].waitForTimeout(850);
  await players[0].keyboard.up("ArrowRight");
  const other = await receive(players[1]);
  assert.notEqual(other.slot, state.slot);
  assert.ok(find(other).x > find(state).x);
  assert.ok(find(other).x <= find(state).x + 9);
  console.log(
    "PASS two independent Chromium sessions, registration, shared room and server motion visible to second client",
  );
} finally {
  proc.kill();
  await browser.close();
}
