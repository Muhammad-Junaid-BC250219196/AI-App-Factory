import { readFileSync } from "node:fs";
export const panel = readFileSync("core/apps/records-panel.js", "utf8");
export const copyPanel =
  '\ncopyFileSync("src/records.js", "dist/records.js");\n';
const slot =
  /<section data-record-panels='[^']*'><\/section><script src="records.js"><\/script>/;
const safe = /^[a-z][a-z0-9_]{0,30}$/;
function endpoint(key, fields) {
  const table = "records_" + key;
  const columns = ["name", ...fields].map((f) => "[" + f + "]");
  return `export function register({app, db, auth, str}) {
  const columns = new Set(db.prepare("PRAGMA table_info(${table})").all().map(c => c.name));
${fields.map((f) => `  if (!columns.has("${f}")) db.exec("ALTER TABLE ${table} ADD COLUMN [${f}] TEXT NOT NULL DEFAULT ''");`).join("\n")}
  app.get("/api/records/${key}", auth, (req,res) =>
    res.json(db.prepare("SELECT id,${columns.join(",")} FROM ${table} WHERE uid=? ORDER BY id DESC LIMIT 500").all(req.user.id)));
  app.post("/api/records/${key}", auth, (req,res) => {
    const values = ${JSON.stringify(fields)}.map(f => req.body[f] ? str(req.body[f]) : "");
    const result = db.prepare("INSERT INTO ${table}(uid,${columns.join(",")}) VALUES(?,${columns.map(() => "?").join(",")})").run(req.user.id,str(req.body.name),...values);
    res.json({id: Number(result.lastInsertRowid)});
  });
}
`;
}
export function recordEdit(doc, request) {
  const { files: f, spec: s } = doc;
  const module = request
    .trim()
    .match(
      /^(add|remove|delete) (?:an? )?([a-z][a-z0-9 ]{0,30}?) (?:records? |crud )?module[.!]?$/i,
    );
  const field = request
    .trim()
    .match(
      /^add (?:an? )?([a-z][a-z0-9 ]{0,30}) (?:field|column) to ([a-z][a-z0-9 ]{0,30})[.!]?$/i,
    );
  if (
    (!module && !field) ||
    !f["routes.js"] ||
    ["crm", "saas"].includes(s.adapter)
  )
    return;
  const slug = (v) => v.trim().toLowerCase().replace(/ +/g, "_");
  const key = slug(module?.[2] || field[2]);
  const modules = s.recordPanels || {};
  if (Object.keys(modules).length && !slot.test(f["src/index.html"]))
    throw Error("Custom module markup. Review the HTML before editing.");
  const remove = module && module[1].toLowerCase() !== "add";
  if (
    key === "constructor" ||
    !safe.test(key) ||
    /auth|admin|password|payment|login|billing|report|permission|marketing|automation/.test(
      key,
    )
  )
    return;
  const exists = Object.hasOwn(modules, key);
  if (!exists && (field || remove)) return;
  if (exists && module && !remove) throw Error("Record module already exists");
  const path = "feature-" + key + ".js",
    table = "records_" + key;
  const link = "import { register as " + table + ' } from "./' + path + '";\n';
  const hook = "\n  " + table + "(arguments[0]);";
  const routes = f["routes.js"];
  if (
    exists &&
    (f[path] !== endpoint(key, modules[key]) ||
      !routes.includes(link) ||
      !routes.includes(hook))
  )
    throw Error(
      "Custom module code detected. Review before changing its contract.",
    );
  if (!exists && (f[path] || Object.keys(modules).length >= 10))
    throw Error("Module conflict or limit reached");
  if (f["src/records.js"] && f["src/records.js"] !== panel)
    throw Error("Custom panel detected");
  if (remove) delete modules[key];
  else {
    if (!exists) modules[key] = [];
    if (field) {
      const name = slug(field[1]);
      if (
        !safe.test(name) ||
        [
          "id",
          "name",
          "uid",
          "constructor",
          "prototype",
          ...modules[key],
        ].includes(name) ||
        modules[key].length >= 12
      )
        throw Error("Field already exists, invalid or limit reached");
      modules[key].push(name);
    }
  }
  if (remove) {
    delete f[path];
    f["routes.js"] = routes.replace(link, "").replace(hook, "");
  } else {
    f[path] = endpoint(key, modules[key]);
    if (!exists) {
      const entry = /export\s+function\s+routes\s*\([^)]*\)\s*\{/;
      if (!entry.test(routes)) throw Error("Unsupported route entry");
      f["routes.js"] = link + routes.replace(entry, (match) => match + hook);
      if (
        !f["migration.sql"].includes(
          "CREATE TABLE IF NOT EXISTS " + table + "(",
        )
      )
        f["migration.sql"] +=
          `\nCREATE TABLE IF NOT EXISTS ${table}(id INTEGER PRIMARY KEY,uid INTEGER NOT NULL REFERENCES users(id),name TEXT NOT NULL);\nCREATE INDEX IF NOT EXISTS ${table}_owner ON ${table}(uid,id);\n`;
    }
  }
  const html = f["src/index.html"].replace(slot, "");
  if (!html.includes("</body>")) throw Error("Missing HTML entry");
  f["build.mjs"] = f["build.mjs"].replace(copyPanel, "");
  if (Object.keys(modules).length) {
    f["src/records.js"] = panel;
    f["build.mjs"] += copyPanel;
    f["src/index.html"] = html.replace(
      "</body>",
      () =>
        `<section data-record-panels='${JSON.stringify(modules)}'></section><script src="records.js"></script></body>`,
    );
  } else {
    delete f["src/records.js"];
    f["src/index.html"] = html;
  }
  s.recordPanels = modules;
  return remove
    ? "Removed record panel and endpoints. Stored data retained"
    : "Updated private " + key + " records · GET and POST /api/records/" + key;
}
