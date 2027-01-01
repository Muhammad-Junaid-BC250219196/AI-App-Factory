import {assist} from "./core/pocket/service.js";
import {collection,prompts} from "./core/pocket/list.js";
import { conflict } from "./core/revisions.js";
import { promptError, projectTarget, originalBrief } from "./core/brief.js";
import { configured } from "./core/credentials.js";
import { verifyJob } from "./core/qa.js";
import { modern } from "./core/format.js";
import express from "express";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import {
  randomUUID as id,
  randomBytes,
  createHash,
  scrypt,
  timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";
import { q, tx } from "./db.js";
import { generate, check, approvedScripts } from "./engine.js";
import { bundle } from "./export.js";
import Stripe from "stripe";
const app = express(),
  env = process.env,
  hash = (v) => createHash("sha256").update(v).digest("hex"),
  derive = (v, s) => promisify(scrypt)(v, s, 64);
const stripe = env.STRIPE_SECRET_KEY && new Stripe(env.STRIPE_SECRET_KEY);
function requireThat(ok, message = "Access denied", status = 403) {
  if (!ok) throw Object.assign(Error(message), { status });
}
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        "script-src": [
          "'self'",
          ...approvedScripts.map(
            (s) =>
              "'sha256-" +
              createHash("sha256").update(s).digest("base64") +
              "'",
          ),
        ],
        "frame-src": ["'self'", "blob:"],
        "upgrade-insecure-requests": null,
      },
    },
  }),
  express.static("dist"),
);
app.post(
  "/webhook",
  express.raw({ type: "application/json" }),
  async (req, res) => {
    let e = stripe.webhooks.constructEvent(
      req.body,
      req.headers["stripe-signature"],
      env.STRIPE_WEBHOOK_SECRET,
    );
    if (e.type.startsWith("customer.subscription.")) {
      let s = e.data.object;
      if (s.metadata.factoryOrg) {
        let [plan] = await q(
          "select name from plans where price=$1",
          s.items.data[0].price.id,
        );
        if (plan && ["active", "trialing"].includes(s.status))
          await q(
            "update orgs set subscription=$1,plan=$2 where id=$3",
            s.id,
            plan.name,
            s.metadata.factoryOrg,
          );
        else
          await q(
            "update orgs set plan='Free',subscription=null where subscription=$1",
            s.id,
          );
      }
    }
    res.sendStatus(200);
  },
);
app.use(
  "/api",
  rateLimit({ windowMs: 60000, limit: 240 }),
  express.json({ limit: "500kb" }),
  async (req, res, next) => {
    res.set("Cache-Control", "no-store");
    if (req.method !== "GET")
      requireThat(
        req.is("application/json") &&
          (!req.headers.origin ||
            new URL(req.headers.origin).host === req.headers.host ||
            req.headers.origin === env.PUBLIC_URL),
      );
    req.key = hash(
      req.headers.cookie?.match(/(?:^|; )factory=([a-f0-9]+)/)?.[1] || "",
    );
    let [u] = await q(
      "select uid,s.org,email,role,role_label,allow_ai,allow_manage,plan,builds from sessions s join members using(uid,org) join users on users.id=s.uid join orgs on orgs.id=org join plans on name=plan where hash=$1 and expires>now() and not disabled",
      req.key,
    );
    if (u) {
      u.root = !!env.ROOT_ID && u.uid === env.ROOT_ID && !!u.email;
      req.u = u;
    } else
      requireThat(
        ["/guest", "/login", "/state", "/recover"].includes(req.path),
        "Please sign in",
        401,
      );
    next();
  },
);
async function session(req, res, uid, org) {
  let token = randomBytes(32).toString("hex");
  await tx(async (run) => {
    await run("delete from sessions where hash=$1", req.key);
    await run(
      "insert into sessions values($1,$2,$3,now()+interval '7 days')",
      hash(token),
      uid,
      org,
    );
  });
  res
    .cookie("factory", token, {
      httpOnly: true,
      sameSite: "lax",
      secure: !!env.VERCEL || env.SECURE_COOKIE === "1",
      maxAge: 604800000,
    })
    .json({ ok: true });
}
app.use(
  ["/api/login", "/api/register", "/api/recover"],
  rateLimit({ windowMs: 60000, limit: 10 }),
);
app.post(
  "/api/guest",
  rateLimit({ limit: 12, windowMs: 60000 }),
  async (req, res) => {
    requireThat(!req.u && !env.DISABLE_GUEST);
    let uid = id(),
      org = id();
    await tx(async (run) => {
      await run("insert into users(id) values($1)", uid);
      await run("insert into orgs(id) values($1)", org);
      await run("insert into members values($1,$2,'Owner')", org, uid);
    });
    await session(req, res, uid, org);
  },
);
app.post("/api/:action{/:pid}", async (req, res) => {
  let { action: a, pid } = req.params,
    u = req.u,
    b = req.body || {},
    email = String(b.email || "")
      .toLowerCase()
      .trim(),
    password = String(b.password || "");
  if (a === "recover") {
    requireThat(
      password.length >= 10 && /^[0-9a-f]{64}$/.test(b.code),
      "Invalid recovery request",
      400,
    );
    const salt = id(),
      secret = salt + ":" + (await derive(password, salt)).toString("hex");
    await tx(async (run) => {
      const [user] = await run(
        "update users set password=$1,recovery_hash=null where email=$2 and recovery_hash=$3 and not disabled returning id",
        secret,
        email,
        hash(b.code),
      );
      requireThat(user, "Invalid recovery code");
      await run("delete from sessions where uid=$1", user.id);
    });
    return res.json({ ok: true });
  }
  if (["login", "register"].includes(a)) {
    requireThat(
      /^\S+@\S+\.\S+$/.test(email) && password.length >= 10,
      "Enter an email and at least 10 password characters",
      400,
    );
    if (a === "register") {
      requireThat(!u.email);
      let salt = id();
      await q(
        "update users set email=$1,password=$2 where id=$3 and email is null",
        email,
        salt + ":" + (await derive(password, salt)).toString("hex"),
        u.uid,
      );
      return session(req, res, u.uid, u.org);
    }
    let [row] = await q(
      "select uid,password,org from users join members on users.id=uid where email=$1 and role='Owner' and not disabled",
      email,
    );
    let [salt, key] = row?.password.split(":") || [id(), ""];
    let candidate = await derive(password, salt);
    requireThat(
      row && timingSafeEqual(candidate, Buffer.from(key, "hex")),
      "Invalid credentials",
    );
    return session(req, res, row.uid, row.org);
  }
  let { org, uid, role, root } = u;
  const owner = role === "Owner",
    manager = owner || role === "Administrator";
  await q(
    "insert into audit(uid,org,event) values($1,$2,$3)",
    uid,
    org,
    a.slice(0, 40),
  );
  if (a==="pocket-ai") return res.json(await assist(b,u,tx,requireThat));
  if (a === "delete-all" || a==="replace-collection") {
    const replace=a==="replace-collection";
    requireThat(owner && u.allow_manage);
    const ids = b.ids;
    requireThat(Array.isArray(ids) && (replace||ids.length) && ids.every(v => typeof v === "string"), "Select projects first", 400);
    await tx(async run => {
      await run("select id from orgs where id=$1 for update", org);
      const current = await run("select id from projects where org=$1 and deleted_at is null for update", org);
      const requested = new Set(ids);
      requireThat(current.length === ids.length && current.every(p => requested.has(p.id)),
        "Project list changed. Refresh before deleting.", 409);
      const active = await run("select 1 from jobs j join projects p on p.id=j.project where p.org=$1 and p.deleted_at is null and j.status in ('Queued','Building') limit 1", org);
      requireThat(!active.length, "Wait for active builds or cancel them before deleting.", 409);
      await run("update projects set deleted_at=now() where org=$1 and deleted_at is null", org);
      if(replace){
        const [usage]=await run("select count(*)::int n from jobs j join projects p on p.id=j.project where p.org=$1 and j.created>=date_trunc('month',now())",org)
        requireThat(usage.n+prompts.length<=u.builds,"Not enough monthly builds. Previous projects retained. Use the mobile collection directly.",429)
        for (const [i,[brand,target,prompt]] of prompts.entries()){
          const project=id(),version=id()
          const [source,summary]=await generate({prompt,target})
          const report=check(source)
          await run("insert into projects(id,org,title,target) values($1,$2,$3,$4)",project,org,collection[i][1],target)
          await run("insert into jobs(id,project,uid,prompt,status,finished) values($1,$2,$3,$4,'Checked',now())",version,project,uid,prompt)
          await run("insert into versions values($1,$2,$3,$4)",version,source,summary,report)
        }
      }
    });
    return res.json({removed: ids.length});
  }
  if (a === "recovery") {
    requireThat(u.email);
    const [user] = await q("select password from users where id=$1", uid);
    const [salt, key] = user.password.split(":");
    requireThat(
      timingSafeEqual(await derive(password, salt), Buffer.from(key, "hex")),
      "Incorrect password",
    );
    const code = randomBytes(32).toString("hex");
    requireThat(
      (
        await q(
          "update users set recovery_hash=$1 where id=$2 and password=$3 returning id",
          hash(code),
          uid,
          user.password,
        )
      ).length,
    );
    return res.json({ code });
  }
  if (a === "logout") await q("delete from sessions where hash=$1", req.key);
  else if (a === "switch") {
    requireThat(
      (await q("select 1 from members where uid=$1 and org=$2", uid, b.org))
        .length,
    );
    return session(req, res, uid, b.org);
  } else if (a === "orgname") {
    const name = String(b.name || "").trim();
    requireThat(owner && u.email && name && name.length <= 70);
    await q("update orgs set display_name=$1 where id=$2", name, org);
  } else if (a === "invite") {
    requireThat(
      manager &&
        u.email &&
        email !== u.email &&
        email.length <= 254 &&
        /^\S+@\S+\.\S+$/.test(email) &&
        ["Developer", "Viewer", "Designer"].includes(b.role),
    );
    const invite = randomBytes(32).toString("hex");
    await q(
      "insert into invitations values($1,$2,$3,$4,now()+interval '48 hours') on conflict(org,email) do update set digest=excluded.digest,role=excluded.role,expires=excluded.expires",
      org,
      email,
      hash(invite),
      b.role,
    );
    return res.json({ invite });
  } else if (a === "revoke") {
    requireThat(manager);
    await q("delete from invitations where org=$1 and email=$2", org, email);
  } else if (a === "accept") {
    requireThat(u.email && /^[0-9a-f]{64}$/.test(b.invite));
    await tx(async (run) => {
      const [inv] = await run(
        "delete from invitations where digest=$1 and email=$2 and expires>now() returning org,role",
        hash(b.invite),
        u.email,
      );
      requireThat(inv, "Invitation invalid or expired");
      await run(
        "insert into members(org,uid,role) values($1,$2,$3) on conflict do nothing",
        inv.org,
        uid,
        inv.role,
      );
      await run(
        "insert into audit(uid,org,event) values($1,$2,'joined')",
        uid,
        inv.org,
      );
    });
  } else if (a === "member") {
    requireThat(
      manager &&
        u.email &&
        [
          "Developer",
          "Designer",
          "Custom",
          "Viewer",
          ...(owner ? ["Administrator"] : []),
        ].includes(b.role),
    );
    const custom = b.role === "Custom",
      label = custom ? String(b.label || "").trim() : null;
    if (custom)
      requireThat(
        label &&
          label.length <= 40 &&
          ["read", "edit", "organize", "generate", "full"].includes(b.scope),
        "Enter a custom role and select access",
        400,
      );
    let [m] = await q("select id from users where email=$1", email);
    requireThat(m, "Account must register first", 400);
    await q(
      "insert into members(org,uid,role,role_label,allow_ai,allow_manage) values($1,$2,$3,$4,$5,$6) on conflict(org,uid) do update set role=excluded.role,role_label=excluded.role_label,allow_ai=excluded.allow_ai,allow_manage=excluded.allow_manage where members.role not in ('Owner','Administrator')",
      org,
      m.id,
      custom ? (b.scope === "read" ? "Viewer" : "Developer") : b.role,
      label,
      !custom || ["generate", "full"].includes(b.scope),
      !custom || ["organize", "full"].includes(b.scope),
    );
  } else if (a === "remove") {
    requireThat(manager);
    await tx(async (run) => {
      const removed = await run(
        "delete from members where org=$1 and uid=$2 and role<>'Owner' and (role<>'Administrator' or $3) returning uid",
        org,
        b.uid,
        owner,
      );
      if (removed.length) {
        await run("delete from sessions where org=$1 and uid=$2", org, b.uid);
        await run(
          "delete from invitations where org=$1 and email=(select email from users where id=$2)",
          org,
          b.uid,
        );
      }
    });
  } else if (a === "models") {
    requireThat(root);
    const model = (x) => {
      requireThat(
        !x || (typeof x === "string" && /^[a-zA-Z0-9._:/-]{1,100}$/.test(x)),
        "Invalid model",
        400,
      );
      return x || null;
    };
    const budget = Number(b.budget),
      repairs = Number(b.repairs ?? 2),
      seconds = Number(b.seconds ?? 240);
    requireThat(
      Number.isInteger(repairs) &&
        repairs >= 0 &&
        repairs <= 3 &&
        Number.isInteger(seconds) &&
        seconds >= 120 &&
        seconds <= 600,
      "Invalid sandbox limits",
      400,
    );
    requireThat(
      Number.isSafeInteger(budget) && budget > 0 && budget <= 100000000,
      "Invalid token budget",
      400,
    );
    await q(
      "update ai_settings set enabled=$1,standard=$2,advanced=$3,budget=$4,repairs=$5,sandbox_seconds=$6,sandbox_enabled=$7 where id=1",
      b.enabled === "on",
      model(b.standard),
      model(b.advanced),
      budget,
      repairs,
      seconds,
      b.sandbox !== "off",
    );
  } else if (a === "ticket") {
    requireThat(b.body?.trim());
    await q(
      "insert into tickets(org,body) values($1,$2)",
      org,
      b.body.slice(0, 3000),
    );
  } else if (a === "reply") {
    requireThat(root);
    await q("update tickets set response=$1 where id=$2", b.response, b.id);
  } else if (a === "plan") {
    requireThat(root && b.name && Number.isInteger(+b.builds) && +b.builds > 0);
    await q(
      "insert into plans values($1,$2,$3) on conflict(name) do update set builds=$2,price=$3",
      b.name,
      +b.builds,
      b.price || null,
    );
  } else if (a === "suspend") {
    requireThat(root && uid !== b.id);
    await q("update users set disabled=not disabled where id=$1", b.id);
  } else if (a === "subscribe") {
    requireThat(
      owner && stripe && env.PUBLIC_URL && env.STRIPE_WEBHOOK_SECRET && u.email,
      "Billing requires owner sign-in and Stripe configuration",
    );
    let [p] = await q("select price from plans where name=$1", b.name);
    requireThat(p?.price);
    let checkout = await stripe.checkout.sessions.create({
      mode: "subscription",
      customer_email: u.email,
      line_items: [{ price: p.price, quantity: 1 }],
      subscription_data: { metadata: { factoryOrg: org } },
      success_url: env.PUBLIC_URL,
      cancel_url: env.PUBLIC_URL,
    });
    return res.json({ url: checkout.url });
  } else {
    requireThat(role !== "Viewer");
    let project = pid || id();
    if (pid)
      requireThat(
        (
          await q(
            "select 1 from projects where id=$1 and org=$2 and deleted_at is null",
            pid,
            org,
          )
        ).length,
      );
    if (pid && ["rename", "duplicate", "delete"].includes(a)) {
      requireThat(u.allow_manage);
      const title = String(b.title || "").trim();
      if (a === "rename") {
        requireThat(
          title && title.length <= 100,
          "Enter a title of up to 100 characters",
          400,
        );
        await q(
          "update projects set title=$1,updated=now() where id=$2 and org=$3",
          title,
          pid,
          org,
        );
      } else if (a === "delete") {
        requireThat(owner);
        await q(
          "update projects set deleted_at=now() where id=$1 and org=$2",
          pid,
          org,
        );
      } else {
        const copy = id(),
          version = id();
        await tx(async (run) => {
          await run("select id from orgs where id=$1 for update", org);
          const [count] = await run(
            "select count(*)::int n from jobs join projects p on p.id=project where p.org=$1 and created>=date_trunc('month',now())",
            org,
          );
          requireThat(count.n < u.builds, "Monthly build limit reached", 429);
          const [v] = await run(
            "select title,target,source,summary,report from projects p join jobs j on j.project=p.id join versions v on v.id=j.id where p.id=$1 and p.org=$2 and deleted_at is null order by j.created desc limit 1",
            pid,
            org,
          );
          requireThat(v, "Save a version first", 400);
          await run(
            "insert into projects(id,org,title,target) values($1,$2,$3,$4)",
            copy,
            org,
            "Copy of " + v.title,
            v.target,
          );
          await run(
            "insert into jobs(id,project,uid,prompt,status,finished) values($1,$2,$3,'Duplicate project','Checked',now())",
            version,
            copy,
            uid,
          );
          await run(
            "insert into versions values($1,$2,$3,$4)",
            version,
            v.source,
            v.summary,
            v.report,
          );
        });
        return res.json({ project: copy });
      }
      return res.json({ ok: true });
    }
    if (a === "cancel")
      await q(
        "update jobs set status='Cancelled',finished=now() where project=$1 and status in ('Queued','Building')",
        project,
      );
    else if (a === "build") {
      if (b.ai || b.verify) requireThat(u.allow_ai);
      const issue = promptError(originalBrief(b.prompt, b.target));
      requireThat(!issue, issue, 400);
      requireThat(
        !b.source || (typeof b.source === "string" && b.source.length <= 150000),
        "Project source must be text of at most 150,000 characters.",
        400,
      );
      const runChecks = !!(
        u.email &&
        (b.verify === true || b.ai) &&
        (env.VERCEL === "1" || env.VERCEL_OIDC_TOKEN)
      );
      if (b.verify)
        requireThat(
          runChecks,
          "Sign in on the hosted service to run sandbox checks",
        );
      const duplicate = await tx(async (run) => {
        await run("select id from orgs where id=$1 for update", org);
        if (b.requestKey) {
          const [existing] = await run(
            "select project from jobs join projects on projects.id=jobs.project where uid=$1 and request_key=$2 and org=$3",
            uid,
            b.requestKey,
            org,
          );
          if (existing) return existing.project;
        }
        if (pid) {
          const [head] = await run(
            `select
              (select j.id from jobs j join versions v using(id)
               where j.project=$1 order by j.created desc limit 1) as version,
              exists(select 1 from jobs where project=$1 and status in ('Queued','Building')) as active`,
            pid,
          );
          requireThat(!head.active && (b.baseVersion === undefined || b.baseVersion === head.version), conflict, 409);
        }
        if (b.ai)
          requireThat(
            u.email &&
              configured() &&
              (await run("select enabled from ai_settings where id=1"))[0]
                .enabled,
            "Model access unavailable",
          );
        if (runChecks) {
          await run("select id from ai_settings where id=1 for update");
          const [rate] = await run(
            "select count(*)::int n from jobs where run_checks and created>now()-interval '1 hour'",
          );
          requireThat(
            rate.n < Number(env.SANDBOX_HOURLY_LIMIT || 25),
            "Hourly sandbox capacity reached",
            429,
          );
        }
        let [{ n }] = await run(
          "select count(*)::int n from jobs j join projects p on p.id=j.project where org=$1 and j.created>=date_trunc('month',now())",
          org,
        );
        requireThat(n < u.builds, "Monthly build limit reached", 429);
        if (!pid)
          await run(
            "insert into projects(id,org,title,target) values($1,$2,$3,$4)",
            project,
            org,
            originalBrief(b.prompt, b.target).slice(0, 55),
            projectTarget(b.prompt, b.target),
          );
        await run(
          "insert into jobs(id,project,uid,prompt,input,use_ai,request_key,run_checks) values($1,$2,$3,$4,$5,$6,$7,$8)",
          id(),
          project,
          uid,
          b.prompt,
          b.source || null,
          !!(b.ai && u.email && configured()),
          b.requestKey || null,
          runChecks,
        );
        await run("update projects set updated=now() where id=$1", project);
      });
      if (duplicate) return res.json({ project: duplicate });
      if (env.VERCEL) await worker(project);
      return res.json({ project });
    } else requireThat(false);
  }
  res.json({ ok: true });
});
app.get("/api/progress/:key", async (req, res) => {
  requireThat(req.u && /^[a-f0-9-]{36}$/i.test(req.params.key));
  const rows = await q(
    "select l.stage,l.message from jobs j join projects p on p.id=j.project join project_logs l on l.job=j.id where request_key=$1 and j.uid=$2 and p.org=$3 and deleted_at is null order by l.id desc limit 5",
    req.params.key,
    req.u.uid,
    req.u.org,
  );
  res.json(rows);
});
app.get("/api/state", async (req, res) => {
  let u = req.u,
    brand = env.BRAND || "AI App Factory";
  if (!u) return res.json({ brand });
  let o = u.org;
  const [settings] = await q("select * from ai_settings where id=1");
  const [budget] = await q(
    "select coalesce(sum(tokens),0)::int spent from ai_budget where uid=$1 and created>=date_trunc('month',now())",
    u.uid,
  );
  res.json({
    u,
    brand,
    sandbox: !!(
      u.role !== "Viewer" &&
      u.allow_ai &&
      settings.sandbox_enabled &&
      (env.VERCEL === "1" || env.VERCEL_OIDC_TOKEN) &&
      u.email
    ),
    ai:
      u.role !== "Viewer" &&
      u.allow_ai &&
      settings.enabled &&
      !!configured() &&
      !!u.email,
    modelBudget: {
      spent: budget.spent,
      limit: settings.budget || Number(env.AI_MONTHLY_TOKENS || 200000),
    },
    oversight: ["Administrator", "Owner"].includes(u.role)
      ? await q(
          "select j.status,count(*)::int jobs from jobs j join projects p on p.id=j.project where org=$1 group by j.status",
          o,
        )
      : null,
    projects: await q(
      "select p.*,(select j.status from jobs j where j.project=p.id order by j.created desc limit 1) last_status from projects p where p.org=$1 and p.deleted_at is null order by p.updated desc",
      o,
    ),
    members: await q(
      "select uid,email,role,role_label,allow_manage,allow_ai from members join users on users.id=uid where org=$1",
      o,
    ),
    orgs: await q(
      "select org,role,display_name from members join orgs on orgs.id=org where uid=$1",
      u.uid,
    ),
    invites: ["Administrator", "Owner"].includes(u.role)
      ? await q(
          "select email,role,expires from invitations where org=$1 and expires>now()",
          o,
        )
      : [],
    activity: ["Administrator", "Owner"].includes(u.role)
      ? await q(
          "select event,created from audit where org=$1 order by created desc limit 15",
          o,
        )
      : [],
    plans: await q(
      "select name,builds,price is not null purchasable from plans",
    ),
    tickets: u.root
      ? await q("select * from tickets")
      : await q("select * from tickets where org=$1", o),
    stats: await q(
      "select j.id,project,status,j.created,model,tokens from jobs j join projects p on p.id=project left join usage on job=j.id where org=$1 and j.created>=date_trunc('month',now()) order by j.created desc",
      o,
    ),
    admin: u.root
      ? {
          metrics: (
            await q(
              "select (select count(*) from orgs) organizations,(select count(*) from projects) total_projects,(select count(*) from jobs where status='Building' and run_checks) sandbox_jobs,(select count(*) from model_calls where status not in ('OK','Pending') and created>=now()-interval '24 hours') provider_errors_24h,(select count(*) from users) users,(select count(distinct uid) from sessions where expires>now()) active_sessions,(select count(*) from projects where deleted_at is null) projects,(select count(*) from jobs where status='Checked') checked,(select count(*) from jobs where status='Failed') failed,(select count(*) from project_logs where stage='repair') repairs,(select count(*) from project_logs where stage='build failed') build_failures,(select count(*) from project_logs where stage='test failed') test_failures,(select count(*) from project_logs where stage='preview') previews",
            )
          )[0],
          settings: {
            ...settings,
            budget: settings.budget || Number(env.AI_MONTHLY_TOKENS || 200000),
            providerConfigured: !!configured(),
            lastCall:
              (
                await q(
                  "select model,status,created from model_calls order by created desc limit 1",
                )
              )[0] || null,
            sandboxCapacity: Number(env.SANDBOX_HOURLY_LIMIT || 25),
            database: env.DATABASE_URL
              ? "PostgreSQL connected"
              : "Embedded database",
            fallback:
              env.AI_FALLBACK_KEY && env.AI_FALLBACK_URL
                ? env.AI_FALLBACK_MODEL || "default"
                : "off",
            costCap: env.AI_MONTHLY_USD || "unset",
            errors: await q(
              "select status,task,created from model_calls where status not in ('OK','Pending') order by created desc limit 10",
            ),
          },
          totals: await q(
            "select model,count(*)::int tasks,coalesce(sum((tokens->>'total_tokens')::bigint),0)::text tokens,sum((tokens->>'estimated_usd')::numeric)::text estimate from usage group by model",
          ),
          users: await q("select id,email,disabled,created from users"),
          activity: await q("select * from audit order by id desc limit 100"),
          usage: await q("select * from usage order by id desc limit 100"),
          plans: await q("select plan,count(*)::int from orgs group by plan"),
        }
      : null,
  });
});
app.get("/api/project/:id", async (req, res) => {
  let rows = await q(
    "select j.id,j.project,prompt,status,error,j.created,source,summary,report,target,model,tokens,case when j.uid=$3 then j.preview end preview,(select json_agg(l order by l.created) from project_logs l where l.job=j.id) logs from projects p join jobs j on j.project=p.id left join versions v on v.id=j.id left join usage on job=j.id where p.id=$1 and org=$2 and p.deleted_at is null order by j.created",
    req.params.id,
    req.u.org,
    req.u.uid,
  );
  requireThat(rows.length);
  if (req.query.download) {
    let v = rows.find((r) => r.id === req.query.download && r.source);
    requireThat(v);
    return res.attachment("app.zip").send(bundle(v));
  }
  res.json(rows);
});
app.use((e, req, res, next) => {
  console.error(e.code || e.status || e.name);
  res.status(e.status || 400).json({
    error: e.status
      ? e.message
      : e.code === "23505"
        ? "Duplicate account or build already running"
        : "Request failed",
  });
});
async function worker(project = null) {
  try {
    await q(
      "update jobs set status='Failed',error='Worker timeout',finished=now() where status='Building' and started<now()-interval '5 minutes'",
    );
    let [job] = await q(
      "update jobs set status='Building',started=now() where id=(select id from jobs where status='Queued' and ($1::uuid is null or project=$1) order by created limit 1 for update skip locked) returning *",
      project,
    );
    if (job)
      try {
        let [ctx] = await q(
          "select target,email,m.allow_ai,(select source from versions v join jobs j using(id) where project=p.id order by j.created desc limit 1) source from projects p join members m on m.org=p.org join users u on u.id=m.uid where p.id=$1 and p.deleted_at is null and m.uid=$2 and not disabled and role<>'Viewer'",
          job.project,
          job.uid,
        );
        if (!ctx || ((job.use_ai || job.run_checks) && !ctx.allow_ai))
          throw Error("Permission revoked");
        await q(
          "insert into project_logs(job,stage,message) values($1,'generation', $2)",
          job.id,
          job.use_ai ? "AI requested" : "Local",
        );
        const log = async (stage, message) => {
          const [active] = await q(
            "insert into project_logs(job,stage,message) select id,$2,$3 from jobs where id=$1 and status='Building' returning id",
            job.id,
            stage,
            String(message).slice(0, 480),
          );
          if (!active) throw Error("Cancelled");
        };
        const prior =
          ctx.source && job.use_ai
            ? await q(
                "select j.status,left(j.error,140) as error,left(v.summary,160) as summary from jobs j left join versions v on v.id=j.id where j.project=$1 and j.id<>$2 order by j.created desc limit 3",
                job.project,
                job.id,
              )
            : undefined;
        const context = {
          ...job,
          ...ctx,
          prior,
          log,
          deadline: Date.now() + 195000,
        };
        await log(
          "requirements",
          "Analyzing " + ctx.target + " requirements and dependencies",
        );
        let [source, summary] = await generate(context),
          preview = null;
        const [settings] = await q("select * from ai_settings where id=1");
        if (
          job.run_checks &&
          modern(source) &&
          settings.sandbox_enabled &&
          !/^explain\b/i.test(job.prompt)
        ) {
          const { runIsolated } = await import("./core/sandbox.js");
          const result = await verifyJob(
            context,
            source,
            settings,
            log,
            runIsolated,
          );
          source = result.source;
          preview = result.preview;
          summary +=
            " · Sandbox smoke checks passed · " +
            result.repairs +
            " runtime repairs";
        } else
          await log(
            "scope",
            "Source checks only. No isolated server test for this version.",
          );
        let report = check(source);
        await q(
          "insert into project_logs(job,stage,message) values($1,'validation',$2)",
          job.id,
          String(report).slice(0, 500),
        );
        await tx(async (run) => {
          const [access] = await run(
            "select m.allow_ai from members m join projects p on p.org=m.org join users u on u.id=m.uid where m.uid=$1 and p.id=$2 and p.deleted_at is null and m.role<>'Viewer' and not u.disabled for share of m,p,u",
            job.uid,
            job.project,
          );
          if (!access || ((job.use_ai || job.run_checks) && !access.allow_ai))
            throw Error("Permission revoked");
          if (
            (
              await run(
                "update jobs set status='Checked',finished=now(),input=null,preview=$2 where id=$1 and status='Building' returning id",
                job.id,
                preview,
              )
            ).length
          )
            await run(
              "insert into versions values($1,$2,$3,$4)",
              job.id,
              source,
              summary,
              report,
            );
        });
      } catch (e) {
        await q(
          "update jobs set status='Failed',error=$2,finished=now() where id=$1 and status='Building'",
          job.id,
          String(e.message || "Generation failed")
            .replace(
              /(?:Bearer\s+|gsk_|sk-|AIza|postgres(?:ql)?:\/\/)\S+/gi,
              "[redacted]",
            )
            .slice(0, 250),
        );
      }
  } catch (e) {
    console.error(e.code || e.name);
  } finally {
    if (!env.VERCEL) setTimeout(worker, 600);
  }
}
export default app;
if (!env.VERCEL) {
  worker();
  app.listen(env.PORT || 3000, "0.0.0.0", () => console.log("Factory ready"));
}
