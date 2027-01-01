import { panel, copyPanel, recordEdit } from "./record-edit.js";
import { changedFiles } from "./revisions.js";
import { editPlan } from "./edit-plan.js";
import { adapter, compileModules, extendRecords } from "./modules.js";
import { configured } from "./credentials.js";
import { readFileSync } from "node:fs";
import { parse } from "acorn";
import { plan, domains } from "./plan.js";
import { modern, decode } from "./format.js";
import { modelPatch } from "./provider.js";
const read = (path) =>
  readFileSync("core/" + path, "utf8").replaceAll("\r\n", "\n");
const kinds = Object.keys(domains);
export const trusted = [
  read("apps/base.js"),
  read("apps/base-v4.js"),
  read("apps/racing-v2.js"),
  read("apps/commerce-v3.js"),
  read("apps/commerce-v4.js"),
  ...kinds.filter((k) => k !== "custom").map((k) => read("apps/" + k + ".js")),
];
trusted.push(panel);
const escape = (s) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
export function markup(spec) {
  const name = escape(spec.name);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${name}</title><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta name="api" content=""><meta name="config" content="${escape(JSON.stringify({ industry: spec.industry, currency: spec.currency, challenge: spec.challenge }))}"><meta name="description" content="${name} · ${escape(spec.features.join(", "))}"><link rel="stylesheet" href="style.css"></head><body><aside></aside><header><strong>${name}</strong><nav aria-label="Main"></nav><button data-action="theme" aria-label="Toggle color scheme">◐</button></header><output aria-live="polite"></output><main></main>${spec.kind === "racing" ? '<script src="three.js"></script>' : ""}<script src="base.js"></script><script src="app.js"></script></body></html>`;
}
function packages(s) {
  return JSON.stringify(
    {
      name: "factory-" + s.kind,
      version: "1.0.0",
      private: true,
      type: "module",
      scripts: {
        build: "node build.mjs",
        start: s.kind === "racing" ? "node serve.mjs" : "node runtime.mjs",
      },
      dependencies: {
        esbuild: "0.28.2",
        ...(s.kind === "racing"
          ? { three: "0.188.0" }
          : { express: "5.3.0", "express-rate-limit": "8.7.6" }),
        ...(s.kind === "mobile" &&
          Object.fromEntries(
            ["core", "android", "ios", "cli"].map((k) => [
              "@capacitor/" + k,
              "7.4.3",
            ]),
          )),
      },
    },
    null,
    2,
  );
}
function frontend(s, f) {
  f["src/index.html"] = markup(s);
  if (s.kind === "business")
    for (let page of ["services", "contact"])
      f["src/" + page + ".html"] = markup(s).replace(
        "</title>",
        " · " + page + "</title>",
      );
  f["src/style.css"] =
    read("apps/base.css") +
    "\n" +
    (s.aiCustom || s.kind === "custom" ? "" : read("apps/" + s.kind + ".css")) +
    (s.accent ? "\n:root{--accent:" + s.accent + "}" : "");
  f["src/base.js"] = trusted[0];
  f["src/app.js"] =
    s.aiCustom || s.kind === "custom"
      ? "// model must implement"
      : read("apps/" + s.kind + ".js");
}
function release(s, f) {
  f["package.json"] = packages(s);
  f["build.mjs"] = read("build.mjs");
  f["README.md"] =
    "# " +
    s.name +
    "\n\nReview all sources. Use Node 24 on an isolated host. Run npm install, npm run build and npm start. Open http://127.0.0.1:4000. Deploy on a separate HTTPS origin. Never expose environment values in client files. Use a persistent volume for DB_PATH. HOST defaults to loopback.\n\n" +
    {
      custom:
        "Model-generated code requires independent review and sandbox tests before running.",
      business:
        "Use a long random OWNER_KEY as a bearer token for GET /api/inbox. Replace studio copy before publishing.",
      crm: "Accounts are independent. Each deal stores a company and primary contact. Registration is open. Configure external email verification before production.",
      commerce:
        "Configure a long random OWNER_KEY on the server. Open Manage to create stock and update orders. Orders use payment on delivery.",
      assistant:
        "Configure MODEL_KEY on the server. Optional MODEL_NAME and MODEL_URL select an HTTPS chat-completions service. Set spending limits at the provider before opening registration.",
      mobile:
        "Set the API meta tag in src/index.html to your backend HTTPS origin for native builds. Set APP_ORIGIN on the server to the exact Capacitor webview origin. Rebuild, then run npx cap add android or npx cap add ios and npx cap sync. Use Android Studio or Xcode to sign and test.",
      inventory: "Register an account and enter a SKU under Update stock. Use the same SKU to update quantities.",
      arena:
        "Use one running server. Players register separately and enter the same private room code. Rooms expire on disconnect.",
      racing:
        "Serve dist as static files. WebGL 2 required. Use WASD, Space to drift, C to switch camera or touch buttons. A circuit game with arcade vehicle dynamics, not an open world simulator.",
    }[s.kind];
  if (s.kind === "mobile")
    f["capacitor.config.json"] = JSON.stringify(
      {
        appId: "app.factory.p" + crypto.randomUUID().replaceAll("-", ""),
        appName: s.name,
        webDir: "dist",
      },
      null,
      2,
    );
  if (s.kind === "racing") f["serve.mjs"] = read("serve.mjs");
}
const domainPaths = [
  "src/index.html",
  "src/services.html",
  "src/contact.html",
  "src/base.js",
  "src/app.js",
  "src/style.css",
  "server.js",
  "routes.js",
  "migration.sql",
  "capacitor.config.json",
  "serve.mjs",
  "package.json",
  "README.md",
  "build.mjs",
];
export function validate(doc) {
  if (
    doc.factoryVersion !== 2 ||
    !doc.spec ||
    !kinds.includes(doc.spec.kind) ||
    !Array.isArray(doc.spec.pending) ||
    !Array.isArray(doc.spec.features) ||
    !Array.isArray(doc.spec.unsupported)
  )
    throw Error("Invalid project specification");
  if (
    !Array.isArray(doc.stages) ||
    !doc.stages.every(
      (t) =>
        typeof t?.name === "string" &&
        Array.isArray(t.dependencies) &&
        t.dependencies.every((x) => typeof x === "string"),
    )
  )
    throw Error("Invalid stage metadata");
  for (const key of [
    "name",
    "category",
    "brief",
    "frontend",
    "backend",
    "authentication",
    "design",
    "deployment",
    "complexity",
    "database",
  ])
    if (typeof doc.spec[key] !== "string")
      throw Error("Invalid specification field: " + key);
  if (
    doc.spec.review &&
    (!Array.isArray(doc.spec.review) ||
      !doc.spec.review.every(
        (t) => typeof t?.request === "string" && typeof t.scope === "string",
      ))
  )
    throw Error("Invalid review");
  if (
    /(?:gsk_[A-Za-z0-9_-]{24,}|AIza[\w-]{30,}|sk-[\w-]{25,}|postgres(?:ql)?:\/\/[^\s@]+:[^\s@]+@|-----BEGIN [^\n]*PRIVATE KEY-----)/i.test(
      JSON.stringify(doc),
    )
  )
    throw Error(
      "Possible secret in source or project brief. Remove it and use server environment variables.",
    );
  const f = doc.files;
  if (
    !f ||
    Array.isArray(f) ||
    typeof f !== "object" ||
    JSON.stringify(doc).length > 149000
  )
    throw Error("Invalid project or project exceeds 149 KB");
  if (
    f["migration.sql"] &&
    /\b(?:DROP\s+(?:TABLE|INDEX|VIEW|TRIGGER)|TRUNCATE|ATTACH|DETACH|VACUUM\s+INTO|DELETE\s+FROM|ALTER\s+TABLE[^;]*?DROP\s+COLUMN)\b/i.test(
      f["migration.sql"],
    )
  )
    throw Error(
      "migration.sql: destructive or external database operations require manual review outside Factory",
    );
  const panels = doc.spec.recordPanels || {};
  if (
    !panels ||
    typeof panels !== "object" ||
    Array.isArray(panels) ||
    Object.entries(panels).some(
      ([k, fields]) =>
        !/^[a-z][a-z0-9_]{0,30}$/.test(k) ||
        !Array.isArray(fields) ||
        fields.some(
          (v) => typeof v !== "string" || !/^[a-z][a-z0-9_]{0,30}$/.test(v),
        ) ||
        !f["feature-" + k + ".js"] ||
        !f["routes.js"]?.includes("./feature-" + k + ".js"),
    )
  )
    throw Error("Invalid record panel contract");
  const k = doc.spec.kind;
  for (const p of [
    "src/index.html",
    "src/app.js",
    "src/base.js",
    "src/style.css",
    "package.json",
    "build.mjs",
    ...(k === "racing"
      ? ["serve.mjs"]
      : ["server.js", "routes.js", "migration.sql"]),
    ...(k === "business" ? ["src/contact.html", "src/services.html"] : []),
    ...(k === "mobile" ? ["capacitor.config.json"] : []),
  ])
    if (!f[p]) throw Error("Missing " + p);
  for (const [p, source] of Object.entries(f)) {
    if (
      (!domainPaths.includes(p) &&
        p !== "src/records.js" &&
        !/^feature-[a-z][a-z0-9_]{0,30}\.js$/.test(p)) ||
      typeof source !== "string" ||
      !source.trim()
    )
      throw Error("Unexpected or empty project file: " + p.slice(0, 100));
    if (/(?:sk-[a-zA-Z0-9_-]{25,}|-----BEGIN .*PRIVATE KEY-----)/.test(source))
      throw Error("Possible embedded key in " + p);
    if (p.endsWith(".json")) JSON.parse(source);
    if (
      p.endsWith(".html") &&
      (!source.includes("<main") ||
        !source.includes("<title>") ||
        /<(?:iframe|object|base\b|embed)|<script(?! src="(?:base|app|three|records)\.js"><\/script>)/i.test(
          source,
        ))
    )
      throw Error("Use the supported document structure in " + p);
    if (p.endsWith(".js") || p.endsWith(".mjs")) {
      try {
        const ast = parse(source, {
          ecmaVersion: "latest",
          sourceType: p.startsWith("src/") ? "script" : "module",
        });
        for (const node of ast.body)
          if (node.type === "ImportDeclaration") {
            const n = node.source.value;
            if (
              n.startsWith("./")
                ? !Object.hasOwn(f, n.slice(2))
                : !n.startsWith("node:") &&
                  !Object.hasOwn(JSON.parse(f["package.json"]).dependencies, n)
            )
              throw Error("Missing import " + n);
          }
      } catch (e) {
        throw Error(p + ": " + e.message);
      }
    }
  }
  if (k !== "racing" && !/export\s+function\s+routes\s*\(/.test(f["routes.js"]))
    throw Error("routes.js: expected a named routes export");
  if (
    f["package.json"] !== packages(doc.spec) ||
    f["build.mjs"] !==
      read("build.mjs") + (f["src/records.js"] ? copyPanel : "")
  )
    throw Error("Build policy prevents changes to commands or dependencies");
  return (
    "Source validated · " +
    Object.keys(f).length +
    " files. Passed structure, import, JSON and script syntax checks. Build, runtime, device, security and functional tests require independent evidence."
  );
}
export function taskGraph(s, f) {
  const tasks = [],
    done = new Set();
  function stage(name, dependencies, fn) {
    if (!dependencies.every((x) => done.has(x)))
      throw Error("Missing prerequisite for " + name);
    fn();
    tasks.push({ name, dependencies });
    done.add(name);
  }
  stage("Requirements", [], () => {
    if (!s.brief.trim()) throw Error("Missing brief");
  });
  stage("Architecture", ["Requirements"], () => {
    if (s.unsupported.length)
      throw Error(
        "Unsupported: " +
          s.unsupported.join(", ") +
          ". Available alternative: " +
          s.frontend +
          " with " +
          s.backend +
          ". Revise the brief to proceed.",
      );
  });
  stage("Design", ["Architecture"], () => {
    if (!s.design) throw Error("Missing design");
  });
  stage("Frontend", ["Design"], () => frontend(s, f));
  if (s.kind !== "racing") {
    stage(
      "Database",
      ["Architecture"],
      () =>
        (f["migration.sql"] =
          read("server/base.sql") +
          (s.aiCustom || s.kind === "custom"
            ? ""
            : read("server/" + s.kind + ".sql"))),
    );
    stage(
      "Backend",
      ["Database"],
      () => (f["server.js"] = read("server/base.js")),
    );
    stage(
      "API",
      ["Backend", "Frontend"],
      () =>
        (f["routes.js"] =
          s.aiCustom || s.kind === "custom"
            ? "// export function routes({app,db,auth,owner,str,valid})"
            : read("server/" + s.kind + ".js")),
    );
  }
  stage("Package", [s.kind === "racing" ? "Frontend" : "API"], () =>
    release(s, f),
  );
  return tasks;
}
export async function pipeline(j) {
  if (j.input || (/^undo\b/i.test(j.prompt) && j.source)) return;
  let doc = decode(j.source);
  if (!doc && j.source) return;
  let revision;
  const s = doc?.spec || plan(j.prompt, j.target);
  if (!doc && s.kind==="mobile" && /equivalent (?:production-ready )?backend is acceptable/i.test(j.prompt)) {
    const optional = new Set(["next.js","supabase","postgresql","postgres","realistic"]);
    s.unsupported=s.unsupported.filter(k=>!optional.has(k));
    s.pending.push("Equivalent stack selected: Node, SQLite, Capacitor. Verify substitutions against brief.");
  }
  if (!doc && s.unsupported.length)
    throw Error(
      "Unsupported: " +
        s.unsupported.join(", ") +
        ". Use the Node/SQLite web stack, Capacitor or Three.js circuit adapter instead.",
    );
  if (!doc && s.kind === "custom" && !(j.use_ai && j.email && configured()))
    return;
  const ai = j.use_ai && j.email && configured();
  if (!doc && !ai && s.kind==="mobile" && !/\b(journal|diary|notebook|notes?)\b/i.test(j.prompt))
    throw Error("Custom mobile projects need Custom AI. Sign in and enable AI, or choose a supported collection app.");
  if (!doc && ai && !["racing", "arena"].includes(s.kind)) {
    if(s.kind==="mobile"){
      s.pending=s.pending.filter(x=>!x.startsWith("Mobile domain defaults"));
      s.pending.push("Verify the generated workflows against the brief. Android and iOS require separate signed builds.");
    }
    s.aiCustom = true;
    if (!["mobile","business"].includes(s.kind)) s.kind = "custom";
    s.features = [];
    s.design = "Custom design pending architecture";
    s.name = s.name === domains[s.category]?.name ? "Custom workspace" : s.name;
    s.authentication = "Scrypt + expiring sessions";
  }
  let summary,
    changed = [];
  if (!doc) {
    let files = {};
    doc = { factoryVersion: 2, spec: s, files, stages: taskGraph(s, files) };
    summary =
      s.category +
      " · " +
      s.complexity +
      " · " +
      s.frontend +
      " · " +
      s.backend;
  } else {
    validate(doc);
    const p = j.prompt;
    revision = editPlan(j, doc);
    await j.log?.(
      "plan",
      revision.current +
        " · " +
        [...revision.affected, ...revision.create].join(", ") +
        " · " +
        revision.tasks.join(" → "),
    );
    const result = recordEdit(doc, p);
    const color = p.match(
      /#[0-9a-f]{6}|\b(?:teal|orange|blue|green|pink|purple|red|black)\b/i,
    )?.[0];
    const field = p
      .trim()
      .match(
        /^add (?:a |an )?([\p{L}\p{N} -]{1,40}) field to ([\p{L} -]{1,40})[.!]?$/iu,
      );
    const module = p
      .trim()
      .match(
        /^add (?:a |an )?([\p{L}\p{N} -]{1,40}?) (?:records? |crud )?module[.!]?$/iu,
      );
    if (result) {
      summary = result;
      changed = changedFiles(j.source, JSON.stringify(doc)).map(
        (file) => file.path,
      );
    } else if (
      !ai &&
      module &&
      ["crm", "saas"].includes(s.adapter) &&
      !/help|payment|report|auth|billing|login|admin/i.test(module[1])
    ) {
      changed = extendRecords(doc, module[1]);
      summary =
        "Added " + module[1] + " records using existing workspace permissions";
    } else if (field && ["crm", "saas"].includes(s.adapter)) {
      changed = extendRecords(doc, field[1], field[2]);
      summary =
        "Added " +
        field[1] +
        " to " +
        field[2] +
        " using existing record attributes";
    } else if (
      ai &&
      ["crm", "saas"].includes(s.adapter) &&
      /^add (?:a |an )?[\p{L} -]{1,40} (?:records? |crud )?module[.!]?$/iu.test(
        p.trim(),
      ) &&
      !/help|payment|report|auth|billing|login|admin/i.test(p)
    ) {
      const { label } = await modelPatch({ ...j, extend: true }, doc, validate);
      changed = extendRecords(doc, label);
      summary =
        "Added " +
        label +
        " with existing workspace permissions, search and reports";
    } else if (ai) {
      /* Route the complete instruction to the model. */
    } else if (color && /theme|accent|color|rang/i.test(p)) {
      const css = doc.files["src/style.css"];
      if (css.trimEnd().endsWith(":root{--accent:" + color + "}"))
        throw Error("Accent already applied");
      doc.files["src/style.css"] += "\n:root{--accent:" + color + "}";
      changed = ["src/style.css"];
      summary = "Applied " + color + " accent";
    } else if (
      /mobile responsive|improve mobile|more professional|professional dashboard/i.test(
        p,
      )
    ) {
      if (
        doc.files["src/style.css"].includes("box-shadow:0 8px 28px #1012250b")
      )
        throw Error("Responsive layout already applied");
      doc.files["src/style.css"] +=
        "\narticle,form{box-shadow:0 8px 28px #1012250b} @media(max-width:560px){.grid,.split,.board{grid-template-columns:1fr}nav{flex-wrap:wrap}input,select,button{font-size:16px;min-height:46px}}";
      changed = ["src/style.css"];
      summary = "Updated responsive layout and control spacing";
    } else if (!j.use_ai || !j.email || !configured())
      throw Error(
        "This revision requires AI access. Try changing the accent or improving mobile responsiveness, or edit an individual file.",
      );
  }
  if (!j.source && s.kind === "arena") {
    validate(doc);
    return [
      JSON.stringify(doc),
      "2D Star Relay engine · deterministic room server and game client. No model call. Start the server to play.",
    ];
  }
  if (j.use_ai && j.email && configured() && !changed.length) {
    const moduleKind = !j.source && s.aiCustom && s.kind!=="mobile" && adapter(j.prompt);
    if (moduleKind) {
      const { plan } = await modelPatch({ ...j, moduleKind }, doc, validate);
      await j.log?.(
        "modules",
        "Compiling " +
          moduleKind +
          " plan with shared authentication, database and API modules",
      );
      compileModules(doc, moduleKind, plan);
      doc.files["src/index.html"] = markup(s);
      release(s, doc.files);
      doc.files["README.md"] +=
        "\n" +
        (moduleKind === "commerce"
          ? "Use a random OWNER_KEY environment variable for Manage. Payment is on delivery. Replace sample products before launch."
          : "Create an account, then add registered collaborators from Team. Each workspace has isolated records. Reports cover the latest 1000 records.");
      validate(doc);
      return [
        JSON.stringify(doc),
        "AI module plan · " +
          s.name +
          " · " +
          s.features.join(", ") +
          ". Reviewed modules with generated configuration. Check custom requirements before release.",
      ];
    }
    const {
      files: patch,
      explanation,
      challenge,
    } = await modelPatch({ ...j, revision }, doc, validate);
    if (challenge) {
      s.challenge = challenge;
      s.name = challenge.title;
      s.features = [
        ...s.features,
        challenge.laps + " laps",
        challenge.obstacles + " barriers",
        "Checkpoint score",
      ];
      doc.files["src/index.html"] = markup(s);
      validate(doc);
      return [
        JSON.stringify(doc),
        "AI circuit design · Three.js driving engine · " + challenge.objectives,
      ];
    }
    if (explanation) return [j.source, explanation];
    if (
      !j.source &&
      s.aiCustom &&
      (!patch["src/app.js"] || !patch["routes.js"] || !patch["migration.sql"])
    )
      throw Error(
        "Incomplete custom project. Missing client, routes or schema.",
      );
    if (!Object.keys(patch).length) throw Error("No source changes returned");
    changed = Object.keys(patch);
    Object.assign(doc.files, patch);
    summary = "Model edits · " + changed.join(", ");
  }
  if (j.source) {
    const before = decode(j.source).files;
    changed = Object.keys({ ...before, ...doc.files }).filter(
      (path) => before[path]?.trim() !== doc.files[path]?.trim(),
    );
    if (!changed.length)
      throw Error("Not implemented. No source changes returned.");
    if (
      changed.includes("migration.sql") &&
      before["migration.sql"] &&
      !doc.files["migration.sql"]
        .trimStart()
        .startsWith(before["migration.sql"].trim())
    )
      throw Error(
        "Only append new migration statements. Existing migrations must remain intact.",
      );
    if (
      changed.every((path) => path.endsWith(".css")) &&
      /\b(api|database|backend|endpoint|authentication|module)\b/i.test(
        j.prompt,
      )
    )
      throw Error(
        "Not implemented. Only styling changed for a functional request.",
      );
    await j.log?.("changed", changed.join(", "));
    doc.changes = [
      ...(doc.changes || []),
      { request: j.prompt.slice(0, 350), changed, plan: revision },
    ].slice(-8);
  }
  validate(doc);
  return [
    JSON.stringify(doc),
    summary +
      " · source generated. Review scope and untested items in Quality.",
  ];
}
