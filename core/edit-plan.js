import { selectFiles } from "./provider.js";
export function editPlan(job, doc) {
  const selected = selectFiles(job, doc);
  const request = job.prompt.trim();
  const record = request.match(
    /^(add|remove|delete) (?:an? )?([a-z][a-z0-9 ]{0,30}?) (?:records? |crud )?module[.!]?$/i,
  );
  const key = (
    record?.[2] || request.match(/(?:field|column) to ([a-z0-9 ]+)/i)?.[1]
  )
    ?.toLowerCase()
    .replace(/ +/g, "_");
  const standalone =
    key &&
    doc.files["routes.js"] &&
    !["crm", "saas"].includes(doc.spec.adapter);
  const routes = Object.entries(doc.files)
    .filter(([path]) => /^(routes|feature-.*)\.js$/.test(path))
    .flatMap(
      ([, source]) =>
        source.match(/app\.(?:get|post|put|delete|patch)\(\s*["'`][^"'`]+/g) ||
        [],
    )
    .slice(0, 40);
  const db = selected.includes("migration.sql") || standalone;
  const api = selected.includes("routes.js") || standalone;
  const paths = standalone
    ? [
        "src/index.html",
        "routes.js",
        "feature-" + key + ".js",
        "src/records.js",
        "build.mjs",
        "migration.sql",
      ]
    : selected;
  return {
    request: request.slice(0, 350),
    current:
      doc.spec.kind + " · " + doc.spec.frontend + " · " + doc.spec.backend,
    routes,
    dependencies: Object.keys(
      JSON.parse(doc.files["package.json"]).dependencies || {},
    ),
    affected: paths.filter((p) => Object.hasOwn(doc.files, p)),
    create: paths.filter((p) => !Object.hasOwn(doc.files, p)),
    tasks: [
      ...(db ? ["Review schema and retain existing data"] : []),
      ...(api ? ["Check route contracts, validation and access"] : []),
      ...(paths.some((p) => p.startsWith("src/"))
        ? ["Update the affected interface"]
        : []),
      "Compare files and validate syntax and imports",
      ...(job.run_checks
        ? ["Build and run isolated smoke tests"]
        : ["Runtime verification pending"]),
    ],
  };
}
