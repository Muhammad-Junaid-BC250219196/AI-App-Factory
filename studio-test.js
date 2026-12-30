import { chromium } from "playwright-core";
import express from "express";
import api from "./api/index.js";
import assert from "node:assert/strict";
const server = process.argv[2]
  ? null
  : express().use(express.static("dist"), api).listen(4191);
const browser = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: ["--no-sandbox", "--enable-unsafe-swiftshader"],
});
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 910 } });
  p.setDefaultTimeout(18000);
  p.on("pageerror", (e) => console.log("Runtime error", e.message));
  p.on("console", (m) => {
    if (m.type() === "error") console.log(m.text().slice(0, 200));
  });
  await p.goto(process.argv[2] || "http://localhost:4191");
  const button = (name) =>
    p.getByRole("button", { name, exact: true }).first().click();
  for (let name of [
    "Sales CRM",
    "Business website",
    "Commerce platform",
    "AI assistant",
    "Mobile journal",
    "3D racing",
  ]) {
    await button("Templates");
    await p.getByText(name, { exact: true }).click();
    await p.getByTitle("Build project").click();
    await p.getByText(/Preview running/).waitFor({ timeout: 25000 });
    let f = p.frameLocator("iframe");
    if (name === "Sales CRM") {
      await f.getByText("New lead").click();
      await f.locator("input[name=company]").fill("Hill");
      await f.locator("input[name=contact]").fill("Jill");
      await f.locator("input[name=email]").fill("a@b.cc");
      await f.getByText("Save lead").click();
      await f.getByText("Hill", { exact: true }).waitFor();
      await button("Code");
      await button("src/style.css");
      await p
        .locator("textarea.code")
        .fill(
          (await p.locator("textarea.code").inputValue()) +
            "\nbody{background:#ffeeff}",
        );
      await button("Save version");
      await p.getByText("Manual checkpoint", { exact: true }).waitFor();
      await p.getByText(/Preview running/).waitFor();
      await button("History");
      assert.equal(await p.getByText("Restore", { exact: true }).count(), 2);
      await p.getByText("File changes", { exact: true }).first().click();
      const changes = await p.locator("details[open]").first().innerText();
      assert.match(changes, /Edited · src\/style.css/);
      assert.doesNotMatch(changes, /routes.js/);
      await button("Preview");
      await p.getByText(/Preview running/).waitFor();
    }
    if (name === "3D racing") await f.locator("canvas").waitFor();
    await p.screenshot({ path: "/tmp/" + name + ".jpg" });
    await button("Quality");
    await p.getByText("Production readiness unverified").waitFor();
    console.log("Studio pass:", name);
  }
} finally {
  await browser.close();
  server?.close();
}
