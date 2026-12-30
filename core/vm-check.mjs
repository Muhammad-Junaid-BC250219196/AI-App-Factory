import { checkWorkspace } from "./vm-access.mjs";
// Load bundled Linux shared libraries for this minimal VM.
process.env.AWS_EXECUTION_ENV = "AWS_Lambda_nodejs22.x";
const { default: chromium } = await import("@sparticuz/chromium");
import { chromium as driver } from "playwright-core";
import { setTimeout as sleep } from "node:timers/promises";
const host = "http://127.0.0.1:4000";
const racing = process.argv[2] === "racing";
let browser,
  file = "routes.js";
try {
  let ok = false;
  for (let i = 0; i < 30; i++) {
    try {
      if ((await fetch(host)).ok) {
        ok = true;
        break;
      }
    } catch {}
    await sleep(100);
  }
  if (!ok) throw Error("Server did not start");
  console.log("HTTP GET / 200");
  let token;
  if (!racing) {
    const account = {
      email: crypto.randomUUID() + "@example.invalid",
      password: crypto.randomUUID(),
    };
    const post = (path, data, auth) =>
      fetch(host + "/api/" + path, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + (auth || ""),
        },
        body: JSON.stringify(data),
      });
    const reg = await post("auth", { ...account, register: true });
    if (!reg.ok) throw Error("Registration HTTP " + reg.status);
    const t = (await reg.json()).token;
    if (!(await post("logout", {}, t)).ok) throw Error("Logout failed");
    if ((await post("auth", { ...account, password: "invalid-password" })).ok)
      throw Error("Bad password accepted");
    token = (await (await post("auth", account)).json()).token;
    if (!token) throw Error("Login failed");
    const spec = JSON.parse(
      (await import("node:fs")).readFileSync("project.json", "utf8"),
    );
    for (const [key, fields] of Object.entries(spec.recordPanels || {})) {
      const path = "records/" + key;
      const row = Object.fromEntries(fields.map((f) => [f, "sample"]));
      row.name = crypto.randomUUID();
      if (
        (await fetch(host + "/api/" + path)).status !== 401 ||
        !(await post(path, row, token)).ok
      )
        throw Error("Private record access failed: feature-" + key + ".js");
      const rows = await (
        await fetch(host + "/api/" + path, {
          headers: { Authorization: "Bearer " + token },
        })
      ).json();
      if (
        !rows.some((saved) =>
          Object.keys(row).every((k) => saved[k] === row[k]),
        )
      )
        throw Error("Record did not persist: feature-" + key + ".js");
      console.log("Private record round trip passed: " + key);
    }
    if (process.argv[3] === "workspace") {
      await checkWorkspace(host, token);
      console.log("Workspace isolation, grants and revocation passed");
    }
    console.log(
      "SQLite registration, logout, password rejection and login passed",
    );
  }
  file = "infra";
  browser = await driver.launch({
    args: chromium.args,
    executablePath: await chromium.executablePath(),
    timeout: 10000,
  });
  const p = await browser.newPage();
  p.setDefaultTimeout(4500);

  let error;
  p.on("pageerror", (e) => {
    error ??= e.message;
  });
  p.on("response", (r) => {
    if (r.status() >= 400 && r.url().includes("/api/"))
      error ??=
        "API " +
        r.request().method() +
        " " +
        new URL(r.url()).pathname +
        " returned " +
        r.status();
  });
  file = "src/app.js";
  await p.goto(host, { waitUntil: "load" });
  await p.waitForTimeout(450);
  if (error) throw Error(error);
  if (token && (await p.locator("form[data-form=auth]").count())) {
    await p
      .locator("form[data-form=auth] input[name=email]")
      .fill(crypto.randomUUID() + "@example.invalid");
    await p
      .locator("form[data-form=auth] input[name=password]")
      .fill(crypto.randomUUID());
    await p.locator("form[data-form=auth] select").selectOption("Register");
    await p.locator("form[data-form=auth] button").click();
    try {
      await p.locator("form[data-form=auth]").waitFor({ state: "hidden" });
    } catch {
      throw Error(
        error ||
          "Registration form still visible. Check that render(screen,go) replaces main.innerHTML after shared sign-in and uses api() for private requests.",
      );
    }
    console.log("Browser registration passed");
  } else if (token && (await p.locator("main input[type=password]").count())) {
    throw Error(
      "Replace custom login with start({pages,private:pages,render,click,submit}) to use built-in auth",
    );
  }
  await p.waitForTimeout(600);
  if (!racing) {
    const nav = p.locator("nav [data-action=nav]");
    const count = Math.min(await nav.count(), 6);
    for (let i = 0; i < count; i++) {
      await nav.nth(i).click();
      await p.waitForTimeout(200);
      if (error) throw Error(error);
      if (
        !(await p.locator("main").innerText()) &&
        !(await p.locator("main form, main canvas").count())
      )
        throw Error("Empty navigation target " + i);
    }
    if (count) console.log(count + " navigation targets rendered");
  }
  if (error) throw Error(error);
  if (
    !(await p
      .locator("main")
      .evaluate(
        (m) =>
          m.innerText.trim().length > 0 || !!m.querySelector("canvas,form,img"),
      ))
  )
    throw Error(
      "Empty main after startup. render(screen,go) receives a string screen.",
    );
  console.log("Chromium desktop render passed");
  await p.setViewportSize({ width: 390, height: 844 });
  await p.waitForTimeout(250);
  if (error) throw Error(error);
  console.log(
    (await p.evaluate(() => document.documentElement.scrollWidth <= 392))
      ? "Mobile width passed"
      : "Warning: horizontal overflow at 390px",
  );
} catch (e) {
  console.error(
    file +
      ": " +
      (e.message.match(/error while loading[^\n]*|FATAL[^\n]*/i)?.[0] ||
        e.message.slice(0, 270)),
  );
  process.exitCode = 1;
} finally {
  await browser?.close();
}
