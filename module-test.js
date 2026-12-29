import { checkWorkspace } from "./core/vm-access.mjs";
// Tests the reviewed compiler with fixed inputs only. No remote model or arbitrary user source executes here.
import { plan } from "./core/plan.js";
import { compileModules, adapter } from "./core/modules.js";
import { taskGraph, validate, markup } from "./core/pipeline.js";
import { mkdtempSync, mkdirSync, writeFileSync, symlinkSync } from "node:fs";
import { spawn, execFileSync } from "node:child_process";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { once } from "node:events";
const browser = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  for (const prompt of [
    "CRM leads",
    "SaaS project management tasks",
    "ecommerce store with sample products",
  ]) {
    const kind = adapter(prompt);
    const spec = { ...plan(prompt), kind: "custom", aiCustom: true };
    const f = {};
    const doc = {
      factoryVersion: 2,
      spec,
      files: f,
      stages: taskGraph(spec, f),
    };
    compileModules(doc, kind, {
      title: "Field",
      headline: "Track daily work",
      states: ["Active", "Done"],
      modules: [],
      products: ["Shirt", "Bag"],
    });
    f["src/index.html"] = markup(doc.spec);
    validate(doc);
    const cwd = mkdtempSync("/tmp/factory-qa-");
    mkdirSync(cwd + "/src");
    symlinkSync(process.cwd() + "/node_modules", cwd + "/node_modules");
    for (const [path, data] of Object.entries({
      ...f,
      "project.json": JSON.stringify(doc.spec),
    }))
      writeFileSync(cwd + "/" + path, data);
    execFileSync(process.execPath, ["build.mjs"], { cwd });
    const key = crypto.randomUUID();
    const proc = spawn(process.execPath, ["runtime.mjs"], {
      cwd,
      env: { PORT: "43891", OWNER_KEY: key },
      stdio: ["ignore", "pipe", "inherit"],
    });
    try {
      await Promise.race([
        once(proc.stdout, "data"),
        once(proc, "exit").then(() => {
          throw Error("Startup failed");
        }),
      ]);
      const url = "http://127.0.0.1:43891/";
      const page = await browser.newPage();
      page.setDefaultTimeout(4000);
      await page.goto(url);
      const account = () => ({
        email: crypto.randomUUID() + "@example.invalid",
        password: crypto.randomUUID(),
      });
      const a = account(),
        b = account();
      const api = async (path, token, body, status = 200) => {
        const res = await fetch(url + "api/" + path, {
          method: body ? "POST" : "GET",
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer " + (token || ""),
          },
          body: body ? JSON.stringify(body) : undefined,
        });
        assert.equal(res.status, status, path + " got " + res.status);
        return res.json();
      };
      const click = (label) =>
        page.getByRole("button", { name: label, exact: true }).first().click();
      const fill = (name, value) =>
        page.locator("main [name=" + name + "]").fill(value);
      if (kind === "commerce") {
        await click("Details");
        await click("Add to cart");
        await click("Cart · 1");
        await click("Checkout");
      }
      await fill("email", a.email);
      await fill("password", a.password);
      await page.locator("select[name=mode]").selectOption("Register");
      await click("Continue");
      await page.locator("form[data-form=auth]").waitFor({ state: "hidden" });
      const t = (await api("auth", null, a)).token;
      const u = (await api("auth", null, { ...b, register: true })).token;
      if (kind === "commerce") {
        await fill("address", "Test street");
        await click("Place order · Pay on delivery");
        await page.getByText("Order recorded").waitFor();
        const [order] = await api("orders", t);
        assert.equal(order.total, 1200);
        assert.equal((await api("products"))[0].stock, 9);
        assert.deepEqual(await api("orders", u), []);
        await api("products", t, {}, 403);
        await api("customers", u, null, 403);
        assert.equal((await api("customers", key))[0].spent, 1200);
        await api("stock", key, { id: 1, stock: 12, previous: 9 });
        await api("stock", key, { id: 1, stock: 14, previous: 9 }, 409);
        assert.equal((await api("products"))[0].stock, 12);
        console.log("PASS owner-only customer totals and stale stock conflict");

        await api("products", key, {
          name: "Test",
          category: "QA",
          price: 145,
          stock: 2,
        });
        await api("fulfil", key, { id: order.id, status: "Shipped" });
        assert.equal((await api("orders", t))[0].status, "Shipped");
        console.log(
          kind,
          "details cart registration checkout inventory order isolation admin fulfilment passed",
        );
      } else {
        await checkWorkspace(url.slice(0, -1), t);
        console.log("VM permissions suite passed");
        for (const k of doc.spec.architecture.modules) {
          await click(k);
          await page.getByRole("heading", { name: k, exact: true }).waitFor();
          await fill("name", "Example " + k);
          await click("Add record");
          await page.getByText("Example " + k, { exact: true }).waitFor();
        }
        await page.locator("#query").fill("missing");
        await page.getByText("No matching records").waitFor();
        await page.locator("#query").fill("");
        await click("Edit");
        await page.getByText("Save changes").waitFor();
        await fill("name", "Changed");
        await click("Save changes");
        await page.getByText("Changed", { exact: true }).waitFor();
        await click("Reports");
        await page.getByText("Active · 1").first().waitFor();
        const space = (await api("spaces", t))[0].id;
        const path = "records?space=" + space;
        const { rows } = await api(path, t);
        assert.equal(rows.length, doc.spec.architecture.modules.length);
        const example = {
          space,
          kind: rows[0].kind,
          name: "Follow up",
          amount: 0,
          status: "Active",
          due: "2030-01-02",
          linked: rows[1].id,
          field0: "QA",
        };
        await api("records", t, example);
        const first = (await api(path, t)).rows[0];
        assert.equal(first.related, rows[1].name);
        assert.equal(first.due, example.due);
        const second = (await api("spaces", t, { name: "Separate" })).id;
        await api("records", t, { ...example, space: second }, 400);
        await api("limits", t, { space, capacity: rows.length + 1 });
        await api("records", t, example, 409);
        console.log(
          "PASS linked records, reminder, cross-workspace rejection and owner limit",
        );
        await api(path, u, null, 403);
        await api("members", t, {
          space,
          email: b.email,
          permission: "Viewer",
        });
        assert.equal((await api(path, u)).access, "Viewer");
        await api("records", u, { space, id: rows[0].id, remove: true }, 403);
        await api("members", t, {
          space,
          email: b.email,
          permission: "Editor",
        });
        await api("records", u, { space, id: rows[0].id, remove: true });
        await api("members", t, {
          space,
          email: b.email,
          permission: "Remove",
        });
        await api(path, u, null, 403);
        const { code } = await api("account/recovery", u, {
          password: b.password,
        });
        const reset = { email: b.email, password: crypto.randomUUID(), code };
        await api("account/reset", null, reset);
        await api("spaces", u, null, 401);
        await api("account/reset", null, reset, 403);
        await api("auth", null, b, 401);
        await api("auth", null, { email: b.email, password: reset.password });
        console.log(
          "PASS generated one-time password recovery, replay rejection, old password and token invalidated",
        );
        await api("logout", t, {});
        await api(path, t, null, 401);
        console.log(
          kind,
          "registration login all modules CRUD search reports access grants revocation logout passed",
        );
      }
      await page.close();
    } finally {
      proc.kill();
      if (proc.exitCode === null && proc.signalCode === null)
        await once(proc, "exit");
    }
  }
} finally {
  await browser.close();
}
