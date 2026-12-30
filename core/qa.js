import { validate } from "./pipeline.js";
import { modelPatch } from "./provider.js";
export function contract(doc) {
  const f = doc.files;
  if (!doc.spec.aiCustom) return;
  const js = f["src/app.js"],
    routes = f["routes.js"];
  if (
    /app\.post\(\s*["'`]\/api\/(register|login|signup|auth|logout)["'`]/.test(
      routes,
    )
  )
    throw Error(
      "routes.js: remove duplicate auth endpoints. Use shared auth middleware and users(id,email) for domain routes",
    );
  if (/\bauth\(\s*\)/.test(routes))
    throw Error("routes.js: use auth as middleware, never call auth()");
  if (/\b(?:run|get|all)\s*\(\s*\[/.test(routes))
    throw Error(
      "routes.js: DatabaseSync expects positional parameters, not an array",
    );
  if (/\b(?:stmt|statement)\.lastInsertRowid/.test(routes))
    throw Error("routes.js: read lastInsertRowid from the result of run()");
  if (/\{\s*page\s*\}\s*=\s*screen\b|\bscreen\.page\b/.test(js))
    throw Error("src/app.js: screen is a string; compare screen directly");
  if (
    /\bprivate\s*:\s*\[\s*\]/.test(js) &&
    /\bapp\.get\([^,]+,\s*auth\b/.test(routes) &&
    !routes.match(/app\.get\([^,]+,\s*\(/)
  )
    throw Error(
      "src/app.js: mark authenticated screens private for the base login flow",
    );
}
export function fileFor(error) {
  const module = error.match(/\bfeature-[a-z][a-z0-9_]{0,30}\.js\b/);
  if (module) return module[0];
  if (/no such (column|table)|sqlite_error|sql syntax/i.test(error))
    return "migration.sql";
  return [
    "routes.js",
    "src/app.js",
    "src/style.css",
    "migration.sql",
    "src/index.html",
  ].find((p) => error.includes(p));
}
export function repairTarget(error, previous) {
  const file = fileFor(error);
  if (
    file === "src/app.js" &&
    /API (?:GET |POST )?\/api\/[^ ]+ returned 5\d\d/.test(error)
  )
    return "routes.js";
  if (
    file === "src/app.js" &&
    error === previous &&
    /API (?:GET |POST )?\/api\/[^ ]+ returned 4(?:00|04|22)/.test(error)
  )
    return "routes.js";
  return file;
}
export async function verifyJob(j, source, settings, log, runner) {
  const doc = JSON.parse(source);
  const attempted = new Set();
  let repairs = 0,
    previous;
  for (;;) {
    let failure;
    try {
      validate(doc);
      contract(doc);
    } catch (e) {
      failure = { stage: "validation", error: e.message };
    }
    if (!failure) {
      await log("integration", "Source, imports and runtime contracts checked");
      failure = await runner(doc, log, settings.sandbox_seconds);
      if (failure.url)
        return { source: JSON.stringify(doc), preview: failure, repairs };
    }
    const { stage, error } = failure;
    await log(stage + " failed", error);
    const file = repairTarget(error, previous);
    previous = error;
    if (
      !j.use_ai ||
      !file ||
      !Object.hasOwn(doc.files, file) ||
      repairs >= settings.repairs ||
      Date.now() > j.deadline - 40000
    )
      throw Error(error);
    const signature = JSON.stringify([file, error.replace(/\s+/g, " ").trim()]);
    if (attempted.has(signature))
      throw Error(
        "Repeated failure in " +
          file +
          ". Review the last diagnostic before retrying. " +
          error.slice(0, 140),
      );
    attempted.add(signature);
    repairs++;
    await log("repair", "Attempt " + repairs + " · " + file + " · " + error);
    const before = doc.files[file];
    const { files } = await modelPatch(
      { ...j, source: JSON.stringify(doc), fix: { file, error } },
      doc,
      validate,
    );
    if (!files[file] || files[file] === before)
      throw Error("Repair returned no change to " + file);
    doc.files[file] = files[file];
    doc.changes = [
      ...(doc.changes || []),
      { request: "Repair " + error.slice(0, 200), changed: [file] },
    ].slice(-8);
    await log("retest", "Replaced " + file + " only · rechecking from source");
  }
}
