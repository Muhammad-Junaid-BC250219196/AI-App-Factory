import { Sandbox } from "@vercel/sandbox";
import { readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { validate } from "./pipeline.js";
const clean = (s) =>
  s
    .replace(
      /(?:Bearer\s+|gsk_|sk-|AIza|postgres(?:ql)?:\/\/)\S+/gi,
      "[redacted]",
    )
    .replace(/[\x00-\x1f]+/g, " ")
    .slice(0, 450);
export async function runIsolated(doc, log, seconds = 180, options = {}) {
  validate(doc);
  const expires = Date.now() + seconds * 1000;
  let vm,
    keep = false;
  try {
    await log("install", "Starting isolated VM · fixed npm dependencies");
    vm = await Sandbox.create({
      ...options,
      networkPolicy: { allow: ["registry.npmjs.org"] },
      ports: [8080],
      persistent: false,
      timeout: seconds * 1000,
    });
    const run = async (args, timeout = 22) =>
      vm.runCommand("timeout", [String(timeout), ...args]);
    const install = await run(
      [
        "npm",
        "install",
        "--ignore-scripts",
        "--no-audit",
        "--no-fund",
        "express@5.3.0",
        "express-rate-limit@8.7.6",
        "esbuild@0.28.2",
        "three@0.188.0",
        "playwright-core@1.66.1",
        "@sparticuz/chromium@158.0.1",
      ],
      45,
    );
    if (install.exitCode) throw Error("Dependency installation failed");
    await vm.updateNetworkPolicy("deny-all");
    await log("build", "Dependencies installed · network disabled · compiling");
    const files = { ...doc.files, "project.json": JSON.stringify(doc.spec) };
    for (const name of ["vm-preview.mjs", "vm-check.mjs", "vm-access.mjs"])
      files[name] = readFileSync("core/" + name, "utf8");
    await vm.writeFiles(
      Object.entries(files).map(([path, data]) => ({
        path,
        content: Buffer.from(data),
      })),
    );
    const build = await run(["node", "build.mjs"]);
    if (build.exitCode)
      return {
        error: clean(await build.stderr()) || "Compiler timeout",
        stage: "build",
      };
    await log("runtime", "Compiled · starting server and test database");
    const server = await vm.runCommand({
      cmd: "node",
      args: [
        "--max-old-space-size=256",
        doc.spec.kind === "racing" ? "serve.mjs" : "runtime.mjs",
      ],
      detached: true,
    });
    await log("test", "Checking HTTP, authentication and Chromium rendering");
    const check = await run(
      [
        "node",
        "vm-check.mjs",
        doc.spec.kind,
        ["crm", "saas"].includes(doc.spec.adapter) ? "workspace" : "other",
      ],
      38,
    );
    const output = clean(await check.stdout());
    if (output) await log("test", output);
    if (check.exitCode) {
      let error = clean(await check.stderr()) || "Runtime test timeout";
      if (error.includes("Server did not start")) {
        const reason = await Promise.race([
          server.stderr(),
          new Promise((resolve) => setTimeout(() => resolve(""), 1200)),
        ]);
        error = clean(error + " " + reason);
      }
      return { error, stage: "test" };
    }
    const key = randomBytes(24).toString("hex");
    await vm.runCommand({
      cmd: "node",
      args: ["vm-preview.mjs", key],
      detached: true,
    });
    const probe = await run(
      [
        "curl",
        "-fsS",
        "--retry",
        "3",
        "--retry-connrefused",
        "-o",
        "/dev/null",
        "http://127.0.0.1:8080/" + key + "/",
      ],
      8,
    );
    if (probe.exitCode) throw Error("Preview gateway unavailable");
    const url = vm.domain(8080) + "/" + key + "/";
    if (!/^https:\/\/[a-z0-9.-]+\.vercel\.run\//.test(url))
      throw Error("Unexpected sandbox origin");
    await log("preview", "Smoke checks passed · temporary preview available");
    keep = true;
    return { url, expires };
  } finally {
    if (vm && !keep) await vm.stop().catch(() => {});
  }
}
