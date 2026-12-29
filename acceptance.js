import { generate, check } from "./engine.js";
import { bundle } from "./export.js";
import { unzipSync } from "fflate";
import { writeFileSync, readFileSync, mkdirSync, mkdtempSync } from "node:fs";
import { execFileSync, spawn } from "node:child_process";
import { join, dirname } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const cases = {
  business:
    "Create a multi-page business website with premium UI, responsive design, functional contact form, backend integration, and SEO foundations.",
  crm: "Create a professional CRM with authentication, customer management, contacts, leads, pipelines, dashboards, search, filtering, and database persistence.",
  commerce:
    "Create a working ecommerce application with products, categories, cart, checkout workflow, customer accounts, and order management.",
  assistant:
    "Create an AI-powered application with an actual model API integration, conversation history, error handling, and usage tracking.",
  mobile:
    "Create a functional cross-platform mobile application with navigation, authentication, forms, data persistence, and responsive mobile UI.",
  racing:
    "Create a genuine playable 3D racing game with full vehicle control, acceleration, braking, reverse, steering, drifting, 3D environment, camera switching, and actual physics.",
};
const dir = mkdtempSync("/tmp/factory-qa-"),
  out = "acceptance-results.json";
const browser = await chromium.launch({
  executablePath: process.env.CHROME || "/usr/bin/chromium",
  args: [
    "--no-sandbox",
    "--enable-unsafe-swiftshader",
    "--use-angle=swiftshader",
  ],
});
const results = process.argv[2] ? JSON.parse(readFileSync(out)) : {};
for (const [kind, prompt] of Object.entries(cases)) {
  if (process.argv[2] && !process.argv.slice(2).includes(kind)) continue;
  const r = (results[kind] = {
    prompt,
    passed: [],
    errors: [],
    skipped: ["Production security and load review"],
  });
  const pass = (s) => {
    r.passed.push(s);
    console.log(kind, s);
  };
  const cwd = join(dir, kind),
    port = 4200 + Object.keys(cases).indexOf(kind),
    url = "http://127.0.0.1:" + port;
  const owner = crypto.randomUUID();
  const env = {
    PATH: process.env.PATH,
    PORT: String(port),
    HOST: "127.0.0.1",
    HOME: cwd,
    OWNER_KEY: owner,
    NODE_ENV: "production",
  };
  let child, p;
  try {
    const [source] = await generate({ prompt, browserOnly: true });
    assert.equal(JSON.parse(source).spec.kind, kind);
    const archive = bundle({
      source,
      id: crypto.randomUUID(),
      project: crypto.randomUUID(),
      report: check(source),
    });
    if (process.env.EXPORT_FIXTURES) {
      mkdirSync(process.env.EXPORT_FIXTURES, { recursive: true });
      writeFileSync(join(process.env.EXPORT_FIXTURES, kind + ".zip"), archive);
    }
    const files = unzipSync(archive);
    for (const [name, bytes] of Object.entries(files)) {
      const file = join(cwd, name);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, bytes);
    }
    pass("Generated, validated and unpacked ZIP");
    // Fixed reviewed factory fixtures only. Never run customer submissions in this harness.
    execFileSync(
      "npm",
      [
        "install",
        "--ignore-scripts",
        "--no-audit",
        "--no-fund",
        "--prefer-offline",
        "--cache",
        "/tmp/npm",
      ],
      {
        cwd,
        timeout: 120000,
        stdio: "pipe",
        env: {
          ...env,
          ...Object.fromEntries(
            Object.entries(process.env).filter(([k]) =>
              /^(HTTPS?_PROXY|NO_PROXY|NODE_EXTRA_CA_CERTS)$/i.test(k),
            ),
          ),
        },
      },
    );
    pass("Installed dependencies");
    execFileSync("npm", ["run", "build"], {
      cwd,
      timeout: 30000,
      env,
      stdio: "pipe",
    });
    pass("Compiled");
    if (kind === "racing") {
      execFileSync(process.execPath, ["deploy-static.mjs", "check"], {
        cwd,
        env,
        timeout: 10000,
      });
      pass("Static deploy preflight validated production assets");
    }
    const launch = async () => {
      child = spawn(
        process.execPath,
        [
          "--permission",
          "--allow-fs-read=" + cwd,
          "--allow-fs-write=" + cwd,
          "--max-old-space-size=128",
          kind === "racing" ? "serve.mjs" : "runtime.mjs",
        ],
        { cwd, env, stdio: ["ignore", "ignore", "pipe"], timeout: 60000 },
      );
      child.stderr.on("data", (d) => {
        if (!String(d).includes("ExperimentalWarning"))
          console.log(kind, d.toString().slice(0, 250));
      });
      for (let i = 0; i < 65; i++) {
        try {
          if ((await fetch(url)).ok) return;
        } catch {}
        await sleep(100);
      }
      throw Error("Server did not start");
    };
    await launch();
    pass("Started exported runtime");
    p = await browser.newPage({ viewport: { width: 1200, height: 800 } });
    p.setDefaultTimeout(7000);
    p.on("pageerror", (e) => r.errors.push(e.message));
    await p.goto(url);
    const click = (name) =>
      p.getByRole("button", { name, exact: true }).first().click();
    const fill = (name, value) =>
      p
        .locator('[name="' + name + '"]')
        .first()
        .fill(value);
    const has = (t) => p.getByText(t, { exact: true }).first().waitFor();
    const api = async (path, data, token = "") =>
      fetch(url + "/api/" + path, {
        method: data ? "POST" : "GET",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + token,
        },
        body: data ? JSON.stringify(data) : undefined,
      });
    const auth = async () => {
      await fill("email", "qa@example.org");
      await fill("password", "testsecure789");
      await p.locator("[name=mode]").selectOption("Register");
      await click("Continue");
      await has("Signed in");
      pass("Account registration and sign-in");
    };
    if (kind === "business") {
      await click("Services");
      await has("From idea to launch.");
      await click("Contact");
      await fill("name", "QA");
      await fill("email", "qa@example.org");
      await fill("message", "Contact request");
      await click("Send enquiry");
      await has("Enquiry received · #1");
      assert.equal((await api("inbox")).status, 403);
      assert.equal(
        (await (await api("inbox", null, owner)).json())[0].message,
        "Contact request",
      );
      assert.ok(await p.locator("meta[name=description]").count());
      pass("Page routes, SEO, contact write and private inbox");
    } else if (kind === "crm") {
      await auth();
      await click("New lead");
      for (let [k, v] of Object.entries({
        company: "Blue Hill",
        contact: "Jo",
        email: "jo@hill.example",
        value: "350",
      }))
        await fill(k, v);
      await click("Save lead");
      await has("Blue Hill");
      await p.locator("[data-id]").selectOption("Won");
      await has("Stage updated");
      await click("Dashboard");
      await has("$350.00");
      await click("Contacts");
      await p
        .getByPlaceholder("Search companies, people, email")
        .fill("absent");
      await has("No matching leads. Add a lead or clear the filter.");
      await p.getByPlaceholder("Search companies, people, email").fill("Jo");
      await p.locator("select[aria-label=Filter]").selectOption("Won");
      await has("Blue Hill");
      let other = await (
        await api("auth", {
          register: true,
          email: "other@example.org",
          password: "testsecure789",
        })
      ).json();
      assert.deepEqual(
        await (await api("deals", null, other.token)).json(),
        [],
      );
      child.kill();
      await new Promise((resolve) => child.once("exit", resolve));
      await launch();
      await p.reload();
      await click("Contacts");
      await has("Blue Hill");
      pass(
        "Contact, pipeline, dashboard, search, filter, account isolation and persistence across restart",
      );
    } else if (kind === "commerce") {
      assert.equal((await api("products", {})).status, 403);
      await click("Manage");
      await fill("key", owner);
      await click("Unlock");
      for (let [k, v] of Object.entries({
        name: "Jacket",
        category: "Outdoor",
        price: "3500",
        stock: "1",
      }))
        await fill(k, v);
      await click("Add product");
      await has("Jacket");
      await p.locator("select").selectOption("Outdoor");
      await click("Add to cart");
      await click("Cart");
      await click("Checkout");
      await auth();
      await fill("address", "Warehouse 1");
      await click("Place order · Pay on delivery");
      await has("Order #1 · $35.00");
      await click("Manage");
      await click("Update status");
      await has("Order updated");
      await click("Orders");
      await has("Packed");
      assert.equal((await (await api("products")).json())[0].stock, 0);
      pass(
        "Inventory permission, category, cart, account, checkout, stock, fulfilment and order history",
      );
      r.skipped.push("Online payment settlement");
    } else if (kind === "assistant") {
      await auth();
      await fill("question", "Hello");
      await click("Send");
      await has("Configure MODEL_KEY and HTTPS endpoint on the server");
      await click("Usage");
      await has("No recorded usage");
      pass("No-key error and usage without fabricated output");
      r.skipped.push(
        "Paid model response, successful history and live token accounting",
      );
    } else if (kind === "mobile") {
      await p.setViewportSize({ width: 375, height: 740 });
      await auth();
      await click("Write");
      await fill("title", "Field notes");
      await fill("body", "Persisted entry");
      await click("Save entry");
      await has("Field notes");
      await p.reload();
      await has("Persisted entry");
      await click("Profile");
      await has("1 entries");
      pass("Mobile web navigation, form, login and persistence");
      for (const platform of ["android", "ios"]) {
        execFileSync(join(cwd, "node_modules/.bin/cap"), ["add", platform], {
          cwd,
          env: { ...env, CI: "1", CAPACITOR_TELEMETRY_DISABLED: "1" },
          timeout: 30000,
          stdio: "pipe",
        });
        pass("Capacitor " + platform + " project created");
      }
      r.skipped.push("Native compilation, signing and device execution");
    } else {
      await p.locator("canvas").waitFor();
      const speed = async () =>
        parseInt(await p.locator("#speed b").innerText());
      await p.keyboard.down("w");
      await p.waitForFunction(
        () => parseInt(document.querySelector("#speed b").textContent) > 5,
        null,
        { timeout: 18000 },
      );
      assert.ok((await speed()) > 0);
      const forward = await speed();
      await p.keyboard.up("w");
      await p.keyboard.down("s");
      await p.waitForFunction(
        (n) => parseInt(document.querySelector("#speed b").textContent) < n,
        forward,
        { timeout: 18000 },
      );
      await p.keyboard.up("s");
      pass("Braking reduces speed");
      await click("Reset");
      await p.keyboard.down("w");
      await p.waitForFunction(
        () =>
          Math.hypot(
            ...document
              .querySelector("canvas")
              .dataset.position.split(",")
              .map(Number),
          ) >= 87.999,
        null,
        { timeout: 65000 },
      );
      await p.waitForTimeout(500);
      assert.ok(
        await p
          .locator("canvas")
          .evaluate(
            (c) =>
              Math.hypot(...c.dataset.position.split(",").map(Number)) <=
              88.001,
          ),
      );
      pass("Outer fence collision constrains vehicle position");
      await p.keyboard.up("w");
      await click("Reset");
      await p.keyboard.down("w");
      await p.keyboard.down("a");
      await p.keyboard.down("Space");
      await p.waitForFunction(
        () =>
          Math.abs(+document.querySelector("canvas").dataset.heading) > 0.02 &&
          Math.abs(+document.querySelector("canvas").dataset.slip) > 0.01,
        null,
        { timeout: 18000 },
      );
      await p.keyboard.up("a");
      await p.keyboard.up("Space");
      await p.keyboard.up("w");
      await click("Camera");
      await has("Hood");
      await click("Camera");
      await has("Overhead");
      await click("Reset");
      await p.keyboard.down("s");
      await p.waitForFunction(
        () => parseInt(document.querySelector("#speed b").textContent) < -2,
        null,
        { timeout: 18000 },
      );
      await p.keyboard.up("s");
      assert.ok((await speed()) < 0);
      assert.ok(
        await p.locator("canvas").evaluate((c) => !!c.getContext("webgl2")),
      );
      pass(
        "WebGL context, forward and reverse speed, camera changes, steering and drift inputs",
      );
      r.skipped.push(
        "Physical accuracy, lap completion and hardware FPS benchmark",
      );
    }
    await p.setViewportSize({ width: 375, height: 740 });
    await sleep(250);
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
      "Mobile overflow",
    );
    pass("375px viewport width");
    if (r.errors.length) throw Error("Runtime errors");
  } catch (e) {
    r.errors.push(e.message.slice(0, 550));
    console.log(
      kind,
      r.errors,
      await p
        ?.locator("body")
        .innerText()
        .catch(() => ""),
    );
    process.exitCode = 1;
  } finally {
    child?.kill();
    await p?.close();
    writeFileSync(out, JSON.stringify(results, null, 2));
  }
}
await browser.close();
