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
  const available = chargeable.filter((p) => Object.hasOwn(doc.files, p));
  if (!j.source) return available;
  const selected = new Set(available.filter((x) => j.prompt.includes(x)));
  if (!selected.size) {
    if (/style|color|spacing|font|theme|layout|design/i.test(j.prompt))
      selected.add("src/style.css");
    if (/api|backend|payment|login|database|model|auth/i.test(j.prompt)) {
      selected.add("routes.js");
      selected.add("src/app.js");
    }
    if (/database|schema|columns?|table/i.test(j.prompt))
      selected.add("migration.sql");
    if (!selected.size) selected.add("src/app.js");
  }
  return available.filter((x) => selected.has(x));
}
export async function modelPatch(j, doc, validate) {
  const { q, tx } = await import("../db.js");
  const [settings] = await q("select * from ai_settings where id=1");
  if (!settings.enabled) throw Error("AI disabled by operator");
  const url = new URL(env.AI_URL || "https://api.openai.com/v1");
  if (url.protocol !== "https:" || url.username || url.password)
    throw Error("Provider requires HTTPS without embedded credentials");
  const model =
    (["advanced", "enterprise"].includes(doc.spec.complexity) &&
      (settings.advanced || env.AI_ADVANCED)) ||
    settings.standard ||
    env.AI_MODEL ||
    "gpt-4.1-mini";
  const rates = JSON.parse(env.AI_RATES || "{}")[model];
  const selected = selectFiles(j, doc);
  let files = Object.fromEntries(selected.map((p) => [p, doc.files[p]]));
  const instruction =
    'Implement the requested changes in a real project. Return JSON {"files":{"path":"full replacement source"}} for changed files only. Preserve APIs, all unrelated features, navigation and accessibility. Browser scripts are classic scripts. Do not add imports to browser scripts, remote code, credentials, simulated provider responses, or new dependencies. Use server environment variables for secrets. No real-money wagering. For new custom apps implement src/app.js, routes.js (export function routes({app,db,auth,owner,str,valid})), and migration.sql with real tables. Use Express 5 and node:sqlite DatabaseSync. Use the shared start and api client helpers. If unsupported return {"error":"reason"}.';
  const support = doc.files["src/base.js"].slice(0, 5500);
  let task = {
    request: j.prompt,
    spec: doc.spec,
    inventory: Object.keys(doc.files),
    memory: doc.changes,
    sharedClient: support,
    files,
  };
  const limit = Number(env.AI_CHAR_LIMIT || 60000);
  const max = Number(env.AI_OUTPUT_LIMIT || 6000);
  if (!Number.isSafeInteger(max) || max < 100 || max > 16000)
    throw Error("Invalid model token limit");
  let log = {
    provider: url.hostname,
    uid: j.uid,
    project: j.project,
    task: j.source ? "revision" : "generation",
    calls: 0,
    prompt_tokens: 0,
    completion_tokens: 0,
    total_tokens: 0,
    cached: 0,
  };
  for (let attempt = 0; attempt < 2; attempt++) {
    const payload = JSON.stringify(task);
    if (payload.length > limit)
      throw Error("Context budget exceeded. Select fewer files.");
    const cap = Number(settings.budget || env.AI_MONTHLY_TOKENS || 200000);
    const reserve = Buffer.byteLength(instruction + payload) + max + 128;
    await tx(async (run) => {
      await run("select id from users where id=$1 for update", j.uid);
      const [r] = await run(
        "select coalesce(sum(tokens),0)::int n from ai_budget where uid=$1 and created>=date_trunc('month',now())",
        j.uid,
      );
      if (!Number.isSafeInteger(cap) || Number(r.n) + reserve > cap)
        throw Error("Per-user model budget exceeded");
      await run(
        "insert into ai_budget(job,uid,attempt,tokens) values($1,$2,$3,$4)",
        j.id,
        j.uid,
        attempt,
        reserve,
      );
    });
    log.calls++;
    let result;
    try {
      const response = await fetch(
        url.href.replace(/\/$/, "") + "/chat/completions",
        {
          method: "POST",
          redirect: "error",
          headers: {
            Authorization: "Bearer " + env.AI_KEY,
            "Content-Type": "application/json",
          },
          signal: AbortSignal.timeout(env.VERCEL ? 21000 : 60000),
          body: JSON.stringify({
            model,
            max_completion_tokens: max,
            response_format: { type: "json_object" },
            messages: [
              { role: "system", content: instruction },
              { role: "user", content: payload },
            ],
          }),
        },
      );
      if (!response.ok) throw Error("Provider HTTP " + response.status);
      result = await response.json();
      let u = result.usage;
      if (u && Number.isSafeInteger(u.total_tokens)) {
        await q(
          "update ai_budget set tokens=$1 where job=$2 and attempt=$3",
          u.total_tokens,
          j.id,
          attempt,
        );
        for (const k of ["prompt_tokens", "completion_tokens", "total_tokens"])
          log[k] += u[k] || 0;
        log.cached += u.prompt_tokens_details?.cached_tokens || 0;
        if (rates)
          log.estimated_usd =
            ((log.prompt_tokens - log.cached) * rates.input +
              log.cached * (rates.cached ?? rates.input) +
              log.completion_tokens * rates.output) /
            1e6;
      } else log.incomplete = true;
    } catch (e) {
      log.failed = true;
      throw e;
    } finally {
      if (attempt === 0)
        await q(
          "insert into usage(job,model,tokens) values($1,$2,$3)",
          j.id,
          model,
          JSON.stringify(log),
        );
      else
        await q(
          "update usage set tokens=$1 where job=$2",
          JSON.stringify(log),
          j.id,
        );
    }
    const output = JSON.parse(result.choices[0].message.content);
    if (output.error) throw Error(String(output.error).slice(0, 160));
    const patch = output.files;
    if (
      !patch ||
      !Object.keys(patch).length ||
      Object.keys(patch).some(
        (path) =>
          !Object.hasOwn(task.files, path) || typeof patch[path] !== "string",
      )
    )
      throw Error("Change outside selected files");
    Object.assign(files, patch);
    try {
      validate({ ...doc, files: { ...doc.files, ...files } });
      return Object.fromEntries(
        Object.entries(files).filter(([p, v]) => doc.files[p] !== v),
      );
    } catch (e) {
      const failed = Object.keys(patch).find((p) =>
        e.message.startsWith(p + ":"),
      );
      if (!failed || attempt) throw e;
      task = {
        request: "Repair the reported syntax error without unrelated edits",
        error: e.message,
        files: { [failed]: patch[failed] },
      };
    }
  }
}
