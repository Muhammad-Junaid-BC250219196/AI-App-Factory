# Phase 4 verification journal

## 1. Audit and rollback

GitHub HEAD and local baseline 61bf352 match. Local branch checkpoint/phase4-baseline preserves this state. Checked a clean archive separately from the preliminary repair diagnostics. Vite build and 21 tests passed. Production GET / returned 200 and /api/health reported PostgreSQL and configured-unverified AI. Vercel variable names include GROQ_API_KEY and DATABASE_URL. Presence does not verify inference or owner permissions.

* This is Vite and React with Express on Vercel, not a Next.js project. main.jsx and ProjectPanel.jsx handle chat, files, preview, history and administration. api/index.js dispatches to server.js. migration.sql and db.js store accounts, memberships, versions, jobs, usage, session hashes and logs. Local mode uses PGlite. Existing integration tests check access revocation, viewer restrictions, restoration and deduplication. Fixed roles lack arbitrary permissions. Team members are scoped by organization. ROOT_ID needs explicit owner configuration.
* engine.js and core/pipeline.js create versioned source bundles. provider.js selects files and calls remote models. Phase 3 evidence shows repeated 400 from records, provider 429 and a registration form that remained visible. Source syntax checks miss these failures. Runtime diagnostics previously assigned every failed browser API request to the client. A registration timeout could mask the preceding API error. Discarded draft payloads were not recoverable from the report, so the underlying field mismatch cannot be assumed.
* Generating both halves of a shared API independently duplicates auth logic and consumes quota. Generic revision context can omit server contracts. Local adapters have reviewed examples but coverage does not imply reliable custom generation. The racing compatibility copy preserves previous hashes. Legacy single-file and portable modes have different security and persistence guarantees.
* core/sandbox.js installs pinned dependencies in a temporary VM and denies outbound traffic before executing submitted files. Short-lived links are bearer capabilities. Never use live data in previews. Generated SQLite is ephemeral, independent of the factory database. export.js provides source archives. Hosting requires persistent disk for generated SQLite. No native release signing or arbitrary framework runner was verified.
* Synchronous jobs, the 240s function ceiling, instance-local throttling, free inference quotas and one new VM per retry limit scale. Provider health, permanent generated deployments, cross-tenant resource provisioning and platform-wide security certification remain unverified. Keep credentials server-side and avoid logging provider response bodies.

## 2. Reliable generation

The module compiler accepts one small Groq JSON plan, normalizes labels and builds a consistent pair of client and server contracts. This path uses reviewed modules with model-supplied titles, states, domain labels, accent and sample catalog. It does not synthesize every line. Other requests retain the general generator. Workspace SQLite tables are spaces, access_list and records. Membership checks scope all record reads and writes. Owners can grant Editor or Viewer to registered accounts. Records have a common structure and reports cover the latest 1,000. Commerce retains server-calculated totals, stock checks and delivery payments. OWNER_KEY is server configuration for the merchant. No live payments. The VM now retains the first API error and method. Repeated client 400/404/422 diagnostics can switch the next bounded repair to the route implementation.

Build and 22 automated checks passed. The first local test harness used a mismatched package, then failed on an asynchronous page switch and an invalid GET body. Corrected the harness and ran all three again. node module-test.js passed, including actual Chromium registration, CRUD and two-user role checks, store fulfilment and stock. Production app-builder-igsenn4k0 returned READY. Live Custom AI runs used Groq gpt-oss-20b. Store used 336 tokens and passed details, cart, registration, delivery checkout, history and ZIP. Project manager used 331 and passed registration, projects, tasks, search, report and ZIP. A second-account test demonstrated 401, 403, grant, revoke, logout and login. Earlier raw provider responses are unavailable. The previous 429 is documented in Phase 3. No quota bypass was used.
CRM used 355 tokens. The live iframe saved contacts, leads, companies, deals, activities and tasks. Search, reports, ZIP download, sign out, source equality after login and preview restart passed. The second account access suite also passed on this CRM.

## 3. Incremental changes

On the live stage 2 CRM, Help changed only src/app.js and opened after the sandbox rebuild. The earlier control failure remains in the Phase 3 report. Added compact prior job context scoped by project. Simple record module additions now change matching client and server model declarations together. Divergence and duplicates reject the edit. Two targeted tests passed for context selection and atomic updates. Custom field relationships and arbitrary module types still need manual review.

## 4. Provider limits

core/limits.js separates hard quota responses from retryable rate limits, supports numeric/date Retry-After and backs off on temporary failures. No automatic purchase or extra provider credentials. An isolated fallback test initially inherited missing setup from a different test. After giving it explicit offline configuration, both fallback and delay tests passed. These are contract tests. No live alternate provider claim.

## 5. Team permissions

Added role_label, allow_ai and allow_manage to members without changing existing grants. A custom grant names an access profile for a specific member. These are not centrally managed reusable role objects. Owners and Administrators can assign scoped profiles. Editor permissions and session membership are rechecked at job completion. The build and 8 integration tests passed with a custom editor denied rename, AI and membership changes and a coordinator allowed rename. Separate disposable PostgreSQL passed registration, restoration, isolation, recovery and revocation.

## 6. VM checks

The disposable VM now runs a two-user isolation and revocation test for compiled record workspaces. Its helper passed on both locally built CRM and SaaS outputs. Browser and API errors remain bounded. No TypeScript or native runner is installed.

## 7. Workspace

Added platform filter, latest job status, schema and API details and Home attachment support for an extracted factory.json snapshot. Build passed. Existing editor, voice dictation, preview, search, saved versions and theme controls retained. Dictation requires browser support. Platform categories are not arbitrary tags.

## 8. Export

ZIP snapshot and secret-pattern test passed. New multi-file ZIPs include factory.json, .env.example, .gitignore and DEPLOY.md. Home accepts an extracted snapshot, not arbitrary archives. The test compared all files and validated restored source. The snapshot carries project instructions and should be private. Runtime data and sessions are excluded. Pattern checks cannot identify every possible secret. Node and SQLite apps require persistent hosting. No generated app was automatically published.

## 9. Administration

Added organization and total project counts, running sandbox job count, daily provider failures, latest model call and monthly remaining builds. These are observed calls, not a synthetic availability claim. Build and disposable PostgreSQL tests passed. No live owner was granted root access. Existing plan and token limits remain active, no billing setup changes.

## 10. Final acceptance and operation

Production https://app-builder-two-drab.vercel.app/ on the existing app-builder project. Vercel release app-builder-r387g20dg reported READY. The root returned 200 and health reported postgres. The provider health label is deliberately configured-unverified until measured by actual calls. No payment provider was activated or card added. Tests created synthetic accounts, projects and temporary preview data. No production records were removed.

Use an account, switch Local to Custom AI and request a CRM with contacts and leads, a SaaS manager with projects and tasks, or an ecommerce store with sample products. In a private generated app use the registration selector to create separate sandbox credentials. Use sample data only. Open Quality for schema, endpoints, plan and log output. A sandbox expires after a few minutes. Build again for a fresh preview with a fresh database. The factory account stores source versions, not records from the temporary app. Export and run on a persistent host for durable generated app data. The factory.json snapshot inside a new multi-file export can be attached on Home.

| Verification | Evidence |
|---|---|
| Baseline and final | 21 baseline, 25 final checks passed. Build succeeded and npm audit reported no known vulnerabilities. |
| Platform and database | Registration, authentication, tenant denial, custom permissions, revocation, job deduplication, recovery, API errors, restore, rename and copy tested with local HTTP tests and a separate PostgreSQL database. |
| Browser and fixtures | All six Studio previews and six fixed export builds passed. Checks include mobile web width, creation of Capacitor Android and iOS folders, game camera, controls and fence collision. No native binaries or app store publishing. |
| CRM | Live model planned the final CRM in 344 tokens. All six entity lists saved data. Real registration, workspace membership denial, viewer denial, editor grant, removal, logout and login succeeded. Search, reports and ZIP passed. |
| Modification | Sign-out and sign-in restored identical source. A 205-token AI revision added Tickets. Only routes.js and src/app.js changed. The VM rebuilt and reran checks. A ticket saved and Contacts remained accessible. History restored the original source exactly. Restoration itself ran static validation. |
| Import | Another session imported factory.json from the final CRM ZIP. The source matched exactly. The schema view and GET /api/spaces listing opened. |
| SaaS | Final live plan used 368 tokens. Browser registration, project and task writes, search, report and ZIP passed. Two-account API checks passed including Viewer denial, role grant, removal and session revocation. |
| Commerce | Final live plan used 426 tokens. Product details, cart, registration, delivery checkout, saved order history and download passed. Merchant and inventory changes were verified on the compiled local fixture. No live funds. |
| Repair | A deliberate syntax error on the local CRM starter was caught at src/app.js line 155. A live 3,542-token repair replaced that file only. VM compile, SQLite auth, browser registration, navigation and export passed. |
| General AI | One structured planning request for each module app. The compiler owns the shared contracts. The general free-form generator, alternate models and network integrations have different limits. |

### Configuration and remaining scope

Set DATABASE_URL for PostgreSQL and GROQ_API_KEY for the tested AI path. AI_KEY, AI_URL and AI_MODEL configure an alternative. AI_FALLBACK_KEY and AI_FALLBACK_URL must both be provided for a second provider. AI_FALLBACK_MODEL, AI_MONTHLY_TOKENS, AI_MONTHLY_USD and AI_RATES are optional settings. Hosted sandboxes require Vercel Sandbox access and deployment OIDC. SANDBOX_HOURLY_LIMIT defaults to 25 requested jobs, excluding extra repair VMs. Use ROOT_ID only for the verified owner's user UUID. The three additive member columns migrate on startup unless DB_AUTO_MIGRATE=0, in which case run node migrate.js before rollout. The prior app version tolerates the extra columns. To roll back a release, redeploy commit 61bf352 without dropping data. Earlier code does not enforce the new custom grants, so review those accounts before rollback.

The CRM and project manager use common record fields, no relational deal-to-company workflow or task dependency graph. The generated store uses delivery orders, no card checkout. Merchant operations require a long random OWNER_KEY on the host. Generated SQLite deployments need persistent disk. No automatic customer publishing to Vercel, separate persistent per-customer database provisioning, native Expo or React Native build pipeline, TypeScript runner, Godot, Unity, multiplayer infrastructure or production security certification. Urdu and Roman Urdu interpretation has limited routing and has not had full acceptance testing. Provider quotas and preview expiry remain real constraints. Arbitrary feature edits are not guaranteed. Live root controls, large-scale concurrency, voice input and external billing were not exercised.

### Reproduction

Run npm ci, npm run build, npm test, node module-test.js, npm run studio and npm run acceptance with Chromium available. The module and acceptance harnesses execute only reviewed fixture inputs. For an isolated disposable PostgreSQL environment use TEST_DATABASE=1 node postgres-test.js. Live tests require RUN_LIVE_QA=1 node phase3-ui.js followed by the HTTPS base URL and crm, saas, commerce or control. Use QA_RECORDS=1 for Tickets and restore, or QA_REPAIR_ONLY=1 for the isolated control. These tests consume quota. Never publish a QA_KEEP_LINK output.
