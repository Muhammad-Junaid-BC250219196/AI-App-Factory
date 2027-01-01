import { chromium } from "playwright-core";
import express from "express";
import api from "./api/index.js";
import assert from "node:assert/strict";
const server = process.argv[2]
  ? null
  : express().use(express.static("dist"), api).listen(4197);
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
  await p.goto(process.argv[2] || "http://localhost:4197");
  const button = (name) =>
    p.getByRole("button", { name, exact: true }).first().click();
  await button("Projects");
  let approve = true;
  p.on("dialog",d=>approve ? d.accept() : d.dismiss());
  await button("Build 10 starter apps");
  const del = p.getByRole("button",{name:"Delete all projects (10)"});
  await del.waitFor({timeout:90000});
  console.log("PASS ten projects built");
  await p.getByText(/Build an inventory management/).last().click();
  const f=p.frameLocator("iframe");
  await f.getByText("Update stock",{exact:true}).click();
  for(const [k,v] of Object.entries({sku:"AB",product:"Lamp",quantity:"4",minimum:"6"}))await f.locator('input[name='+k+']').fill(v);
  await f.getByText("Save stock").click();
  await f.getByText("Lamp",{exact:true}).waitFor();
  await f.getByText(/Reorder now/).waitFor();
  console.log("PASS inventory preview and reorder");
  await button("Projects");
  approve=false;
  await del.click();
  await del.waitFor();
  approve=true;
  await del.click();
  await p.getByText("No matching projects").waitFor();
  await p.reload();
  await button("Projects");
  await p.getByText("No matching projects").waitFor();
  console.log("PASS cancel, bulk deletion and reload");
} finally {await browser.close();server?.close()}
