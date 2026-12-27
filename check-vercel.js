import express from "express";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { unzipSync } from "fflate";
import { readFileSync } from "node:fs";
import api from "./api/index.js";
const server = process.argv[2]
  ? null
  : express().use(express.static("dist"), api).listen(3537);
const browser = await chromium.launch({
  executablePath: process.env.CHROME || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
try {
  const p = await browser.newPage();
  p.setDefaultTimeout(12000);
  p.on("pageerror", (e) => console.log(e.message));
  p.on("console", (m) => {
    if (m.type() === "error") console.log(m.text().slice(0, 180));
  });
  await p.goto(process.argv[2] || "http://localhost:3537");
  await p.getByText("Ecommerce store", { exact: true }).click();
  await p.getByTitle("Build project").click();
  const f = p.frameLocator("iframe");
  await f.getByRole("button", { name: "Add" }).first().click();
  await f.locator("p").filter({ hasText: "$24" }).waitFor();
  console.log("PASS load, generate, preview and cart");
  await p.reload();
  await p
    .locator("aside .cut")
    .filter({ hasText: "ecommerce" })
    .first()
    .click();
  await f.getByRole("button", { name: "Add" }).first().waitFor();
  console.log("PASS reload and reopen");
  await p.locator("textarea").first().fill("Change color to orange");
  await p.getByTitle("Build project").click();
  await p.getByText(/Applied orange/).waitFor();
  const waiting = p.waitForEvent("download");
  await p.getByText("Export", { exact: true }).click();
  let file = await waiting;
  const data = unzipSync(readFileSync(await file.path()));
  assert.match(Buffer.from(data["www/index.html"]).toString(), /orange/);
  assert.ok(data["service.js"] && data["www/admin.html"]);
  console.log("PASS update and ZIP contents");
} finally {
  await browser.close();
  server?.close();
}
