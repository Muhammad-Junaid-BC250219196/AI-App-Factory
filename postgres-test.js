import assert from "node:assert/strict";
import express from "express";
import handler from "./api/index.js";
import { once } from "node:events";
if (!process.env.DATABASE_URL || process.env.TEST_DATABASE !== "1")
  throw Error("Use a disposable database and TEST_DATABASE=1");
await import("./db.js");
process.env.VERCEL = "1";
delete process.env.AI_KEY;
const server = express().use(handler).listen(0, "127.0.0.1");
await once(server, "listening");
const request = () => {
  let cookie = "";
  return async (path, body, deny = false) => {
    const r = await fetch(
      "http://127.0.0.1:" + server.address().port + "/api/" + path,
      {
        method: body ? "POST" : "GET",
        headers: { cookie, "Content-Type": "application/json" },
        body: body ? JSON.stringify(body) : undefined,
      },
    );
    cookie = r.headers.get("set-cookie")?.split(";")[0] || cookie;
    const data = await r.json();
    if (deny) assert.ok([403, 401].includes(r.status), path + " " + r.status);
    else assert.ok(r.ok, path + " " + JSON.stringify(data).slice(0, 120));
    return data;
  };
};
try {
  const a = request(),
    b = request(),
    email = crypto.randomUUID() + "@example.org",
    password = crypto.randomUUID();
  assert.equal((await a("health")).storage, "postgres");
  await a("guest", {});
  await a("register", { email, password });
  await b("guest", {});
  const { project } = await a("build", {
    prompt: "Build a sales CRM",
    target: "Web",
  });
  const path = "project/" + project;
  const [v] = await a(path);
  assert.ok(v.source, v.error);
  await a("build/" + project, { prompt: "Change theme to blue" });
  await a("logout", {});
  await a("login", { email, password });
  const history = await a(path);
  assert.equal(history.length, 2);
  assert.equal(history[0].source, v.source);
  assert.ok(history[1].source.includes("blue"));
  await a("build/" + project, { prompt: "Restore", source: v.source });
  assert.equal((await a(path)).at(-1).source, v.source);
  await b(path, null, true);
  for (const method of ["duplicate", "rename", "delete"])
    await b(method + "/" + project, {}, true);
  await a("rename/" + project, { title: "New name" });
  const copy = await a("duplicate/" + project, {});
  assert.equal((await a("project/" + copy.project))[0].source, v.source);
  await a("delete/" + project, {});
  await a(path, null, true);
  assert.equal((await a("state")).projects.length, 1);
  const { code } = await a("recovery", { password });
  const next = { email, code, password: crypto.randomUUID() };
  await b("recover", next);
  await b("recover", next, true);
  await a("project/" + copy.project, null, true);
  await b("login", next);
  assert.equal((await b("state")).projects[0].id, copy.project);
  console.log(
    "PASS PostgreSQL registration, versions, login persistence, restore, isolation, rename, copy, soft delete, single-use recovery and invalidation",
  );
} finally {
  server.close();
  await (await import("./db.js")).close();
}
