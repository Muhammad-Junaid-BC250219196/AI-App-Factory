# Core engine v2 · engineering review

**Release state — development branch.** See [baseline audit and implementation plan](CORE-AUDIT.md) and [measured acceptance results](acceptance-results.json). The original README and VERCEL.md describe legacy paths. The following takes precedence for v2.

## Run

Use Node 24, npm and a clean checkout. Run `npm ci`, `npm run build`, `npm start`. Keep this development service private. The build produces the Three.js bundle and script hashes used by the sandbox. A plain Vite build skips those policies. The standalone API starts a worker with an embedded PGlite database by default. DATABASE_URL enables the pg driver. Vercel without DATABASE_URL uses a localStorage workspace and stateless generation. It has no customer accounts, paid model calls or server-side version history. On Vercel with Postgres each build runs in a function with a limited lifetime. This branch has not been validated on that runtime.

Pick a new starter under Templates or enter one of the six briefs in acceptance-results.json. Use Preview to exercise the reviewed interface, Code to select a file, Quality for requirements and signals, History to restore a checkpoint. Use Export to download the selected saved revision. Editing JavaScript changes its hash. The browser will block unapproved scripts and display a missing runtime signal. Never disable that policy to make a preview work. Network calls, account sessions and database writes require a separate application server. The preview deliberately labels its temporary data.

For the six reviewed project exports, inspect the files, then run `npm install`, `npm run build` and `npm start` in a separate test environment. Default port is 4000. Read each archive's README for settings. Set a separate random OWNER_KEY for store administration and the business inbox. MODEL_KEY in the generated assistant belongs to the generated server. AI_KEY belongs to the factory. Keep these separate. Never submit real credentials in a user prompt. Do not run arbitrary downloaded projects on the platform host.

## What changed

- The planner identifies scope, category, complexity, runtime, milestones, requested capabilities and technology conflicts. Rule-based recognition and six domain adapters handle local generation. It cannot infer every feature. Unsupported stacks are reported and unmapped brief fragments are listed for review. The legacy short-brief generators remain available.
- A dependency-ordered graph combines frontend, schema, route, validation and packaging stages. The stages are code modules. They do not represent twelve independently trained agents. V2 snapshots are serialized in the existing versions.source text column, preserving v1 HTML. Keep the snapshot format marker, build policy and package pins compatible during upgrades. Source limits remain around 149 KB per v2 project.
- New authenticated AI projects use an OpenAI-compatible JSON file-patch contract. Selection includes the brief, recent changes, a shared API helper and relevant files. One narrowly scoped syntax repair can follow a failed response. A model output must pass validation before a new version can be saved. Unsupported requirements, missing files and other error classes can still require manual changes. Legacy HTML revisions retain their prior model path and limits.
- migration.sql adds ai_settings, ai_budget, a request idempotency key and indexes without removing records. Back up before rollout and test a migration on a disposable copy first. Monthly token reservations cover v2 model calls, including conservative reservations when usage is unavailable. Budget is measured in tokens, not currency. AI_RATES supports estimates. Provider-side billing caps remain necessary. ROOT_ID can set model names, access and budget. Organization managers see their own aggregate job counts. No new secret storage UI or global administrator permission system is included.
- Browser mode is intended for private evaluation. It uses IP throttling in a single function instance. Distributed throttling, email verification, centralized logs, backups, legal review, abuse controls and an audited release process remain launch requirements.
- Quality awards ten points for validated saved source and ten for a preview readiness signal. It does not score independent builds or production readiness without evidence. The exported fixtures' test results are reported separately. Static checks are limited and cannot establish functional equivalence or security.

## Reproducible verification

| Command | Coverage and boundaries |
|---|---|
| npm test | Node tests for planning, rejection, file edits, controlled model transport and one repair, quotas, access boundaries, job deduplication, export, original authentication and recovery paths. Provider contract tests stub the transport and use an isolated database. |
| npm run studio | Chromium loads the stateless factory, launches all six new previews, edits a CRM lead, saves a source change and checks history. |
| npm run acceptance | Generates each fixed reviewed brief independently, installs dependencies with lifecycle scripts disabled, compiles through esbuild, starts the export in a separate Node process and exercises it in Chromium. EXPORT_FIXTURES optionally selects an output directory for ZIPs. Requires Linux, npm registry access, Chromium and temporary space. |
| npm audit | Factory dependency tree only. Audit each generated project and its locked dependencies separately before release. |

Only the fixed, reviewed local generators are eligible for this harness. It never requests model edits. It restricts Node file access but does not provide safe execution of arbitrary submissions. Chromium runs without its OS sandbox in the test harness. Run the harness on an isolated disposable test machine. Initial testing caught a low-frame-rate race input check and hidden preview status after a checkpoint. Static mesh batching, adaptive rendering, state-based assertions and returning to Preview resolved those failures in the retest.

## Acceptance boundaries

1. Business site has three routable documents, metadata and an SQLite contact inbox. No email delivery is configured.
2. CRM supports account-private sales records, one primary contact per deal, editable stages, dashboards, filtering, search and restart persistence. It does not include shared enterprise teams, separate many-to-many contact management or SSO.
3. Commerce supports owner-created inventory, categories, customer accounts, transactional stock updates, payment-on-delivery checkout and fulfilment. Online payment capture is outside this adapter. The legacy shop retains its separate Stripe route.
4. The AI assistant calls the server-configured chat endpoint and persists responses and usage. Missing-key behavior passed. Live provider success, billing accuracy and conversation continuity after real responses remain unverified.
5. Mobile journal login, navigation, persistence and responsive layouts were exercised in Chromium. Capacitor generated Android and iOS projects. SDK compilation, signatures, mobile origins, device testing and store uploads are pending.
6. Three.js renders a procedural circuit, vehicle, opponent and scenery. Fixed-step arcade dynamics cover steering, acceleration, drag, brake/reverse, slip and boundary contact. The test checks WebGL, speed signs, heading, slip and camera switching. No physical calibration, collision regression suite, guaranteed FPS, full race validation, scene editor, multiplayer, open world, asset importer or native game runtime is claimed.

## Execution boundary and outstanding infrastructure

The API never starts a user-supplied server or executes a model's shell commands. runner/run.js is a separate operator-only Docker smoke-test prototype. Build its dependency image with `docker build -f runner/Dockerfile -t factory-runner:local .` only on an isolated worker. Feed the CLI a validated v2 snapshot JSON on stdin, not a ZIP. It requests no network, no host mount, no capabilities, read-only filesystem, tmpfs, process, CPU, memory and time limits. Do not connect the application process to a Docker socket. This host reports no effective Docker memory, CPU or PID controls, so the runner refused to launch. The successful container path remains unverified and is not connected to a production queue. An HTTP response is not a passing functional test.

Before production, add a hardened execution plane, dependency and secret scanning, retention and recovery, per-project test evidence, targeted runtime repair, device CI and managed deployment approval. Arbitrary React, Next, Vue, Angular, Python frameworks, external database adapters, Flutter, native engines, multiplayer and full custom runtime previews are not delivered here. This release uses HTML/CSS/JavaScript, Express, SQLite, Capacitor and Three.js. The factory itself uses React and PostgreSQL-compatible storage.
