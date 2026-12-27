import { decode } from "./core/format.js";
import { validate } from "./core/pipeline.js";
import { zipSync, strToU8 } from "fflate";
import { readFileSync } from "node:fs";
export function bundle(v) {
  const doc = decode(v.source);
  if (doc) {
    const report = validate(doc);
    const entries = {
      ...doc.files,
      "project.json": JSON.stringify(doc.spec, null, 2),
      "checks.txt": report,
      "release.json": JSON.stringify({ version: v.id, project: v.project }),
    };
    return Buffer.from(
      zipSync(
        Object.fromEntries(
          Object.entries(entries).map(([k, x]) => [k, strToU8(x)]),
        ),
      ),
    );
  }

  let oauth = v.source.includes("/auth/google"),
    mobile = /android|ios|mobile/i.test(v.target + " " + v.prompt),
    kind = v.source.match(/data-engine="(shop|booking)"/)?.[1];
  let files = {
    "www/index.html": v.source,
    "checks.txt": v.report,
    "release.json": JSON.stringify({ version: v.id, target: v.target }),
    "README.md": `Use Node 24. Run npm install then npm start on a dedicated origin. For static apps publish www directly. Review all code before hosting.
${kind ? "Open /admin.html to view records. Set ADMIN_KEY for GET /api/admin using Authorization Bearer. For shopping set STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET and PUBLIC_URL. Register /webhook for checkout.session.completed. Use persistent storage and HTTPS." : ""}
${oauth ? "Set GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET and PUBLIC_URL (HTTPS origin without trailing slash). Authorize PUBLIC_URL/auth/google/callback. This creates a separate session, without linking password accounts." : ""}
${mobile ? "Install Android Studio or Xcode. Run npx cap add android or npx cap add ios then npx cap sync. Configure signing in the native IDE. For native service calls replace relative API paths with the HTTPS backend URL and configure restricted CORS before packaging." : ""}`,
    "package.json": JSON.stringify(
      {
        name: "generated-app",
        version: "1.0.0",
        type: "module",
        scripts: { start: "node service.js" },
        dependencies: {
          express: "^5",
          stripe: "^18",
          "express-rate-limit": "^8",
          ...(mobile &&
            Object.fromEntries(
              ["cli", "core", "android", "ios"].map((k) => [
                "@capacitor/" + k,
                "^7",
              ]),
            )),
        },
      },
      null,
      2,
    ),
    "service.js": readFileSync("service.txt", "utf8").replace(
      "ENGINE",
      kind || "static",
    ),
  };
  if (oauth)
    files["service.js"] = files["service.js"].replace(
      "app.use((req,res)=>",
      () => readFileSync("oauth.txt", "utf8") + "\napp.use((req,res)=>",
    );
  if (kind) files["www/admin.html"] = readFileSync("admin.txt", "utf8");
  if (mobile)
    files["capacitor.config.json"] = JSON.stringify({
      appId: "app.factory.p" + v.project.replaceAll("-", ""),
      appName: "Factory App",
      webDir: "www",
    });
  return Buffer.from(
    zipSync(
      Object.fromEntries(
        Object.entries(files).map(([k, v]) => [k, strToU8(v)]),
      ),
    ),
  );
}
