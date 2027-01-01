import { conflict } from "./core/revisions.js";
import { projectTarget, originalBrief } from "./core/brief.js";
const key = "app-factory:workspace:1";
export function workspace(brand) {
  const all = JSON.parse(localStorage.getItem(key) || "[]");
  return {
    brand,
    browserOnly: true,
    u: { plan: "Browser", role: "Owner" },
    projects: all.map(({ rows, ...p }) => p),
    stats: all.flatMap((p) => p.rows).reverse(),
    plans: [],
    members: [],
    orgs: [],
    tickets: [],
  };
}
export async function localRequest(path, body, request) {
  const [action, pid] = path.split("/");
  const snapshot = localStorage.getItem(key);
  let all = JSON.parse(snapshot || "[]");
  let project = all.find((p) => p.id === pid);
  if (pid && !project) throw Error("Project no longer stored in this browser.");
  if (action === "delete-all") {
    const ids = new Set(body.ids);
    if (!all.length || ids.size !== all.length || !all.every(p => ids.has(p.id)))
      throw Error("Project list changed. Refresh before deleting.");
    localStorage.setItem(key,"[]");
    return {removed:all.length};
  }
  if (action === "project") return project.rows;
  if (action !== "build")
    throw Error("This action requires a database connection.");
  if (!project)
    project = {
      id: crypto.randomUUID(),
      target: projectTarget(body.prompt, body.target),
      title: originalBrief(body.prompt, body.target).slice(0, 55),
      rows: [],
    };
  const versions = project.rows.filter((r) => r.source);
  if (pid && body.baseVersion !== undefined && body.baseVersion !== (versions.at(-1)?.id ?? null))
    throw Error(conflict);
  const result = await request("local", {
    prompt: body.prompt,
    target: project.target,
    input: body.source,
    source: versions.at(-1)?.source,
    previous: /^undo/i.test(body.prompt) ? versions.at(-2)?.source : undefined,
  });
  project.rows.push({
    ...result,
    project: project.id,
    target: project.target,
    prompt: body.prompt,
    id: crypto.randomUUID(),
    created: new Date().toISOString(),
    status: "Checked",
  });
  if (snapshot !== localStorage.getItem(key))
    throw Error("Workspace changed in another tab. Reload before submitting.");
  try {
    localStorage.setItem(
      key,
      JSON.stringify([project, ...all.filter((p) => p.id !== pid)]),
    );
  } catch {
    throw Error("Could not save. Check browser storage space and permissions.");
  }
  return { project: project.id };
}
export async function download(v) {
  const r = await fetch("/api/export", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(v),
  });
  if (!r.ok) throw Error("Could not export this version.");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(await r.blob());
  a.download = "app.zip";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
