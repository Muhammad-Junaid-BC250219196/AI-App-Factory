// Run on a trusted workstation after reviewing the built files.
// Static assets only. Never publish the project directory or send server secrets.
import { readFileSync, lstatSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
const command = process.argv[2] || "check";
const files = ["index.html", "app.js", "base.js", "style.css", "three.js"];
if (!lstatSync("dist").isDirectory()) throw Error("Build the game first");
const payload = files.map((file) => {
  const path = "dist/" + file;
  const info = lstatSync(path);
  if (!info.isFile() || !info.size || info.size > 6000000)
    throw Error("Invalid build asset " + file);
  return {
    file,
    data: readFileSync(path).toString("base64"),
    encoding: "base64",
  };
});
console.log("Static asset check passed", files.join(", "));
if (command === "check") process.exit(0);
const {
  VERCEL_TOKEN: token,
  VERCEL_TEAM_ID: team,
  VERCEL_PROJECT_ID: project,
} = process.env;
if (!token || !/^team_[\w-]+$/.test(team) || !/^prj_[\w-]+$/.test(project))
  throw Error(
    "Provide VERCEL_TOKEN, VERCEL_TEAM_ID and VERCEL_PROJECT_ID for a separate static project",
  );
async function request(path, body) {
  const url = new URL("https://api.vercel.com" + path);
  url.searchParams.set("teamId", team);
  const r = await fetch(url, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
    redirect: "error",
    signal: AbortSignal.timeout(20000),
  });
  if (!r.ok)
    throw Error(
      "Vercel HTTP " +
        r.status +
        " · verify scope and project settings in the dashboard",
    );
  return r.json();
}
const target = await request("/v9/projects/" + project);
if (target.id !== project || target.framework || target.name === "app-builder")
  throw Error("Choose a dedicated static project with framework Other");
if (command === "history") {
  const result = await request("/v6/deployments?limit=10&projectId=" + project);
  for (const d of result.deployments) console.log(d.uid, d.state, d.url);
} else if (command === "deploy") {
  if (process.argv[3] !== target.name)
    throw Error(
      "Confirm the destination with node deploy-static.mjs deploy " +
        target.name,
    );
  const deployment = await request("/v13/deployments", {
    name: target.name,
    project,
    target: "production",
    files: payload,
    projectSettings: {
      framework: null,
      buildCommand: null,
      outputDirectory: null,
    },
  });
  for (let i = 0; i < 40; i++) {
    const d = await request("/v13/deployments/" + deployment.id);
    console.log(d.id, d.readyState);
    if (["ERROR", "CANCELED"].includes(d.readyState))
      throw Error("Inspect build logs in Vercel");
    if (d.readyState === "READY") {
      if (!/^[a-z0-9-]+\.vercel\.app$/.test(d.url))
        throw Error("Check deployment URL in the dashboard");
      const res = await fetch("https://" + d.url, {
        redirect: "error",
        signal: AbortSignal.timeout(15000),
      });
      if (!res.ok || !(await res.text()).includes("three.js"))
        throw Error("Deployment ready but game health unverified");
      console.log("Verified game entry page https://" + d.url);
      process.exit(0);
    }
    await delay(3000);
  }
  throw Error("Check deployment status in Vercel. Polling timed out.");
} else throw Error("Use check, history or deploy");
