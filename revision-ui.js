import { chromium } from "playwright-core";
import express from "express";
import api from "./api/index.js";
import assert from "node:assert/strict";
const server = process.argv[2]
  ? null
  : express().use(express.static("dist"), api).listen(4198);
const browser = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: ["--no-sandbox", "--enable-unsafe-swiftshader"],
});
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 910 } });
  p.setDefaultTimeout(35000);
  p.on("pageerror", (e) => console.log("Runtime error", e.message));
  p.on("console", (m) => {
    if (m.type() === "error") console.log(m.text().slice(0, 200));
  });
  await p.goto(process.argv[2] || "http://localhost:4198");
  const button = (name) =>
    p.getByRole("button", { name, exact: true }).first().click();
  await button("Templates");
  await p.getByText("Sales CRM",{exact:true}).click();
  await p.getByTitle("Build project").click();
  await p.getByText(/Preview running/).waitFor();
  const change=async prompt=>{
    await p.locator('.chat textarea').fill(prompt);
    await p.getByTitle("Build project").click();
  };
  const f=p.frameLocator("iframe");
  await change("Add Vendors module");
  await f.locator("[data-record-panels] summary").click();
  await f.locator('[data-record-panels] input[name=name]').fill("Cedar");
  await f.getByText("Save record").click();
  await f.getByText("Cedar",{exact:true}).waitFor();
  await change("Add City field to Vendors");
  await f.locator('input[name=city]').waitFor({state:"attached"});
  await button("History");
  await p.getByText("Implementation plan",{exact:true}).first().click();
  await p.getByText("File changes",{exact:true}).first().click();
  await p.getByText("Edited · feature-vendors.js",{exact:true}).first().click();
  await p.locator(".source-change").getByText(/ALTER TABLE/).first().waitFor();
  await p.getByText("Restore",{exact:true}).last().click();
  await p.getByText(/Preview running/).waitFor();
  await f.getByText("New lead").waitFor();
  assert.equal(await f.locator("[data-record-panels]").count(),0);
  console.log("PASS new panel, local save, consecutive update, schema diff and restore");
} finally { await browser.close();server?.close(); }
