import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { spawn, execFileSync } from "node:child_process";
import { once } from "node:events";
import { chromium } from "playwright-core";
import { generate, check } from "./engine.js";
import { bundle } from "./export.js";
import { readArchive } from "./core/archive.js";
import { documentFor } from "./core/format.js";
import { changedFiles } from "./core/revisions.js";
import { selectFiles } from "./core/provider.js";
async function edit(source, prompt) {
  const [out] = await generate({ source, prompt });
  check(out);
  return out;
}
test("Consecutive private module edits, migration on restart, UI and ownership", async (t) => {
  const cwd = mkdtempSync("./test-revisions-");
  mkdirSync(cwd + "/src");
  const port = String(22000 + (process.pid % 10000));
  let server, browser;
  async function stop() {
    if (server) {
      const ended = once(server, "exit");
      server.kill();
      await ended;
      server = null;
    }
  }
  t.after(async () => {
    await browser?.close();
    await stop();
    rmSync(cwd, { recursive: true, force: true });
  });
  const url = "http://127.0.0.1:" + port;
  async function start(source) {
    await stop();
    const doc = JSON.parse(source);
    for (const [file, data] of Object.entries({
      ...doc.files,
      "project.json": JSON.stringify(doc.spec),
    }))
      writeFileSync(cwd + "/" + file, data);
    execFileSync(process.execPath, ["build.mjs"], { cwd });
    server = spawn(process.execPath, ["runtime.mjs"], {
      cwd,
      env: { PORT: port, PATH: process.env.PATH },
      stdio: ["ignore", "pipe", "inherit"],
    });
    await Promise.race([
      once(server.stdout, "data"),
      once(server, "exit").then(() => {
        throw Error("startup failed");
      }),
    ]);
  }
  async function request(path, token, body, status = 200) {
    const r = await fetch(url + "/api/" + path, {
      method: body ? "POST" : "GET",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + token,
      },
      body: JSON.stringify(body),
    });
    assert.equal(r.status, status, path);
    return r.json();
  }
  const first = await edit(null, "Create a CRM with contacts");
  await start(first);
  const register = async (email) =>
    (
      await request("auth", "", {
        email,
        password: "test-password-123",
        register: true,
      })
    ).token;
  const token = await register("test@example.com");
  const other = await register("other@example.com");
  const added = await edit(first, "Add a Vendors module");
  assert.ok(
    changedFiles(first, added).some(
      (x) => x.action === "Added" && x.path === "feature-vendors.js",
    ),
  );
  await start(added);
  const path = "records/vendors";
  await request(path, "", undefined, 401);
  await request(path, token, { name: "Acme" });
  await request(path, token, { name: " " }, 400);
  assert.deepEqual(await request(path, other), []);
  const city = await edit(added, "Add a City field to Vendors");
  await start(city);
  assert.equal((await request(path, token))[0].name, "Acme");
  assert.equal((await request(path, token))[0].city, "");
  const styled = await edit(city, "Change theme color to teal");
  await assert.rejects(edit(styled, "Change theme color to teal"), /already/);
  await assert.rejects(edit(styled, "Add Vendors module"), /already/);
  assert.ok(
    selectFiles(
      { source: styled, prompt: "Update vendors API" },
      JSON.parse(styled),
    ).includes("feature-vendors.js"),
  );
  const restored = readArchive(
    bundle({
      source: styled,
      project: "fixture",
      id: "revision",
      prompt: "review",
    }),
  );
  assert.ok(restored === styled);
  await start(restored);
  browser = await chromium.launch({
    executablePath: "/usr/bin/chromium",
    args: ["--no-sandbox"],
  });
  const page = await browser.newPage();
  page.setDefaultTimeout(7500);
  await page.goto(url);
  await page.evaluate(
    (value) => sessionStorage.setItem("session", value),
    token,
  );
  await page.reload();
  await page.locator("[data-record-panels] summary").click();
  await page.locator("[data-record-panels] input[name=name]").fill("Boreal");
  await page.locator("[data-record-panels] input[name=city]").fill("Lahore");
  await page.getByText("Save record").click();
  await page.getByText("Boreal · Lahore").waitFor();
  assert.equal((await request(path, token))[0].city, "Lahore");
  await request("deals", token);
  const removed = await edit(styled, "Remove Vendors module");
  await start(removed);
  await request(path, token, undefined, 404);
  await start(styled);
  assert.equal((await request(path, token)).length, 2);
});
test("Module contracts and synchronized local preview across adapters", async () => {
  for (const prompt of [
    "Build a business website",
    "Build an ecommerce store with products and orders",
    "Create mobile journal",
    "Create a CRM",
  ]) {
    const base = await edit(null, prompt);
    const source = await edit(base, "Add a Partners module");
    const doc = JSON.parse(source);
    assert.ok(documentFor(doc.files).includes("data-record-panels"));
    assert.ok(doc.changes.at(-1).plan.create.includes("feature-partners.js"));
    assert.equal(JSON.parse(base).files["src/app.js"], doc.files["src/app.js"]);
  }
});
test("Failed change is blocked and module-specific repairs select the offending file", async () => {
  const { repairTarget } = await import("./core/qa.js");
  const base = await edit(null, "Create a CRM");
  await assert.rejects(
    edit(
      base,
      "Change the accent color to blue and implement a new backend API",
    ),
    /Not implemented/,
  );
  const source = await edit(base, "Add Vendors module");
  const doc = JSON.parse(source);
  doc.files["feature-vendors.js"] += "\nconst = ;";
  assert.throws(() => check(JSON.stringify(doc)), /feature-vendors.js/);
  assert.equal(
    repairTarget("Record did not persist: feature-vendors.js"),
    "feature-vendors.js",
  );
  check(source);
});
