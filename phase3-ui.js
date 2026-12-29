// Explicit opt-in. Creates test workspaces, spends model quota and starts disposable VMs.
import { chromium } from "playwright-core";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import assert from "node:assert/strict";
const [url, kind] = process.argv.slice(2);
if (!url || process.env.RUN_LIVE_QA !== "1")
  throw Error("Specify a target and RUN_LIVE_QA=1");
const prompts = {
  crm: "Build a compact sales CRM with registration and login, leads, contacts, companies, deals, tasks, activities, users, roles, reports, dashboard counts and search and filter. Store data in SQLite. Use base.js private screens and auth. Include add, edit and delete.",
  commerce:
    "Build an ecommerce store with catalog, product details, cart, checkout on delivery, customer accounts, order history and admin dashboard. SQLite inventory and orders, no payments. Show sample products clearly labelled. Use base.js auth.",
  saas: "Build a compact SaaS project manager. Workspaces, projects, tasks with status, members and owner and viewer roles, permissions, search and filtering, dashboard, database persistence. Use base.js auth. Keep code concise.",
  race: "Build a playable 3D racing game called Velocity Bay with a blue car, 2 laps, 7 obstacles, score, chase camera, brakes, restart, drift and steering.",
  control: "Build a sales CRM with leads and search",
};
const b = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: ["--no-sandbox", "--enable-unsafe-swiftshader"],
});
const p = await b.newPage({ viewport: { width: 1440, height: 960 } });
p.setDefaultTimeout(15000);
const click = (name) =>
  p.getByRole("button", { name, exact: true }).first().click();
const form = async (register) => {
  await p.locator("aside .avatar").click();
  if (!register) await click("Sign in to another account");
  await p.locator("form input[name=email]").first().fill(email);
  await p.locator("form input[name=password]").first().fill(password);
  await click(register ? "Register" : "Sign in");
  await p.locator(".composer textarea").waitFor();
};
const email = crypto.randomUUID() + "@example.invalid",
  password = crypto.randomUUID();
let last,
  project,
  prev = "";
p.on("response", async (r) => {
  if (r.url().startsWith(url + "/api/project/") && !r.url().includes("?")) {
    try {
      const list = await r.json();
      last = list.at(-1);
      project = last.project;
    } catch {}
  }
});
p.on("pageerror", (e) =>
  console.log(
    "page error",
    e.name,
    e.message.replace(/https?:\/\/\S+/g, "[origin]").slice(0, 120),
  ),
);
const run = async (fn, history = false) => {
  const prior = last?.id;
  last = null;
  const response = p.waitForResponse(
    (r) => r.url().startsWith(url + "/api/build"),
    { timeout: 245000 },
  );
  await fn();
  const r = await response;
  if (!r.ok())
    throw Error(
      "submit HTTP " +
        r.status() +
        " " +
        (await r.json().catch(() => ({}))).error,
    );
  for (
    let i = 0;
    i < 100 &&
    (!last ||
      last.id === prior ||
      ["Queued", "Building"].includes(last.status));
    i++
  )
    await p.waitForTimeout(200);
  assert.ok(last, "Missing job");
  console.log(last.status, last.error, last.model, last.tokens?.total_tokens);
  for (const row of last.logs || [])
    console.log(row.stage, row.message.slice(0, 180));
  if (!last.source) throw Error("No accepted version");
  if (history) return;
  await p.locator("iframe").waitFor();
  if (last.preview) {
    await p.waitForFunction(
      (u) => document.querySelector("iframe")?.src === u,
      last.preview.url,
    );
    await p.frameLocator("iframe").locator("main").waitFor();
    await p.waitForTimeout(1500);
  }
};
const submit = async (prompt) =>
  run(async () => {
    await p.locator(".composer textarea").fill(prompt);
    await p.getByTitle("Build project").click();
  });
try {
  await p.goto(url);
  await form(true);
  if (kind !== "control")
    await p.getByTitle("Switch generation engine").click();
  console.log(
    "mode",
    await p.getByTitle("Switch generation engine").innerText(),
  );
  await submit(prompts[kind]);
  const frame = p.frameLocator("iframe");
  if (kind === "control") {
    await click("Code");
    const editor = p.locator(".files textarea");
    prev = await editor.inputValue();
    await editor.fill(prev + "\nconst broken = (;");
    await run(() => click("Test & repair with AI"));
    assert.ok(last.logs.some((x) => x.stage === "retest"));
    console.log("repair evidence", last.preview?.url ? "VM" : "missing");
  }
  await frame.locator("main").waitFor({ timeout: 25000 });
  await p.waitForTimeout(1500);
  console.log(
    "frame text",
    (await frame.locator("main").innerText()).slice(0, 170),
  );
  const press = (name) =>
    frame.getByRole("button", { name, exact: true }).first().click();
  if (kind === "commerce") {
    await press("Details");
    await press("Add to cart");
    await press("Cart · 1");
    await press("Checkout");
    await frame.locator("select[name=mode]").waitFor();
  }
  if (last.preview && kind !== "race") {
    if (await frame.locator("select[name=mode]").count()) {
      await frame
        .locator("input[name=email]")
        .fill(crypto.randomUUID() + "@example.invalid");
      await frame.locator("input[name=password]").fill(crypto.randomUUID());
      await frame.locator("select[name=mode]").selectOption("Register");
      await frame.locator("form[data-form=auth] button").click();
      await p.waitForTimeout(1100);
      console.log(
        "after registration",
        (await frame.locator("main").innerText()).slice(0, 250),
      );
    }
  }
  if (kind === "commerce") {
    await frame.locator("textarea[name=address]").fill("Test street");
    await press("Place order · Pay on delivery");
    await frame.getByText("Order recorded").waitFor();
    await frame.getByText("Test street").waitFor();
    console.log(
      "PASS product details, cart, registration, delivery checkout, order history",
    );
  }
  if (["crm", "saas"].includes(kind)) {
    for (const module of kind === "crm"
      ? ["Contacts", "Leads", "Companies", "Deals", "Activities", "Tasks"]
      : ["Projects", "Tasks"]) {
      await press(module);
      await frame.getByRole("heading", { name: module, exact: true }).waitFor();
      await frame.locator("main input[name=name]").fill("QA " + module);
      await press("Add record");
      await frame.getByText("QA " + module, { exact: true }).waitFor();
      console.log("PASS saved", module);
    }
    await frame.locator("#query").fill("nosuchitem");
    await frame.getByText("No matching records").waitFor();
    await press("Reports");
    await frame.getByText(/· 1$/).first().waitFor();
    console.log("PASS search and report");
  }
  if (last.preview && process.env.QA_OUTPUT && process.env.QA_KEEP_LINK === "1")
    writeFileSync(
      process.env.QA_OUTPUT + "/" + kind + ".private",
      last.preview.url,
      { mode: 0o600 },
    );
  if (kind === "race") {
    const canvas = frame.locator("canvas");
    await canvas.waitFor();
    await canvas.click();
    await p.keyboard.down("w");
    await p.waitForTimeout(2000);
    await p.keyboard.down("a");
    await p.waitForTimeout(1200);
    await p.keyboard.up("w");
    await p.keyboard.up("a");
    const yaw = Number(await canvas.getAttribute("data-heading"));
    console.log("heading", yaw);
    assert.ok(Math.abs(yaw) > 0.01);
    await frame.getByText("Camera", { exact: true }).click();
    await frame.getByText("Hood", { exact: true }).waitFor();
    await frame.getByText("Reset", { exact: true }).click();
    await p.waitForTimeout(1000);
    assert.equal(Number(await canvas.getAttribute("data-heading")), 0);
    console.log("PASS steering camera reset");
  }
  const before = last.source;
  const download = p.waitForEvent("download");
  await p.getByText("Export", { exact: true }).first().click();
  const dl = await download;
  assert.equal(await dl.failure(), null);
  console.log("ZIP downloaded");
  if (process.env.QA_OUTPUT)
    await dl.saveAs(process.env.QA_OUTPUT + "/" + kind + ".zip");
  if ((kind === "control" && !process.env.QA_REPAIR_ONLY) || kind === "crm") {
    await p.locator("aside .avatar").click();
    await click("Sign out");
    await p.locator(".composer textarea").waitFor();
    await form(false);
    last = null;
    await p
      .locator("aside button")
      .filter({ hasText: prompts[kind].slice(0, 18) })
      .first()
      .click();
    await p.locator("iframe").waitFor();
    assert.equal(before, last.source);
    await p.getByTitle("Restart preview").click();
    await frame.locator("main").waitFor();
    console.log("PASS login restore and restart");
    if (
      (await p.getByTitle("Switch generation engine").innerText()).trim() ===
      "Local"
    )
      await p.getByTitle("Switch generation engine").click();
    const structured = process.env.QA_RECORDS === "1" && kind === "crm";
    if (structured) await submit("Add a Tickets module");
    else
      await submit(
        "Add a keyboard shortcuts help module to src/app.js: a floating Help button bottom right opens and closes an accessible dialog describing Tab and Enter. Preserve all previous features. Change only src/app.js.",
      );
    const old = JSON.parse(before),
      next = JSON.parse(last.source);
    const changed = Object.keys(old.files).filter(
      (k) => old.files[k] !== next.files[k],
    );
    console.log("changes", changed);
    assert.deepEqual(
      changed.sort(),
      structured ? ["routes.js", "src/app.js"] : ["src/app.js"],
    );
    if (await frame.locator("select[name=mode]").count()) {
      await frame
        .locator("input[name=email]")
        .fill(crypto.randomUUID() + "@example.invalid");
      await frame.locator("input[name=password]").fill(crypto.randomUUID());
      await frame.locator("select[name=mode]").selectOption("Register");
      await frame.locator("form[data-form=auth] button").click();
    }
    await p.waitForTimeout(900);
    console.log(
      "updated buttons",
      await frame.locator("button").allInnerTexts(),
    );
    if (structured) {
      const label = next.spec.architecture.modules.at(-1);
      assert.match(label, /ticket/i);
      await press(label);
      await frame.getByRole("heading", { name: label, exact: true }).waitFor();
      await frame.locator("main input[name=name]").fill("Ticket example");
      await press("Add record");
      await frame.getByText("Ticket example", { exact: true }).waitFor();
      await press("Contacts");
      await frame
        .getByRole("heading", { name: "Contacts", exact: true })
        .waitFor();
      console.log("PASS new records module and prior Contacts screen");
      await click("History");
      await run(
        () =>
          p
            .getByRole("button", { name: "Restore", exact: true })
            .last()
            .click(),
        true,
      );
      assert.equal(before, last.source);
      console.log("PASS restored exact original version");
    } else {
      await frame.getByRole("button", { name: /help/i }).first().click();
      await frame.getByText(/Tab/i).first().waitFor();
      console.log("PASS new module");
    }
  }
} catch (e) {
  console.log("FAIL", e.message.split("\n")[0].slice(0, 170));
  process.exitCode = 1;
} finally {
  await b.close();
}
