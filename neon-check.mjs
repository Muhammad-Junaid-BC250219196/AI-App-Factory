import { chromium } from "playwright-core";
import express from "express";
import api from "./api/index.js";
import assert from "node:assert/strict";
const server = process.argv[2]
  ? null
  : express().use(express.static("dist"), api).listen(4194);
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
  await p.goto(process.argv[2] || "http://localhost:4194");
  const field=p.locator("textarea").first()
  const brief=("# PROJECT: NEON APEX – 3D OPEN-WORLD RACING CHAMPIONSHIP\n"+"Mobile controls, drift, checkpoints, export source and test.\n".repeat(1000)).slice(0,50000)
  await p.getByLabel("Platform",{exact:true}).selectOption("Game",{force:true})
  await field.fill(brief+"x")
  const submit=()=>p.getByTitle("Build project").click()
  await submit()
  await p.getByText(/Maximum 50,000/).waitFor()
  await field.fill(brief)
  let dialogs=0
  p.on('dialog',d=>++dialogs===1?d.dismiss():d.accept())
  await submit()
  assert.ok(await field.inputValue()===brief)
  await submit()
  assert.equal(dialogs,2)
  await p.getByText(/Preview running/).waitFor({timeout:30000})
  await p.frameLocator('iframe').locator('canvas').first().waitFor()
  console.log('PASS 50001 rejected, 50000 cancel, accept, preview canvas')
} finally {await browser.close();server?.close();process.exitCode=process.exitCode||0}
