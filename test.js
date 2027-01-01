import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { unzipSync } from "fflate";
import { chromium } from "playwright-core";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
const url = "http://127.0.0.1:3312";
async function ready(path) {
  for (let i = 0; i < 100; i++) {
    try {
      await fetch(path);
      return;
    } catch {
      await delay(150);
    }
  }
  throw Error("Server unavailable");
}
function client() {
  let key = "";
  return async (path, body, status = 200) => {
    let r = await fetch(url + "/api/" + path, {
      headers: { cookie: key, "Content-Type": "application/json" },
      method: body ? "POST" : "GET",
      body: body ? JSON.stringify(body) : undefined,
    });
    if (r.headers.has("set-cookie"))
      key = r.headers.get("set-cookie").split(";")[0];
    assert.equal(r.status, status, path);
    return path.includes("?")
      ? unzipSync(new Uint8Array(await r.arrayBuffer()))
      : r.json();
  };
}
test("Factory integration", async (t) => {
  let dir = mkdtempSync("./test-"),
    server = spawn(process.execPath, ["server.js"], {
      env: { PATH: process.env.PATH, PORT: 3312, DATA_DIR: dir + "/db" },
      stdio: "inherit",
    });
  t.after(() => {
    server.kill();
    rmSync(dir, { recursive: true, force: true });
  });
  await ready(url + "/api/state");
  let a = client(),
    b = client(),
    pid,
    ver,
    exported;
  async function job(prompt, id = "", source) {
    let { project } = await a("build" + (id ? "/" + id : ""), {
      prompt,
      source,
    });
    for (let i = 0; i < 50; i++) {
      let r = (await a("project/" + project)).at(-1);
      if (!["Queued", "Building"].includes(r.status)) return { ...r, project };
      await delay(150);
    }
    throw Error("Job timeout");
  }
  await t.test("Long local game briefs retain their original text and explicit scope", async () => {
    const { circuitScope, maxPrompt } = await import("./core/brief.js");
    const c = client();
    await c("guest", {});
    const brief = "# PROJECT: NEON APEX – 3D OPEN-WORLD RACING CHAMPIONSHIP with mobile controls and multiplayer".padEnd(maxPrompt, "x");
    const bad = await c("build", { target: "Game", prompt: brief + "!" }, 400);
    assert.match(bad.error, /50,000/);
    const { project } = await c("build", { target: "Game", prompt: circuitScope + brief });
    let v;
    for (let i = 0; i < 50; i++) {
      [v] = await c("project/" + project);
      if (!["Queued", "Building"].includes(v.status)) break;
      await delay(150);
    }
    assert.equal(v.target, "Game");
    assert.equal(v.status, "Checked", v.error);
    const { spec } = JSON.parse(v.source);
    assert.equal(spec.kind, "racing");
    assert.ok(spec.brief === brief);
  });
  let password = "password-for-tests";
  await t.test("Owner bulk delete requires a matching snapshot and preserves other workspaces",async()=>{
    const x=client(), y=client();
    for (const account of [x,y]) await account("guest",{});
    const one=await x("build",{prompt:"shop"});
    const two=await x("build",{prompt:"tasks"});
    const other=await y("build",{prompt:"shop"});
    await x("delete-all",{ids:[one.project,other.project]},409);
    assert.equal((await x("state")).projects.length,2);
    for(let i=0;i<60;i++){
      if((await x("state")).projects.every(p=>p.last_status==="Checked")) break;
      await delay(200);
    }
    assert.equal((await x("delete-all",{ids:[one.project,two.project]})).removed,2);
    assert.equal((await x("state")).projects.length,0);
    assert.equal((await y("state")).projects[0].id,other.project);
    await y("replace-collection",{ids:[]},409);
    for(let i=0;i<60;i++){if((await y("state")).projects[0].last_status==="Checked")break;await delay(200)}
    await y("replace-collection",{ids:[other.project]});
    const current=(await y("state")).projects;
    assert.equal(current.length,10);
    for(const app of current) assert.equal(app.last_status,"Checked");
    await y("pocket-ai",{id:"life",text:"test"},403);
    assert.equal((await x("state")).projects.length,0);
  });
  await t.test("Registration and authentication", async () => {
    for (let [c, email] of [
      [a, "owner@test.example"],
      [b, "viewer@test.example"],
    ]) {
      await c("guest", {});
      await c("register", { email, password });
      await c("logout", {});
      await c("login", { email, password: "incorrect-password" }, 403);
      await c("login", { email, password });
      assert.equal((await c("state")).u.email, email);
    }
  });
  await t.test(
    "Tenant isolation, viewer enforcement and revocation",
    async () => {
      let v = await job("shop");
      assert.equal(v.status, "Checked");
      pid = v.project;
      ver = v.id;
      await b("project/" + pid, null, 403);
      await b("build/" + pid, { prompt: "change" }, 403);
      await a("orgname", { name: "Research" });
      const invite = await a("invite", {
        role: "Viewer",
        email: "viewer@test.example",
      });
      assert.ok(invite.invite);
      await a("accept", invite, 403);
      await b("accept", invite);
      await b("accept", invite, 403);
      assert.ok(
        (await b("state")).orgs.some((x) => x.display_name === "Research"),
      );

      await b("switch", { org: (await a("state")).u.org });
      assert.equal((await b("project/" + pid))[0].id, ver);
      await b("build/" + pid, { prompt: "x" }, 403);
      await b("delete-all",{ids:[pid]},403);
      await b("replace-collection",{ids:[pid]},403);
      await b("plan", { name: "Free", builds: 100 }, 403);
      await a("member", {
        role: "Custom",
        label: "Reviewer",
        scope: "edit",
        email: "viewer@test.example",
      });
      assert.equal((await b("state")).u.role_label, "Reviewer");
      await b("rename/" + pid, { title: "Changes" }, 403);
      await b("build/" + pid, { prompt: "AI request", ai: true }, 403);
      await b(
        "member",
        { role: "Administrator", email: "viewer@test.example" },
        403,
      );
      await a("member", {
        role: "Custom",
        label: "Coordinator",
        scope: "organize",
        email: "viewer@test.example",
      });
      await b("rename/" + pid, { title: "Reviewed" });
      await a("remove", { uid: (await b("state")).u.uid });
      await b("project/" + pid, null, 401);
    },
  );
  await t.test(
    "Multi-file checkpoints, deduplication and model authorization",
    async () => {
      const request = {
        requestKey: crypto.randomUUID(),
        prompt: "Create a CRM with contacts",
      };
      const first = await a("build", request);
      const replay = await a("build", request);
      assert.equal(first.project, replay.project);
      await a("models", { budget: 1000, enabled: "on" }, 403);
      for (let i = 0; i < 50; i++) {
        const list = await a("project/" + first.project);
        assert.equal(list.length, 1);
        if (list[0].source) {
          assert.equal(JSON.parse(list[0].source).spec.kind, "crm");
          const next = await job("Change accent color to teal", first.project);
          assert.match(JSON.parse(next.source).files["src/style.css"], /teal/);
          const stale = await a("build/" + first.project, {
            baseVersion: list[0].id, source: list[0].source, prompt: "Manual checkpoint",
          }, 409);
          assert.match(stale.error, /newer version/);
          assert.equal((await a("project/" + first.project)).at(-1).id, next.id);
          const files = await a(
            "project/" + first.project + "?download=" + next.id,
          );
          assert.ok(files["routes.js"] && files["migration.sql"]);
          return;
        }
        await delay(150);
      }
      assert.fail("No project generated");
    },
  );
  await t.test("Revision, undo, failed syntax and recovery", async () => {
    assert.match((await job("change color to orange", pid)).source, /orange/);
    assert.doesNotMatch((await job("undo", pid)).source, /orange/);
    assert.equal(
      (await job("broken", pid, "<title>x</title><script>if(</script>")).status,
      "Failed",
    );
    assert.equal(
      (await job("restore", pid, (await a("project/" + pid))[0].source)).status,
      "Checked",
    );
  });
  await t.test("Google login export and missing key behavior", async (t) => {
    let v = await job("Add Google login", pid);
    let zip = await a("project/" + pid + "?download=" + v.id);
    assert.ok(zip["www/admin.html"]);
    writeFileSync(dir + "/shop.js", zip["service.js"]);
    let svc = spawn(process.execPath, ["shop.js"], {
      cwd: dir,
      env: { PORT: 3314 },
      stdio: "inherit",
    });
    t.after(() => svc.kill());
    let host = "http://127.0.0.1:3314";
    await ready(host);
    for (let [path, status] of [
      ["/auth/google", 503],
      ["/auth/google/callback", 403],
      ["/api/admin", 403],
      ["/account", 401],
    ])
      assert.equal((await fetch(host + path)).status, status);
  });
  await t.test("Mobile export and independent booking database", async (t) => {
    let v = await job("booking Android and iOS");
    exported = await a("project/" + v.project + "?download=" + v.id);
    assert.ok(exported["capacitor.config.json"]);
    writeFileSync(dir + "/service.js", exported["service.js"]);
    let svc = spawn(process.execPath, ["service.js"], {
      cwd: dir,
      env: { PORT: 3313 },
      stdio: "inherit",
    });
    t.after(() => svc.kill());
    let route = "http://127.0.0.1:3313/api/book";
    await ready(route);
    for (let expected of [/Confirmed/, /already booked/]) {
      let r = await fetch(route, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(["a@b.cc", password, "2099-01-02T10:00"]),
      });
      assert.match((await r.json()).message, expected);
    }
  });
  await t.test(
    "Chromium dashboard, cart, virtual spin, racing and mobile width",
    async (t) => {
      let browser = await chromium.launch({
        executablePath: process.env.CHROME || "/usr/bin/chromium",
        args: ["--no-sandbox"],
      });
      t.after(() => browser.close());
      let p = await browser.newPage();
      p.setDefaultTimeout(6000);
      await p.goto(url);
      await p.waitForSelector("h1");
      await p.setViewportSize({ width: 390, height: 844 });
      assert.ok(
        await p.evaluate(() => document.documentElement.scrollWidth <= 390),
      );
      await p.setViewportSize({ width: 1280, height: 800 });
      for (let [name, button, expected] of [
        ["Ecommerce store", "Add", /\$24/],
        ["Virtual slots", "Spin", /Balance/],
        ["Arcade racer", "Start", /Level/],
      ]) {
        await p.getByRole("button", { name: "Templates" }).click();
        await p.getByText(name, { exact: true }).click();
        await p.getByTitle("Build project").click();
        let frame = p.frameLocator("iframe");
        await frame.getByRole("button", { name: button }).first().click();
        await frame
          .locator(name === "Virtual slots" ? "li" : "p")
          .filter({ hasText: expected })
          .first()
          .waitFor();
      }
    },
  );
});
