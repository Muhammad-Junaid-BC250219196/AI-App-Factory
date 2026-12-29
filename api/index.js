import { promptError, originalBrief } from "../core/brief.js";
import { configured } from "../core/credentials.js";
// Vercel production entry. Keep state in PostgreSQL or in the user's browser.
import { rateLimit } from "express-rate-limit";
import express from "express";
import { generate, check } from "../engine.js";
import { bundle } from "../export.js";
const guest = express();
guest.use(
  rateLimit({ limit: 90, windowMs: 60000 }),
  express.json({ limit: "2mb" }),
);
guest.get("/api/state", (_, res) =>
  res
    .set("Cache-Control", "no-store")
    .json({ browserOnly: true, brand: process.env.BRAND || "AI App Factory" }),
);
guest.post("/api/local", async (req, res) => {
  try {
    const { prompt, source, input, previous } = req.body;
    const issue = promptError(originalBrief(prompt, req.body.target));
    if (issue) throw Error(issue);
    if (
      [source, input, previous].some(
        (v) => v != null && (typeof v !== "string" || v.length > 150000),
      )
    )
      throw Error("Invalid request or source size");
    const [html, summary] = await generate({
      prompt,
      source,
      input,
      previous,
      browserOnly: true,
      target: ["Mobile", "Web", "Game"].includes(req.body.target)
        ? req.body.target
        : "Web",
    });
    res.json({ source: html, summary, report: check(html) });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});
guest.post("/api/export", (req, res) => {
  try {
    const { source, prompt, target, id, project } = req.body;
    if (
      typeof source !== "string" ||
      ![id, project].every(
        (x) => typeof x === "string" && /^[0-9a-f-]{36}$/.test(x),
      )
    )
      throw Error();
    res
      .attachment("app.zip")
      .send(
        bundle({ source, prompt, target, id, project, report: check(source) }),
      );
  } catch {
    res.status(400).json({ error: "Invalid export" });
  }
});
let server;
export default async function handler(req, res) {
  if (req.url.split("?")[0] === "/api/health") {
    res.setHeader("Cache-Control", "no-store");
    if (!process.env.DATABASE_URL)
      return res
        .status(200)
        .json({ storage: "browser", ai: "disabled", ready: false });
    try {
      const { q } = await import("../db.js");
      const [settings] = await q("select enabled from ai_settings where id=1");
      await q("select status from model_calls limit 0");
      return res.status(200).json({
        storage: "postgres",
        ai:
          settings.enabled && configured()
            ? "configured-unverified"
            : "disabled",
      });
    } catch {
      return res.status(503).json({ storage: "unavailable" });
    }
  }
  if (!process.env.DATABASE_URL) return guest(req, res);
  server ??= import("../server.js");
  try {
    return (await server).default(req, res);
  } catch {
    console.error("Database initialization failed");
    return res.status(503).json({
      error: "Cloud workspace unavailable. Check database configuration.",
    });
  }
}
