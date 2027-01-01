import { providerFailure } from "./limits.js";
import { geminiRequest, geminiResult, geminiError } from "./gemini.js";
import { providerConfig } from "./credentials.js";
const env = process.env;
const chargeable = [
  "src/index.html",
  "src/style.css",
  "src/app.js",
  "src/services.html",
  "src/contact.html",
  "routes.js",
  "migration.sql",
];
export function selectFiles(j, doc) {
  const available = [
    ...chargeable,
    ...Object.keys(doc.files).filter((p) => /^feature-.*\.js$/.test(p)),
  ].filter((p) => Object.hasOwn(doc.files, p));
  if (!j.source) return available;
  if (
    /^explain\b/i.test(j.prompt) &&
    !available.some((p) => j.prompt.includes(p))
  )
    return available;
  const selected = new Set(available.filter((x) => j.prompt.includes(x)));
  if (!selected.size) {
    if (/style|color|spacing|font|theme|layout|design/i.test(j.prompt))
      selected.add("src/style.css");
    if (
      /page|navigation|screen|component|layout|dashboard|feature/i.test(
        j.prompt,
      )
    ) {
      selected.add("src/index.html");
      selected.add("src/style.css");
      selected.add("src/app.js");
    }
    if (/api|backend|payment|login|database|model|auth/i.test(j.prompt)) {
      selected.add("routes.js");
      selected.add("src/app.js");
    }
    if (/module|entity|crud/i.test(j.prompt))
      for (const file of [
        "src/app.js",
        "src/style.css",
        "routes.js",
        "migration.sql",
      ])
        selected.add(file);
    if (/database|schema|columns?|table/i.test(j.prompt))
      selected.add("migration.sql");
    if (!selected.size) selected.add("src/app.js");
  }
  for (const path of available.filter((p) => p.startsWith("feature-"))) {
    if (
      j.prompt.toLowerCase().includes(path.slice(8, -3).replaceAll("_", " "))
    ) {
      selected.add(path);
      selected.add("routes.js");
    }
  }
  return available.filter((x) => selected.has(x));
}
export async function modelPatch(j, doc, validate) {
  const { q, tx } = await import("../db.js");
  const [settings] = await q("select * from ai_settings where id=1");
  if (!settings.enabled) throw Error("AI disabled by operator");
  const config = providerConfig();
  const url = new URL(config.base);
  if (url.protocol !== "https:" || url.username || url.password)
    throw Error("Provider requires HTTPS without embedded credentials");
  const model =
    (["advanced", "enterprise"].includes(doc.spec.complexity) &&
      (settings.advanced || env.AI_ADVANCED)) ||
    settings.standard ||
    config.model;
  const pricing = JSON.parse(env.AI_RATES || "{}");
  const deadline = j.deadline
    ? Math.min(j.deadline, Date.now() + 130000)
    : Date.now() + (env.VERCEL ? 47000 : 125000);
  let attempt = j.fix
      ? Number(
          (await q("select count(*) n from model_calls where job=$1", j.id))[0]
            .n,
        )
      : 0,
    fallback = false;
  async function ask(task, instruction, stage, max) {
    const payload = JSON.stringify(task);
    if (payload.length > Number(env.AI_CHAR_LIMIT || 60000))
      throw Error("Context budget exceeded. Select fewer files.");
    let retries = 0;
    for (;;) {
      const n = attempt++;
      await j.log?.(
        stage,
        "Sending " +
          stage +
          " request · " +
          Object.keys(task.files || {}).join(", "),
      );
      const endpoint = fallback ? new URL(env.AI_FALLBACK_URL) : url;
      if (
        endpoint.protocol !== "https:" ||
        endpoint.username ||
        endpoint.password ||
        endpoint.search ||
        endpoint.hash
      )
        throw Error("Unsafe provider URL");
      const groq = config.groq && !fallback;
      const name = fallback
        ? env.AI_FALLBACK_MODEL || model
        : groq &&
            model === config.model &&
            ["architecture", "backend"].includes(stage)
          ? "openai/gpt-oss-20b"
          : model;
      const rates = pricing[name],
        cap = Number(settings.budget || env.AI_MONTHLY_TOKENS || 200000);
      const reserve = Buffer.byteLength(instruction + payload) + max + 128;
      const usd = rates
        ? ((reserve - max) * rates.input) / 1e6 + (max * rates.output) / 1e6
        : null;
      if (
        rates &&
        ![rates.input, rates.output, rates.cached ?? 0].every(
          (x) => Number.isFinite(x) && x >= 0,
        )
      )
        throw Error("Invalid AI rates");
      if (Date.now() > deadline - 1500)
        throw Error("Generation deadline reached");
      await tx(async (run) => {
        await run("select id from users where id=$1 for update", j.uid);
        const [r] = await run(
          "select coalesce(sum(tokens),0) n from ai_budget where uid=$1 and created>=date_trunc('month',now())",
          j.uid,
        );
        if (!Number.isSafeInteger(cap) || Number(r.n) + reserve > cap)
          throw Error("Per-user model budget exceeded");
        if (env.AI_MONTHLY_USD) {
          const [cost] = await run(
            "select coalesce(sum(usd),0) spent,count(*) filter(where usd is null) unknown from model_calls c join jobs j on j.id=c.job where j.uid=$1 and c.created>=date_trunc('month',now())",
            j.uid,
          );
          if (
            usd == null ||
            Number(cost.unknown) ||
            !(Number(cost.spent) + usd <= Number(env.AI_MONTHLY_USD))
          )
            throw Error("Cost limit exceeded or rates unavailable");
        }
        await run(
          "insert into ai_budget(job,uid,attempt,tokens) values($1,$2,$3,$4)",
          j.id,
          j.uid,
          n,
          reserve,
        );
        await run(
          "insert into model_calls(job,attempt,provider,model,task,status,usd) values($1,$2,$3,$4,$5,'Pending',$6)",
          j.id,
          n,
          endpoint.hostname,
          name,
          stage,
          usd,
        );
      });
      let status = "Provider unavailable",
        usage,
        cost,
        retry = true;
      try {
        const native =
          endpoint.origin === "https://generativelanguage.googleapis.com"
            ? geminiRequest(
                name,
                fallback ? env.AI_FALLBACK_KEY : config.key,
                instruction,
                payload,
                max,
              )
            : null;
        const r = await fetch(
          native?.url ?? endpoint.href.replace(/\/$/, "") + "/chat/completions",
          {
            method: "POST",
            redirect: "error",
            signal: AbortSignal.timeout(
              Math.min(deadline - Date.now(), env.VERCEL ? 23000 : 60000),
            ),
            headers: native?.headers ?? {
              Authorization:
                "Bearer " + (fallback ? env.AI_FALLBACK_KEY : config.key),
              "Content-Type": "application/json",
            },
            body:
              native?.body ??
              JSON.stringify({
                model: name,
                ...(groq && name.startsWith("openai/gpt-oss-")
                  ? { reasoning_effort: "low" }
                  : {}),
                max_completion_tokens: groq
                  ? Math.min(max, stage === "backend" ? 2400 : 3600)
                  : max,
                response_format:
                  groq &&
                  name.startsWith("openai/gpt-oss-") &&
                  task.files &&
                  ["backend", "frontend", "repair", "revision"].includes(stage)
                    ? fileSchema(Object.keys(task.files))
                    : { type: "json_object" },
                messages: [
                  { role: "system", content: instruction },
                  { role: "user", content: payload },
                ],
              }),
          },
        );
        if (!r.ok) {
          status = "Provider HTTP " + r.status;
          const detail = await r.json().catch(() => null);
          const { wait: pause, hint } = providerFailure(
            r.status,
            detail,
            r.headers.get("retry-after"),
            retries,
          );
          if (hint) status += " · " + hint;
          if (native && !hint) status += " · " + geminiError(detail);
          if (
            groq &&
            retries < Math.min(2, settings.repairs) &&
            pause > 0 &&
            pause < 70000 &&
            Date.now() + pause + 10000 < deadline
          ) {
            retries++;
            await j.log?.(
              "retry",
              status + " · retry in " + Math.ceil(pause / 1000) + " seconds",
            );
            await new Promise((resolve) => setTimeout(resolve, pause));
            continue;
          }
          retry = r.status === 429 || r.status === 408 || r.status >= 500;
          throw Error(status);
        }
        retry = false;
        status = "Invalid provider response";
        const raw = await r.json();
        const data = native ? geminiResult(raw) : raw;
        const u = data.usage;
        if (
          u &&
          ["prompt_tokens", "completion_tokens", "total_tokens"].every(
            (k) => Number.isSafeInteger(u[k]) && u[k] >= 0,
          )
        ) {
          usage = u;
          const cache = Math.min(
            u.prompt_tokens,
            Math.max(0, Number(u.prompt_tokens_details?.cached_tokens) || 0),
          );
          if (rates)
            cost =
              ((u.prompt_tokens - cache) * rates.input +
                cache * (rates.cached ?? rates.input) +
                u.completion_tokens * rates.output) /
              1e6;
        }
        const content = data.choices[0].message.content;
        if (
          [config.key, env.AI_FALLBACK_KEY, env.DATABASE_URL].some(
            (value) => value && content.includes(value),
          )
        )
          throw Error("Invalid provider response");
        const result = JSON.parse(content);
        if (!result || result.error) {
          status = "Provider could not implement this request";
          throw Error(status);
        }
        status = "OK";
        return result;
      } catch (e) {
        if (e.name === "TimeoutError") status = "Provider timeout";
        if (!retry || fallback || !env.AI_FALLBACK_KEY || !env.AI_FALLBACK_URL)
          throw Error(status);
        fallback = true;
      } finally {
        await tx(async (run) => {
          if (usage)
            await run(
              "update ai_budget set tokens=$1 where job=$2 and attempt=$3",
              usage.total_tokens,
              j.id,
              n,
            );
          await run(
            "update model_calls set status=$1,input_tokens=$2,output_tokens=$3,total_tokens=$4,usd=coalesce($5,usd) where job=$6 and attempt=$7",
            status,
            usage?.prompt_tokens,
            usage?.completion_tokens,
            usage?.total_tokens,
            cost,
            j.id,
            n,
          );
          const calls = await run(
            "select provider,model,task,status,input_tokens,output_tokens,total_tokens,usd from model_calls where job=$1 order by attempt",
            j.id,
          );
          const sum = (k) => calls.reduce((a, c) => a + Number(c[k] || 0), 0);
          const record = JSON.stringify({
            uid: j.uid,
            project: j.project,
            provider: endpoint.hostname,
            calls: calls.length,
            requests: calls,
            prompt_tokens: sum("input_tokens"),
            completion_tokens: sum("output_tokens"),
            total_tokens: sum("total_tokens"),
            estimated_usd: calls.every(
              (c) => c.total_tokens != null && c.usd != null,
            )
              ? sum("usd")
              : null,
          });
          if (!n)
            await run(
              "insert into usage(job,model,tokens) values($1,$2,$3)",
              j.id,
              name,
              record,
            );
          else
            await run(
              "update usage set tokens=$1,model=$2 where job=$3",
              record,
              name,
              j.id,
            );
        });
      }
    }
  }
  const max = Number(env.AI_OUTPUT_LIMIT || 6000);
  if (!Number.isSafeInteger(max) || max < 100 || max > 16000)
    throw Error("Invalid model token limit");
  if (j.extend) {
    const result = await ask(
      { request: j.prompt, modules: doc.spec.architecture.modules },
      'Return JSON {"label":"short plural module name"}. A module is a searchable record list with name, status, notes and amount. If that cannot cover the request, return {"error":"unsupported"}.',
      "revision",
      450,
    );
    return { label: result.label };
  }
  if (j.moduleKind && !j.source && !j.fix) {
    const plan = await ask(
      { type: j.moduleKind, brief: j.prompt.slice(0, 3200) },
      'Design a compact application for this English, Urdu or Roman Urdu request. JSON only {"title":"app name","headline":"purpose in 8 words","accent":"#274180","modules":["domain-specific plural nouns"],"states":["Open","Closed"],"fields":{"Tasks":["Priority"]},"products":["three appropriate sample product names if store"]}. Suggest up to 2 relevant text field labels per module in fields. Use at most 6 entries per list. Exclude auth, navigation, users, settings and roles. No code or secrets.',
      "architecture",
      850,
    );
    return { plan };
  }
  if (j.fix) {
    const { file, error } = j.fix;
    const result = await ask(
      {
        error,
        file,
        source: doc.files[file],
        relatedSource:
          /API .* returned /.test(error) && doc.spec.aiCustom
            ? doc.files[
                file === "routes.js" ? "src/app.js" : "routes.js"
              ]?.slice(0, 4000)
            : undefined,
        brief: j.prompt.slice(0, 700),
        schema: doc.files["migration.sql"],
        api: doc.spec.architecture?.api,
      },
      "Correct this actual failed test. Return JSON {reason:string,source:string} with the root cause and complete content of only the affected file. Compare relatedSource for request method, path, fields and response shape. Keep authentication, authorization and validation intact. Preserve other features. No markdown or credentials. " +
        (file === "src/app.js"
          ? "Browser script only. There is no auth function, auth object or middleware in the browser. Never create login/register pages. For private apps call start({pages,private:pages,render,submit,click}) once with pages an array of strings. base.js handles registration and sign-in, then invokes render(screen,go) with a string. Replace main.innerHTML in render. Use api(path,body) with relative path, no /api/ prefix. It attaches the session automatically. Do not redefine shared helpers text, main, action, input, form, start or api."
          : "Node 24 node:sqlite positional bindings. For Express use auth as middleware, never call auth(). req.user.id is available. Never implement login or registration. Shared runtime implements both."),
      "repair",
      max,
    );
    if (typeof result.source !== "string")
      throw Error("Repair response missing source");
    await j.log?.("diagnosis", String(result.reason || error).slice(0, 250));
    return { files: { [file]: result.source } };
  }
  if (!j.source && doc.spec.kind === "racing") {
    const r = await ask(
      { request: j.prompt },
      "Design a custom circuit for this request. Return JSON with a short title, laps (integer 1-5), obstacles (integer 3-12), paint (hex #RRGGBB), and objectives (short string). The supported engine is a Three.js closed circuit race with collision penalties and checkpoint scoring.",
      "circuit",
      650,
    );
    return {
      challenge: {
        title: String(r.title || "Circuit").slice(0, 60),
        laps: Math.max(1, Math.min(5, parseInt(r.laps) || 3)),
        obstacles: Math.max(3, Math.min(12, parseInt(r.obstacles) || 6)),
        paint: /^#[0-9a-f]{6}$/i.test(r.paint)
          ? parseInt(r.paint.slice(1), 16)
          : 0xfc6238,
        objectives: String(r.objectives || "").slice(0, 250),
      },
    };
  }
  if (doc.legacy) {
    const result = await ask(
      { request: j.prompt, source: j.source },
      'Revise this standalone app preserving unrelated behavior. Return JSON {"html":"complete HTML with title, inline CSS and JS"}. No network calls, external scripts, credentials or real money wagering.',
      "legacy revision",
      max,
    );
    if (typeof result.html !== "string" || !result.html.trim())
      throw Error("No HTML returned");
    return { html: result.html };
  }
  const fresh = !j.source && doc.spec.aiCustom;
  const all = selectFiles(j, doc);
  const shared = {
    client: doc.files["src/base.js"],
    server: doc.files["server.js"],
    schema: doc.files["migration.sql"],
  };
  const context = {
    request: j.prompt,
    spec: j.source
      ? {
          ...doc.spec,
          brief: doc.spec.brief?.slice(0, 900),
          review: doc.spec.review?.slice(0, 6),
        }
      : fresh ? {name:doc.spec.name,kind:doc.spec.kind,target:doc.spec.target,backend:doc.spec.backend,frontend:doc.spec.frontend} : doc.spec,
    memory: doc.changes?.slice(-4),
    prior: j.source ? j.prior : undefined,
    inventory: Object.keys(doc.files),
    revision: j.revision,
    dependencies:
      j.source && doc.files["package.json"]
        ? Object.keys(JSON.parse(doc.files["package.json"]).dependencies || {})
        : undefined,
  };
  if (fresh) {
    const architecture = await ask(
      context,
      'Plan this specific app on the specified stack. Authentication is already implemented at /api/auth and /api/logout with a users table and bearer sessions. Only plan application-specific routes and entities. Never add a separate login or registration endpoint. Return JSON {"features":["..."],"design":"...","api":["method, path, request and response"],"entities":["..."],"tests":["..."]}. Include intended users, access roles, validation, entities, dependencies, module order, conflicts, UI design, security and user workflows. No implementation code.',
      "architecture",
      1400,
    );
    if (
      !Array.isArray(architecture.features) ||
      !architecture.features.length ||
      !architecture.features.every((f) => typeof f === "string") ||
      typeof architecture.design !== "string"
    )
      throw Error("Invalid architecture response");
    Object.assign(doc.spec, {
      architecture,
      features: architecture.features,
      design: architecture.design,
    });
  }
  const explain = j.source && /^explain\b/i.test(j.prompt);
  const groups = fresh
    ? [["migration.sql", "routes.js"], all.filter((p) => p.startsWith("src/"))]
    : [all];
  const changes = {};
  for (const paths of groups) {
    const files = Object.fromEntries(paths.map((p) => [p, doc.files[p]]));
    let task = { ...context, shared, files, implemented: changes };
    if (config.groq) {
      if (fresh && paths.includes("routes.js")) {
        task.spec = {
          name: doc.spec.name,
          entities: doc.spec.architecture?.entities,
          api: doc.spec.architecture?.api,
        };
      }
      if (fresh && !paths.includes("routes.js")) {
        if (doc.spec.kind !== "business") delete files["src/index.html"];
        files["src/style.css"] =
          "/* Return responsive styles for the complete app */";
        task.spec = {
          name: doc.spec.name,
          features: doc.spec.features,
          design: doc.spec.design,
        };
      }
      if (!fresh) {
        task.spec = {
          name: doc.spec.name,
          features: doc.spec.features,
          api: doc.spec.architecture?.api,
        };
      }
      // Avoid resending both fixed runtimes on every free-tier call.
      task.shared = paths.includes("routes.js")
        ? {
            server:
              "Express app with JSON middleware, POST /api/auth and /api/logout already registered. auth is Express middleware. Never call auth(). Example app.get('/api/items',auth,(req,res)=>{res.json(db.prepare('select * from items where uid=?').all(req.user.id))}). valid(condition,message,status=400); str(value,max=120); db is DatabaseSync. Pass positional parameters separately, never an array. Example: const {lastInsertRowid}=db.prepare(sql).run(req.user.id,name); use .get(id) and .all(req.user.id). Every authenticated record needs owner uid, filter all reads and writes by req.user.id. Use /api/ prefix.",
          }
        : {
            client:
              "base.js defines $, main, text(v) for escaping, input(label,name,type,value), action(a,label,value), form(id,body,submit), report(message,error), async api(path,body) prepends /api/ and posts if body provided. Call start({pages:['Home'], initial:'Home',private:[],async render(screen,go){},async click(a,v,go){},async submit(id,data,go){}}). screen is a string, compare screen === 'Home', not screen.page. Use private:['Home'] for auth routes. Render into main.innerHTML. No placeholders or unfinished buttons. Do not redeclare helpers.",
          };
    }
    if (explain) {
      const reply = await ask(
        task,
        'Explain the relevant project code in plain language. Return JSON {"explanation":"..."} only.',
        "explain",
        1200,
      );
      if (typeof reply.explanation !== "string")
        throw Error("Explanation unavailable");
      return { explanation: reply.explanation.slice(0, 4500) };
    }
    const instruction =
      fresh && paths.includes("routes.js")
        ? 'Fit the response under 2100 tokens. Implement ONLY the server stage of the planned application. Other stages implement the UI separately. Return a JSON object {"files":{"migration.sql":"complete SQLite SQL","routes.js":"complete JavaScript"}}. Return only new domain CREATE TABLE IF NOT EXISTS statements. The runtime automatically prepends the supplied users and sessions tables. Never create login/register/logout handlers or user tables. auth is a middleware function, use app.get(path,auth,handler). Expose GET and POST routes; use POST for updates/deletes. Implement the planned API with Express 5 and node:sqlite DatabaseSync. Use no markdown fences or comments before the export. Begin routes.js with export function routes({app,db,auth,owner,str,valid}) { and close the function. Parameterize all SQL, validate inputs, enforce ownership for private data. No placeholders, secrets or extra dependencies.'
        : fresh
          ? 'Implement ONLY the frontend stage. Fit the full response under 2900 tokens. Keep existing HTML and prefer base styles. Return JSON {"files":{"src/app.js":"complete JS","src/style.css":"complete CSS"}}. You may also replace supplied HTML files only if retaining their exact script tags, title, main, nav, output and meta tags. Use classic browser JS and the shared base.js contract. Reuse existing login registration by setting private equal to pages for private apps. Never create separate signup screens. Use start exactly once. Do not define any of the shared names. Match endpoints in implemented routes.js. Implement accessible responsive UI and real interactions, escape user input, keep it concise. No imports, secrets, placeholders, mock APIs or external assets.'
          : 'Return JSON {"files":{"path":"complete file content"}}. Only change paths in files, never implemented or shared. Preserve unrelated features and existing APIs. Use the shared Node 24 Express 5 SQLite runtime and existing auth, retain all base SQL. Export function routes({app,db,auth,owner,str,valid}) from routes.js. Use idempotent SQL. Browser code must use existing base.js helpers as classic scripts with start, preserve HTML structure, config, main, nav, output and external script tags. Implement real behavior, responsive accessible UI and input validation. No secrets, remote scripts, placeholders, simulated APIs, new dependencies or wagering. For new projects implement every supplied file. For unsupported requests return {"error":"unsupported"}.';
    for (let i = 0; i <= settings.repairs; i++) {
      const output = await ask(
        task,
        i
          ? 'Repair only the one file in files, preserving all functionality. Return JSON {"files":{"' +
              Object.keys(task.files)[0] +
              '":"complete corrected source"}}. Do not include any additional files.'
          : instruction,
        i
          ? "repair"
          : fresh
            ? paths.includes("routes.js")
              ? "backend"
              : "frontend"
            : "revision",
        max,
      );
      const patch = output.files;
      if (
        !patch ||
        !Object.keys(patch).length ||
        Object.keys(patch).some(
          (p) => !Object.hasOwn(task.files, p) || typeof patch[p] !== "string",
        )
      )
        throw Error("Change outside selected files");
      if (fresh && patch["migration.sql"]) {
        patch["migration.sql"] = withBaseTables(
          doc.files["migration.sql"],
          patch["migration.sql"],
        );
      }
      Object.assign(changes, patch);
      try {
        const combined = { ...doc.files, ...changes };
        if (
          fresh &&
          !combined["migration.sql"].includes(
            "CREATE TABLE IF NOT EXISTS users",
          )
        )
          throw Error("migration.sql: preserve base tables");
        if (
          fresh &&
          !/^[ \t]*export\s+function\s+routes\s*\(/m.test(combined["routes.js"])
        )
          throw Error("routes.js: missing routes implementation");
        validate({ ...doc, files: combined });
        if (i)
          await j.log?.(
            "retest",
            "Revalidated " + Object.keys(patch).join(", "),
          );
        break;
      } catch (e) {
        const failed = Object.keys(patch).find((p) =>
          e.message.startsWith(p + ":"),
        );
        await j.log?.("validation failed", e.message);
        if (i >= settings.repairs || !failed) throw e;
        task = {
          request: "Repair only this validation failure",
          error: e.message,
          files: { [failed]: patch[failed] },
        };
      }
    }
  }
  return {
    files: Object.fromEntries(
      Object.entries(changes).filter(([p, v]) => doc.files[p] !== v),
    ),
  };
}

// Strict structured outputs avoid malformed JSON on long code completions.
export function fileSchema(paths) {
  const files = {
    type: "object",
    additionalProperties: false,
    required: paths,
    properties: Object.fromEntries(
      paths.map((path) => [path, { type: "string" }]),
    ),
  };
  return {
    type: "json_schema",
    json_schema: {
      name: "source_files",
      strict: true,
      schema: {
        type: "object",
        additionalProperties: false,
        required: ["files"],
        properties: { files },
      },
    },
  };
}

export function withBaseTables(base, domain) {
  if (domain.includes(base.trim())) return domain;
  // Domain SQL is executed only inside the isolated VM or a separate export.
  return base.trim() + "\n" + domain.trim();
}
