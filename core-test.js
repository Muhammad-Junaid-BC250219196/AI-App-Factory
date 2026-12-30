import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { plan } from "./core/plan.js";
import { generate, check } from "./engine.js";
import { selectFiles } from "./core/provider.js";
import { bundle } from "./export.js";
const job = {
  prompt: "Build a professional CRM named Atlas with sales pipelines in PKR",
};
const [source] = await generate(job);
test("Scope, platform, unsupported technologies and request mapping", async () => {
  assert.equal(
    plan("build a multi-tenant enterprise SaaS CRM").complexity,
    "enterprise",
  );
  assert.equal(plan("ERP inventory").category, "ERP");
  assert.equal(plan("2.5D racing game").game, "2.5D");
  assert.equal(plan("mobile app for iOS").kind, "mobile");
  assert.equal(plan("3D racer").kind, "racing");
  assert.equal(plan("dental business website").industry[0], "Dental care");
  await assert.rejects(
    generate({ prompt: "Multiplayer open world racing in Unity" }),
    /Unsupported/,
  );
  assert.equal(JSON.parse(source).spec.currency, "PKR");
  assert.equal(JSON.parse(source).spec.name, "Atlas");
});
test("Incremental change preserves backend and limits model context", async () => {
  const before = JSON.parse(source),
    [after] = await generate({
      source,
      prompt: "Change the theme color to orange",
    });
  const edited = JSON.parse(after);
  assert.deepEqual(
    Object.keys(before.files).filter(
      (p) => before.files[p] !== edited.files[p],
    ),
    ["src/style.css"],
  );
  assert.deepEqual(
    selectFiles(
      { source, prompt: "Only adjust typography in src/style.css" },
      before,
    ),
    ["src/style.css"],
  );
});
test("Reject path injection, invalid scripts, unsafe package changes and malformed snapshots", () => {
  for (const [p, v] of [
    ["../secret", "x"],
    ["src/app.js", "let = ("],
    ["package.json", '{"scripts":{"start":"bad"}}'],
    ["src/index.html", "<title>A</title><main><script>alert(1)</script>"],
  ]) {
    let doc = JSON.parse(source);
    doc.files[p] = v;
    let bad = JSON.stringify(doc);
    assert.throws(() => check(bad));
    assert.throws(() => bundle({ source: bad }));
  }
});
test("Controlled provider contract: one targeted syntax repair, reserved budget and routing", async (t) => {
  delete process.env.DATABASE_URL;
  process.env.DATA_DIR = mkdtempSync("/tmp/planner-db-");
  process.env.AI_KEY = "test-only";
  process.env.AI_ADVANCED = "fixture-large";
  process.env.AI_URL = "https://fixture.invalid/v1";
  const { q } = await import("./db.js");
  const uid = crypto.randomUUID(),
    id = crypto.randomUUID(),
    project = crypto.randomUUID();
  await q("insert into users(id) values($1)", uid);
  await q("insert into jobs(id,uid) values($1,$2)", id, uid);
  const old = globalThis.fetch,
    requests = [];
  t.after(() => {
    globalThis.fetch = old;
  });
  globalThis.fetch = async (url, opts) => {
    assert.equal(url, "https://fixture.invalid/v1/chat/completions");
    const req = JSON.parse(opts.body);
    requests.push(JSON.parse(req.messages[1].content));
    assert.equal(req.model, "fixture-large");
    const response = {
      files: {
        "src/app.js":
          requests.length === 1
            ? "const x = ("
            : JSON.parse(source).files["src/app.js"] + "\n// repaired",
      },
    };
    return Response.json({
      usage: { prompt_tokens: 20, completion_tokens: 15, total_tokens: 35 },
      choices: [{ message: { content: JSON.stringify(response) } }],
    });
  };
  const j = {
    id,
    source,
    uid,
    project,
    email: "user@example.org",
    prompt: "Change behavior of src/app.js",
    use_ai: true,
  };
  const [fixed] = await generate(j);
  assert.ok(fixed.includes("// repaired"));
  assert.equal(requests.length, 2);
  assert.deepEqual(Object.keys(requests[1].files), ["src/app.js"]);
  assert.equal(
    (await q("select tokens from usage where job=$1", id))[0].tokens
      .total_tokens,
    70,
  );
  await q("update ai_settings set budget=100 where id=1");
  await assert.rejects(generate(j), /budget exceeded/);
  await q("update ai_settings set enabled=false where id=1");
  await assert.rejects(generate(j), /disabled/);
  assert.equal(requests.length, 2);
});

test("Offline contract only: AI CRM uses blank app, staged schema and client, bounded HTTP 429 fallback", async (t) => {
  delete process.env.DATABASE_URL;
  process.env.DATA_DIR = mkdtempSync("/tmp/contract-db-");
  process.env.AI_KEY = "test-only";
  process.env.AI_URL = "https://fixture.invalid/v1";
  const { q } = await import("./db.js");
  await q("update ai_settings set enabled=true,budget=200000 where id=1");
  const uid = crypto.randomUUID(),
    id = crypto.randomUUID();
  await q("insert into users(id) values($1)", uid);
  await q("insert into jobs(id,uid) values($1,$2)", id, uid);
  const old = globalThis.fetch;
  process.env.AI_FALLBACK_KEY = "fixture-second";
  process.env.AI_FALLBACK_URL = "https://backup.invalid/v1";
  t.after(() => {
    globalThis.fetch = old;
    delete process.env.AI_FALLBACK_KEY;
    delete process.env.AI_FALLBACK_URL;
  });
  let n = 0;
  const tasks = [];
  globalThis.fetch = async (url, opts) => {
    n++;
    if (n === 1) return new Response("", { status: 429 });
    assert.equal(url, "https://backup.invalid/v1/chat/completions");
    assert.equal(opts.headers.Authorization, "Bearer fixture-second");
    const task = JSON.parse(JSON.parse(opts.body).messages[1].content);
    tasks.push(task);
    const result =
      n === 2
        ? { features: ["Test workflow"], design: "fixture" }
        : n === 3
          ? {
              files: {
                "migration.sql":
                  task.files["migration.sql"] +
                  "\nCREATE TABLE IF NOT EXISTS test(id INTEGER PRIMARY KEY);",
                "routes.js":
                  "export function routes({app}){app.get('/api/test',(_,res)=>res.json([]))}",
              },
            }
          : {
              files: {
                "src/app.js": "main.textContent='contract test'",
                "src/style.css": "body{color:black}",
              },
            };
    return Response.json({
      usage: { prompt_tokens: 10, completion_tokens: 10, total_tokens: 20 },
      choices: [{ message: { content: JSON.stringify(result) } }],
    });
  };
  const [s] = await generate({
    id,
    uid,
    email: "fixture@example.org",
    prompt: "Build a custom CRM",
    use_ai: true,
  });
  const doc = JSON.parse(s);
  assert.equal(doc.spec.kind, "custom");
  assert.equal(tasks[2].files["src/app.js"], "// model must implement");
  assert.match(tasks[2].implemented["routes.js"], /api\/test/);
  assert.equal(n, 4);
  assert.equal(
    (await q("select * from model_calls where job=$1", id)).length,
    4,
  );
  assert.ok(!s.includes(process.env.AI_FALLBACK_KEY));
});

test("Deployment token is opt-in and locked to Vercel Gateway", async () => {
  const { providerConfig } = await import("./core/credentials.js");
  const e = { VERCEL_OIDC_TOKEN: "test-id", AI_URL: "https://other.invalid" };
  assert.equal(providerConfig(e).key, undefined);
  e.AI_GATEWAY = "1";
  assert.equal(providerConfig(e).base, "https://ai-gateway.vercel.sh/v1");
  assert.equal(providerConfig(e).key, "test-id");
  e.AI_KEY = "other";
  assert.equal(providerConfig(e).key, "other");
  assert.equal(providerConfig(e).base, e.AI_URL);
});

test("Gemini uses native JSON requests, counts usage and redacts error text", async () => {
  const { geminiRequest, geminiResult, geminiError } =
    await import("./core/gemini.js");
  const req = geminiRequest(
    "gemini-3.1-flash-lite",
    "private-fixture",
    "build",
    "task",
    800,
  );
  assert.ok(
    !req.url.includes("private-fixture") &&
      !req.body.includes("private-fixture"),
  );
  assert.equal(
    JSON.parse(req.body).generationConfig.responseMimeType,
    "application/json",
  );
  const result = geminiResult({
    candidates: [{ content: { parts: [{ text: "{}" }] } }],
    usageMetadata: {
      promptTokenCount: 5,
      candidatesTokenCount: 7,
      totalTokenCount: 12,
    },
  });
  assert.equal(result.usage.total_tokens, 12);
  assert.equal(result.choices[0].message.content, "{}");
  assert.equal(
    geminiError({
      error: {
        message: "private-fixture",
        details: [{ reason: "SERVICE_DISABLED" }],
      },
    }),
    "SERVICE_DISABLED",
  );
});

test("Groq credentials are isolated from Gemini settings", async () => {
  const { providerConfig } = await import("./core/credentials.js");
  const e = {
    AI_KEY: "google-fixture",
    AI_URL: "https://generativelanguage.googleapis.com/v1beta/openai",
    AI_MODEL: "gemini",
    GROQ_API_KEY: "groq-fixture",
  };
  const c = providerConfig(e);
  assert.equal(c.key, "groq-fixture");
  assert.equal(c.base, "https://api.groq.com/openai/v1");
  assert.equal(c.model, "openai/gpt-oss-120b");
  assert.equal(providerConfig({ ...e, GROQ_API_KEY: " " }).key, e.AI_KEY);
});
test("LeafClock regressions identify faulty files and reject broken bindings", async () => {
  const { contract, fileFor } = await import("./core/qa.js");
  const doc = JSON.parse(source);
  doc.spec.aiCustom = true;
  for (const [path, code] of [
    ["routes.js", "stmt.run([id]);"],
    ["routes.js", "stmt.lastInsertRowid"],
    ["src/app.js", "const {page}=screen;"],
    ["src/app.js", "if(screen.page){}"],
  ]) {
    const bad = { ...doc, files: { ...doc.files, [path]: code } };
    assert.throws(
      () => contract(bad),
      (e) => fileFor(e.message) === path,
    );
  }
});
test("A failed check does not overwrite the previous snapshot", async () => {
  const { verifyJob } = await import("./core/qa.js");
  const before = source,
    events = [];
  await assert.rejects(
    verifyJob(
      { use_ai: false },
      source,
      { repairs: 0 },
      async (...a) => events.push(a),
      async () => ({ stage: "test", error: "src/app.js: controlled failure" }),
    ),
    /controlled failure/,
  );
  assert.equal(events.at(-1)[0], "test failed");
  assert.equal(source, before);
});
test("Groq schemas constrain generated files to the requested paths", async () => {
  const { fileSchema } = await import("./core/provider.js");
  const f = fileSchema(["src/app.js"]).json_schema;
  assert.equal(f.strict, true);
  assert.equal(f.schema.properties.files.additionalProperties, false);
  assert.deepEqual(f.schema.properties.files.required, ["src/app.js"]);
});

test("New custom domain migrations keep shared authentication tables once", async () => {
  const { withBaseTables } = await import("./core/provider.js");
  const base = "CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY);";
  const merged = withBaseTables(
    base,
    "CREATE TABLE IF NOT EXISTS leads(id INTEGER);",
  );
  assert.equal(withBaseTables(base, merged), merged);
  assert.ok(merged.startsWith(base) && merged.includes("leads"));
});
test("Custom projects cannot redefine shared registration", async () => {
  const { contract } = await import("./core/qa.js");
  assert.throws(
    () =>
      contract({
        spec: { aiCustom: true },
        files: {
          "src/app.js": "",
          "routes.js": 'app.post("/api/register", handler)',
        },
      }),
    /duplicate auth/,
  );
});
test("Repeated API failures switch repair files without weakening auth", async () => {
  const { repairTarget } = await import("./core/qa.js");
  const error = "src/app.js: API GET /api/records returned 400";
  assert.equal(repairTarget(error), "src/app.js");
  assert.equal(repairTarget(error, error), "routes.js");
  assert.equal(repairTarget(error.replace("400", "500")), "routes.js");
  const denied = error.replace("400", "403");
  assert.equal(repairTarget(denied, denied), "src/app.js");
});
test("Record modules preserve unrelated source and fail on divergent contracts", async () => {
  const { extendRecords } = await import("./core/modules.js");
  const line = 'const model={"modules":["Projects"]};\n';
  const doc = {
    spec: { adapter: "saas", architecture: {}, features: [] },
    files: {
      "src/app.js": line + "// browser",
      "routes.js": line + "// server",
      "migration.sql": "keep",
    },
  };
  assert.deepEqual(extendRecords(doc, "Tickets"), ["src/app.js", "routes.js"]);
  assert.equal(doc.files["migration.sql"], "keep");
  assert.ok(doc.files["routes.js"].endsWith("// server"));
  assert.throws(() => extendRecords(doc, "tickets"), /already/);
  doc.files["routes.js"] = "diverged";
  const copy = JSON.stringify(doc);
  assert.throws(() => extendRecords(doc, "Clients"), /differ/);
  assert.equal(JSON.stringify(doc), copy);
});
test("Provider quota boundaries and bounded retries", async () => {
  const { providerFailure: f } = await import("./core/limits.js");
  assert.equal(
    f(
      429,
      { error: { message: "Tokens per day (TPD) limit reached" } },
      null,
      0,
    ).wait,
    0,
  );
  assert.equal(f(429, null, "35", 0).wait, 36000);
  assert.equal(f(429, null, "Thu, 01 Jan 1970 00:00:04 GMT", 0, 0).wait, 5000);
  assert.equal(f(503, null, null, 1).wait, 3000);
  assert.equal(f(400, null, null, 0).wait, 0);
  assert.equal(f(401, null, null, 0).wait, 0);
});
test("ZIP snapshot restores every file and rejects credential patterns", async () => {
  const { unzipSync, strFromU8 } = await import("fflate");
  const archive = unzipSync(bundle({ source }));
  const snapshot = strFromU8(archive["factory.json"]);
  const [restored] = await generate({
    input: snapshot,
    prompt: "Import factory.json",
  });
  assert.equal(restored, source);
  check(restored);
  assert.ok(archive[".env.example"] && archive["DEPLOY.md"]);
  for (const [k, v] of Object.entries(JSON.parse(restored).files))
    assert.equal(strFromU8(archive[k]), v);
  const d = JSON.parse(source);
  d.spec.brief = "gsk_" + "x".repeat(40);
  assert.throws(() => bundle({ source: JSON.stringify(d) }), /secret/);
});
test("Direct ZIP import checks consistency, duplicates, paths and corruption", async () => {
  const { readArchive } = await import("./core/archive.js");
  const { zipSync, unzipSync } = await import("fflate");
  const archive = bundle({ source });
  assert.equal(readArchive(archive), source);
  const entries = unzipSync(archive);
  for (const name of [
    "../escape",
    "/root",
    "src/../../file",
    "src\\bad",
    "not-part-of-export",
  ])
    assert.throws(() =>
      readArchive(zipSync({ ...entries, [name]: new Uint8Array([1]) })),
    );
  assert.throws(() =>
    readArchive(zipSync({ ...entries, "src/app.js": new Uint8Array([1]) })),
  );
  assert.throws(() => readArchive(archive.subarray(0, 64)));
  const corrupt = Buffer.from(archive);
  corrupt[55] ^= 1;
  assert.throws(() => readArchive(corrupt));
});
test("Record fields, domain profiles and migration review", async () => {
  const { adapter, compileModules } = await import("./core/modules.js");
  const { taskGraph } = await import("./core/pipeline.js");
  const prompt = "Create ERP inventory and invoices";
  const spec = { ...plan(prompt), kind: "custom", aiCustom: true };
  const files = {};
  const doc = {
    factoryVersion: 2,
    spec,
    files,
    stages: taskGraph(spec, files),
  };
  assert.equal(adapter(prompt), "saas");
  compileModules(doc, "saas", { title: "Ops", headline: "Operations" });
  assert.ok(spec.architecture.modules.includes("Inventory"));
  const [updated] = await generate({
    source: JSON.stringify(doc),
    prompt: "Add a Warehouse field to Inventory",
  });
  const next = JSON.parse(updated);
  assert.ok(next.spec.architecture.fields.Inventory.includes("Warehouse"));
  assert.equal(next.files["migration.sql"], files["migration.sql"]);
  assert.equal(
    next.files["src/app.js"].split("\n")[0],
    next.files["routes.js"].split("\n")[0],
  );
  const { changedFiles } = await import("./core/revisions.js");
  const [extended] = await generate({ source: updated, prompt: "Add a Vendors module" });
  assert.deepEqual(changedFiles(updated, extended), [
    { action: "Edited", path: "routes.js" },
    { action: "Edited", path: "src/app.js" },
  ]);
  assert.ok(JSON.parse(extended).spec.architecture.modules.includes("Vendors"));
  await assert.rejects(generate({ source: extended, prompt: "Add a Vendors module" }), /already exists/);
  assert.ok(!next.spec.architecture.modules.includes("Vendors"));
  next.files["migration.sql"] += "\nDROP TABLE records;";
  assert.throws(() => check(JSON.stringify(next)), /destructive/);
});
test("Expo journal and static deployment exports have required files", async () => {
  const { unzipSync } = await import("fflate");
  const { readArchive } = await import("./core/archive.js");
  for (const [prompt, paths] of [
    [
      "Expo mobile journal",
      [
        "native/package.json",
        "native/package-lock.json",
        "native/index.js",
        "native/App.js",
        "native/api.mjs",
        "native/app.json",
      ],
    ],
    ["3D racing game", ["deploy-static.mjs"]],
  ]) {
    const [src] = await generate({ prompt });
    const zip = bundle({ source: src });
    assert.equal(readArchive(zip), src);
    for (const path of paths) assert.ok(unzipSync(zip)[path]);
  }
});
