import express from "express";
import { rateLimit } from "express-rate-limit";
import { DatabaseSync } from "node:sqlite";
import { randomBytes, createHash, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { readFileSync } from "node:fs";
import { routes } from "./routes.js";
const app = express(),
  db = new DatabaseSync(process.env.DB_PATH || "project.sqlite"),
  derive = promisify(scrypt);
db.exec("PRAGMA foreign_keys=ON;PRAGMA journal_mode=WAL;");
db.exec(readFileSync("migration.sql", "utf8"));
const hash = (s) => createHash("sha256").update(s).digest("hex");
function valid(ok, message, status = 400) {
  if (!ok) throw Object.assign(Error(message), { status });
}
function str(s, max = 120) {
  valid(
    typeof s === "string" && s.trim() && s.length <= max,
    "Missing or invalid field",
  );
  return s.trim();
}
app.disable("x-powered-by");
app.use(
  "/api",
  rateLimit({ limit: 120, windowMs: 60000 }),
  express.json({ limit: "32kb" }),
  (req, res, next) => {
    res.set("Cache-Control", "no-store");
    const origin = req.headers.origin;
    if (origin && process.env.APP_ORIGIN === origin) {
      res.set({
        "Access-Control-Allow-Origin": origin,
        Vary: "Origin",
        "Access-Control-Allow-Headers": "Content-Type, Authorization",
        "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      });
      if (req.method === "OPTIONS") return res.sendStatus(204);
    }
    if (req.method === "POST")
      valid(req.is("application/json"), "JSON required", 415);
    const token = req.headers.authorization?.replace(/^Bearer /, "") || "";
    req.key = hash(token);
    req.user = db
      .prepare(
        "SELECT users.id,email FROM sessions JOIN users ON uid=users.id WHERE digest=? AND expires>?",
      )
      .get(req.key, Date.now());
    next();
  },
);
app.post(
  "/api/auth",
  rateLimit({ limit: 18, windowMs: 60000 }),
  async (req, res) => {
    const email = str(req.body.email, 254).toLowerCase(),
      password = req.body.password;
    valid(
      /^\S+@\S+\.\S+$/.test(email) &&
        typeof password === "string" &&
        password.length >= 10 &&
        password.length <= 256,
      "Enter an email and at least ten password characters",
    );
    let user = db.prepare("SELECT * FROM users WHERE email=?").get(email);
    const salt = user?.salt || randomBytes(16).toString("hex"),
      key = await derive(password, salt, 64);
    if (req.body.register) {
      valid(!user, "Account unavailable", 409);
      const id = db
        .prepare("INSERT INTO users(email,salt,password) VALUES(?,?,?)")
        .run(email, salt, key).lastInsertRowid;
      user = { id };
    } else
      valid(
        user && timingSafeEqual(user.password, key),
        "Invalid credentials",
        401,
      );
    const token = randomBytes(32).toString("hex");
    db.prepare("DELETE FROM sessions WHERE expires<=?").run(Date.now());
    db.prepare("INSERT INTO sessions VALUES(?,?,?)").run(
      hash(token),
      user.id,
      Date.now() + 86400000,
    );
    res.json({ token, email });
  },
);
app.post("/api/logout", (req, res) => {
  db.prepare("DELETE FROM sessions WHERE digest=?").run(req.key);
  res.json({ ok: true });
});
const owner = (req, res, next) => {
  valid(
    process.env.OWNER_KEY &&
      req.headers.authorization === "Bearer " + process.env.OWNER_KEY,
    "Owner access required",
    403,
  );
  next();
};
const auth = (req, res, next) => {
  valid(req.user, "Sign in required", 401);
  next();
};
routes({ app, db, valid, str, auth, owner });
app.use(express.static("dist"));
app.use((req, res) => res.status(404).json({ error: "Route unavailable" }));
app.use((e, req, res, next) => {
  res
    .status(e.status || 500)
    .json({ error: e.status ? e.message : "Request failed" });
});
app.listen(process.env.PORT || 4000, process.env.HOST || "127.0.0.1", () =>
  console.log("Ready"),
);
