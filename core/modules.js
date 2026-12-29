import { readFileSync } from "node:fs";
const read = (path) => readFileSync("core/" + path, "utf8");
const profiles = [
  [
    /\berp\b/i,
    ["Inventory", "Suppliers", "Purchases", "Invoices", "Employees"],
  ],
  [
    /\bhrm\b|human resources|staff management/i,
    ["Employees", "Leave requests", "Reviews"],
  ],
  [
    /school management|\blms\b|learning management/i,
    ["Courses", "Learners", "Enrollments", "Assignments"],
  ],
  [
    /clinic administration|hospital administration/i,
    ["Practitioners", "Appointments", "Departments"],
  ],
  [
    /help ?desk|support ticket|customer support/i,
    ["Tickets", "Customers", "Escalations"],
  ],
  [
    /inventory management|stock management|اسٹاک/i,
    ["Inventory", "Suppliers", "Purchases"],
  ],
  [
    /invoicing|invoice manager|accounting dashboard/i,
    ["Clients", "Invoices", "Expenses"],
  ],
  [/project management|task manager|ٹاسک مینیجر/i, ["Projects", "Tasks"]],
];
export function profile(prompt) {
  return profiles.find(([pattern]) => pattern.test(prompt))?.[1];
}
export function adapter(prompt) {
  if (
    /\bcrm\b|سی آر ایم|کسٹمر مینجمنٹ/i.test(prompt) &&
    /leads?|contacts?|tasks?|deals?|customers?|رابط|گاہک|لیڈ/i.test(prompt)
  )
    return "crm";
  if (/e-?commerce|online (store|shop)|dukaan|دکان|آن لائن سٹور/i.test(prompt))
    return "commerce";
  if (profile(prompt)) return "saas";
  if (
    /saas|project manage|پروجیکٹ/i.test(prompt) &&
    /task|workspace|member|ٹاسک|کام/i.test(prompt)
  )
    return "saas";
}
export function compileModules(doc, kind, plan) {
  const s = doc.spec,
    f = doc.files;
  const label = (v) =>
    typeof v === "string"
      ? v
          .replace(/[^\p{L}\p{M}\p{N} .,&()-]/gu, "")
          .trim()
          .slice(0, 50)
      : "";
  const labels = (v) => (Array.isArray(v) ? v.map(label).filter(Boolean) : []);
  if (!label(plan?.title) || !label(plan?.headline))
    throw Error(
      "Invalid module plan. Include a short business name and purpose.",
    );
  const shop = kind === "commerce";
  const modules = shop
    ? ["Store", "Cart", "Orders", "Manage"]
    : [
        ...new Set([
          ...(kind === "crm"
            ? ["Leads", "Contacts", "Companies", "Deals", "Tasks", "Activities"]
            : profile(s.brief) || ["Projects", "Tasks"]),
          ...labels(plan.modules),
        ]),
      ]
        .filter(
          (x) =>
            ![
              "Dashboard",
              "Team",
              "Reports",
              "Users",
              "Roles",
              "Workspaces",
              "Members",
              "Login",
              "Register",
            ].includes(x),
        )
        .filter(
          (x, i, list) =>
            ![
              "permissions",
              "roles",
              "login",
              "members",
              "users",
              "workspaces",
              "dashboard",
              "reports",
              "team",
              "register",
            ].includes(x.toLowerCase()) &&
            list.findIndex((item) => item.toLowerCase() === x.toLowerCase()) ===
              i,
        )
        .slice(0, 9);
  const states = [
    ...new Set(labels(plan.states).filter((x) => x !== "All")),
  ].slice(0, 6);
  if (states.length < 2)
    states.splice(0, states.length, "Open", "In progress", "Done");
  const defaults = {
    Inventory: ["SKU", "Stock location", "Reorder point"],
    Suppliers: ["Contact", "Terms"],
    Purchases: ["Reference", "Units"],
    Employees: ["Department", "Position"],
    Invoices: ["Invoice number", "Tax reference"],
    Tickets: ["Priority", "Assigned to"],
    Learners: ["Enrollment number"],
    Courses: ["Instructor"],
    Appointments: ["Start time"],
    Contacts: ["Email", "Phone"],
    Companies: ["Industry", "Website"],
    Leads: ["Source"],
    Deals: ["Account manager"],
    Activities: ["Channel"],
    Projects: ["Client"],
    Tasks: ["Assignee"],
  };
  const fields = Object.fromEntries(
    modules.map((k) => [
      k,
      [...new Set([...(defaults[k] || []), ...labels(plan.fields?.[k])])].slice(
        0,
        4,
      ),
    ]),
  );
  const model = { modules, states, fields, headline: label(plan.headline) };
  const accent = /^#[a-f0-9]{6}$/i.test(plan.accent) ? plan.accent : "#403dc1";
  s.name = label(plan.title);
  s.design = model.headline + " · " + accent;
  s.adapter = kind;
  s.features = [
    ...modules,
    ...(shop
      ? ["Stock", "Delivery checkout"]
      : ["Reports", "Search", "Workspace roles"]),
  ];
  s.architecture = {
    modules,
    states,
    summary: model.headline,
    ...(!shop
      ? {
          fields,
          relationships: [
            "Workspace → members and records",
            "Record → linked record, due date and attributes",
          ],
        }
      : {}),
    api: shop
      ? ["products", "checkout", "orders", "fulfil"]
      : ["spaces", "records", "members", "limits"],
    permissions: shop
      ? "Customer and OWNER_KEY"
      : "Workspace Owner, Editor and Viewer",
  };
  const prefix = "const model=" + JSON.stringify(model) + ";\n";
  f["src/style.css"] +=
    "\n:root{--accent:" +
    accent +
    "} nav{flex-wrap:wrap} header{flex-wrap:wrap} article{overflow-wrap:anywhere} main form{margin-bottom:16px} #results{margin-top:20px} @media(max-width:650px){.split,.grid{grid-template-columns:1fr}input,select,textarea{max-width:100%}}";
  if (!shop) {
    f["migration.sql"] += read("server/workspace.sql");
    f["routes.js"] = prefix + read("server/workspace.js");
    f["src/app.js"] = prefix + read("apps/workspace.js");
  } else {
    const products = labels(plan.products).slice(0, 6);
    f["migration.sql"] +=
      read("server/commerce.sql") +
      "\nCREATE TABLE IF NOT EXISTS seed_version(id INTEGER PRIMARY KEY);";
    const seed = /sample|example|demo|نمون/i.test(s.brief) ? products : [];
    f["routes.js"] =
      "const samples=" +
      JSON.stringify(seed) +
      ";\n" +
      read("server/commerce.js");
    f["src/style.css"] += read("apps/commerce.css");
    f["src/app.js"] = prefix + read("apps/commerce.js");
  }
  return s;
}

// Persist just the shared record configuration. Fail closed if manual edits
// changed either declaration or if the app is no longer a compatible module.
export function extendRecords(doc, label, target) {
  if (
    !["crm", "saas"].includes(doc.spec.adapter) ||
    typeof label !== "string" ||
    !/^[\p{L}\p{M}\p{N} .&()-]{1,40}$/u.test(label) ||
    !label.trim()
  )
    throw Error("Invalid record module");
  label = label.trim();
  const paths = ["src/app.js", "routes.js"];
  const old = doc.files[paths[0]].split("\n")[0];
  if (
    !old.startsWith("const model=") ||
    !old.endsWith(";") ||
    !doc.files[paths[1]].startsWith(old + "\n")
  )
    throw Error(
      "Client and server module definitions differ. Review both files before editing.",
    );
  const model = JSON.parse(old.slice(12, -1));
  if (target) {
    const name = model.modules.find(
      (k) => k.toLowerCase() === target.toLowerCase(),
    );
    if (!name || !model.fields)
      throw Error("Select a module in a workspace with custom field support");
    const list = model.fields[name] || [];
    if (
      list.length >= 12 ||
      list.some((k) => k.toLowerCase() === label.toLowerCase())
    )
      throw Error("Field already exists or field limit reached");
    model.fields[name] = [...list, label];
    doc.spec.architecture.fields = model.fields;
  } else {
    if (
      [...model.modules, "Team", "Dashboard", "Reports"].some(
        (x) => x.toLowerCase() === label.toLowerCase(),
      )
    )
      throw Error("Module already exists");
    model.modules.push(label);
  }
  for (const path of paths)
    doc.files[path] =
      "const model=" +
      JSON.stringify(model) +
      ";" +
      doc.files[path].slice(old.length);
  doc.spec.architecture.modules = model.modules;
  doc.spec.features.push(target ? target + " · " + label : label);
  return paths;
}
