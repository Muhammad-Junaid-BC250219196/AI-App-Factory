import express from "express";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { collection, prompts } from "./core/pocket/list.js";
import { generate, check } from "./engine.js";
import { readFileSync } from "node:fs";
const server = process.argv[2]
  ? null
  : express().use(express.static("dist")).listen(4535, "127.0.0.1");
const url = process.argv[2] || "http://127.0.0.1:4535";
const browser = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: [
    "--no-sandbox",
    ...(process.env.TEST_PROXY_TLS === "1"
      ? ["--ignore-certificate-errors"]
      : []),
  ],
});
try {
  const ctx = await browser.newContext({
    ignoreHTTPSErrors: process.env.TEST_PROXY_TLS === "1",
    viewport: { width: 375, height: 810 },
  });
  const p = await ctx.newPage();
  p.setDefaultTimeout(6500);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const fill = (k, v) => p.fill("#" + k, v),
    click = (k) => p.click("#" + k),
    tab = (i) => p.click('[data-tab="' + i + '"]'),
    see = (t) => p.getByText(t, { exact: false }).first().waitFor();
  for (const [i, [slug, title, brand]] of collection.entries()) {
    const [source] = await generate({
      target: "Mobile",
      prompt: prompts[i][2],
    });
    check(source);
    assert.ok(
      source === readFileSync("dist/mobile/" + slug + "/index.html", "utf8"),
    );
    let r = await p.goto(url + "/mobile/" + slug + "/index.html");
    assert.equal(r.status(), 200);
    if(process.argv[2]) await p.waitForFunction(()=>!!navigator.serviceWorker.controller,null,{timeout:25000});
    await p.locator("nav button").first().waitFor();
    assert.equal(await p.locator("body").getAttribute("data-app"), slug);
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    if (slug === "life") {
      await fill("text", "Collect books");
      await click("save");
      await p.reload();
      await see("Collect books");
      await click("done0");
      await see("✓ Done");
    }
    if (slug === "studio") {
      await p.setInputFiles("#photo", "core/pocket/life192.png");
      await p.waitForSelector("canvas");
      await p.selectOption("#crop", { index: 1 });
      const evt = p.waitForEvent("download");
      await click("save");
      assert.equal((await evt).suggestedFilename(), "studio.png");
    }
    if (slug === "coach") {
      await click("keep"); await tab(3); await p.locator("#work summary").first().click(); await click("known");
      await see("No cards due"); await tab(4); await fill("name","Sam");
      await click("save"); await p.reload(); await see("Welcome, Sam");
      await click("start"); await fill("speech","I am agree with you.");
      await p.locator("#ask").waitFor(); await tab(2); await see("Completed tutor turns");
    }
    if (slug === "money") {
      await fill("name", "Books");
      await fill("cost", "124");
      await click("save");
      await tab(1);
      await see("124.00 spent");
    }
    if (slug === "fit") {
      await click("plan");
      await see("Shoulder rolls");
      await tab(1);
      await fill("move", "Walk");
      await fill("minutes", "12");
      await click("save");
      await see("Walk · 12");
    }
    if (slug === "brain") {
      const nums = (await p.locator("article h2").last().innerText())
        .split(" · ")
        .map(Number);
      await fill("n", String(nums[3] + nums[1] - nums[0]));
      await click("check");
      await see("Solved!");
      await tab(1);
      await click("c0");
      await click("c1");
      await see("1 turns");
    }
    if (slug === "food") {
      await tab(2);
      await fill("shop", "Pasta");
      await click("save");
      await p.reload();
      await tab(2);
      assert.equal(await p.inputValue("#shop"), "Pasta");
    }
    if (slug === "study") {
      await tab(1);
      await fill("q", "2+3");
      await fill("a", "5");
      await click("save");
      await tab(2);
      await fill("reply", "5");
      await click("check");
      await see("1 / 1");
    }
    if (slug === "habit") {
      await fill("name", "Water");
      await click("save");
      await click("tick0");
      await see("1 day streak");
    }
    if (slug === "social") {
      await tab(1);
      await fill("copy", "New collection");
      const evt = p.waitForEvent("download");
      await click("export");
      assert.equal((await evt).suggestedFilename(), "post.png");
    }
    assert.deepEqual(errors, []);
    if (process.argv[2]) {
      await p.waitForFunction(
        () => !!navigator.serviceWorker.controller,
        null,
        { timeout: 18000 },
      );
      await ctx.setOffline(true);
      try {
        await p.reload();
        await p.locator("nav button").first().waitFor();
      } finally {
        await ctx.setOffline(false);
      }
    }
    console.log("PASS", brand);
  }
} finally {
  await browser.close();
  server?.close();
}
