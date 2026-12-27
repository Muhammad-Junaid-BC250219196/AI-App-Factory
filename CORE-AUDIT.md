# Core audit and implementation sequence

Baseline 50d13f7 on GitHub main. The workspace's previous local history differed but its tracked content matched the upstream tree. Upgrade on a separate branch. Preserve existing rows, cookies, Stripe events, OAuth export, roles, old previews and history.

## Findings before implementation

| Area | Evidence and consequence | Priority and change |
|---|---|---|
| 1 Orchestration | server.js worker claims one SQL job, calls generate once and marks Checked. Vercel processes that job inside the request. No module dependencies. | P0 introduce a typed-by-validation build graph with stage errors and persisted artifacts. |
| 2 Routing | engine.js selects a larger model only over 400 characters. Browser mode cannot call a provider. | P1 route by spec complexity, bound context and cost. |
| 3 Instructions | The system explicitly requires one HTML document with inline code and no network. Impossible to request a real service through it. | P0 replace new full-stack generation with file contracts. |
| 4 Planning | No recorded features, scope or tradeoffs. Regex precedence can turn a mobile CRM into a task list or 3D race into three lanes. | P0 plan.js category, stack constraints, feature coverage and explicit gaps. |
| 5 Generation | Five keyword handlers call one function with almost identical styling. Changes are string replacements or full rewrites. | P0 independent domain modules and selective patches. |
| 6 File management | versions.source is text. Browser snapshots duplicate every document in localStorage. No paths, concurrency protection across devices or file hashes. | P0 versioned file map with path and size limits. P2 indexed storage and diff compression. |
| 7 Frontend/backend | Preview blocks scripts outside approved hashes. service.txt is appended at export for two categories. The local checkout cannot contact it in the iframe. | P0 pair each domain client with server contract and explicit preview mode. |
| 8 Database | Factory uses PGlite or pg with startup DDL. Exports use fixed SQLite DDL for booking and orders. No domain migrations. | P0 isolate per-app schema and migrations. P1 external PG migration runner. |
| 9 Dependencies | Vite builds the factory. Exported manifests use semver ranges with no install test in generation. | P1 approved package set, compile independent exports in QA. |
| 10 Execution | No build sandbox. Shared server is unsuitable for generated commands. Docker reports rootless without cgroups. | P0 prohibit arbitrary host execution, use only trusted adapters, isolate untrusted builds on a dedicated resource-controlled runner. |
| 11 Preview | main.jsx srcdoc uses an opaque origin and CSP. Custom JS and form/network access are limited. No lifecycle telemetry. | P0 retain isolation, add reviewed script hashes, readiness and failure events. |
| 12 Repair | parse5 + Acorn check markup and inline syntax. No runtime diagnosis or targeted retries. | P1 narrow fixes followed by validation and regression gates. |
| 13 Tests | test.js covers auth, membership, recovery, booking and three local engines. check-vercel.js covers one cart flow. Neither checks six acceptance projects. | P0 independent acceptance briefs, compile, launch, browser interactions, persistence, negative cases. |
| 14 Export | export.js generates a ZIP, no compilation. Capacitor configuration is not a native build. Original Vercel project previously returned API 404. | P0 per-domain package, build and release instructions. P2 signed builds and managed deployments. |
| 15 Usage | usage stores tokens and optional estimated USD. No provider/task attribution or hard token reservation. | P1 structured usage metadata, per-user budgets, deduplication. |
| 16 Auth | Hashed sessions, scrypt, membership SQL, roles and rate limiting exist. Email ownership unverified. Browser mode has no auth, no server-side quota. | P0 preserve tenant checks and prevent secret leakage. P1 verify email and institute distributed limits. |
| 17 Admin | ROOT_ID controls account suspension, plan mapping and support. Organization admins manage membership. No separate platform admin permissions or provider vault. | P1 cost and failure visibility. P2 scoped operator roles and vault. |
| 18 Customer history | Immutable successful snapshots support restore. Errors stored separately. History returns all sources at once. | P0 backward-compatible decoding. P2 pagination. |
| 19 Chat | One prompt per job, only latest HTML sent. Context lacks decisions and retrieval. | P1 retain spec, file inventory and selected relevant files across edits. |
| 20 Integrations | Stripe subscription and checkout, Google sign-in, speech and AI use separate paths. No provider credentials were found. | P0 verify missing-key behavior, never synthesize provider success. P2 live integration tests, webhook reconciliation, secrets rotation. |

## Sequencing and release gates

1. Add core/plan.js and core/pipeline.js beside engine.js. Version the document within the existing text column. Validate allowed paths and prevent imported source from becoming trusted code.
2. Add domain clients, shared layout, independent Node and SQLite application server modules, migrations, build scripts and deployment instructions in core/. Wire engine.js, api/index.js, server.js, browser-store.js and export.js. Retain legacy route behavior.
3. Add a file workspace in Studio, compile checks, explicit runtime state and separate quality evidence. Keep policy.js and Helmet aligned. Build repairs must touch only a failing file and retain old versions.
4. Add specialized UI and mobile packaging. Use WebGL with Three.js for a separate vehicle simulation. No native Unity or Unreal claims. Require signed native device verification outside this host.
5. Add compact AI file edits, limits, usage reporting and security checks. Keep keys on the server. Production needs an external execution plane with CPU, disk, memory, network and wall-clock enforcement, isolated tenant credentials, managed Postgres, backups and observability.
6. Run baseline tests and acceptance scripts. Record generated, compiled, started, tested and blocked as distinct states. Do not promote to production on partial acceptance.
