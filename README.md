# AI App Factory · engineering handoff

[Current setup, onboarding, security and recovery guide](OPERATIONS.md)

[Phase 4 audit, generation workflow and verification](PHASE4.md)

[Phase 3 sandbox, automated repair and verification guide](PHASE3.md)

[Phase 2 audit, activation and verification](PHASE2.md) supersedes earlier provider and database setup notes.

[Portable single-file edition](PORTABLE.md) · Build with `npm run portable`.

**Core engine v2** — Start with [the upgrade guide](CORE-RELEASE.md), [audit](CORE-AUDIT.md) and [acceptance report](acceptance-results.json). The instructions below document the original engine and remain relevant for legacy projects.

**Development build. Do not open public registration or accept live payments.** The local workflow is functional. Arbitrary full-stack development, distributed execution, native release builds and store publishing remain unfinished. See REQUIREMENTS.md for the itemized scope and PLAN.md for sequencing.

## Run and review

Use Node 24 and npm. Run `npm ci`, `npm run build`, then `npm start`. Visit localhost on port 3000. For local configuration copy .env.example to .env, restrict its permissions and use `node --env-file=.env server.js` instead of npm start. The server binds all interfaces. Keep access private. Run `npm test` after building, with Chromium at /usr/bin/chromium or CHROME pointing to the executable. Tests create temporary databases and use ports 3312–3314. They only exercise trusted fixtures. The Chromium test launches without its OS sandbox and must run on an isolated test machine.

1. Select a starter, review the request, then use the arrow. Local mode recognizes a limited vocabulary and produces a starting implementation. It can ignore details in a broader request. Starter art illustrates categories and does not depict generated output.
2. Try “Change color to orange”, “Add a revenue chart”, “Add Google login” or “Undo”. To import a single HTML file, attach it and submit as its own revision. Use Code and Save version for manual changes. Use History to restore an earlier snapshot as a new revision. The responsive editor writes CSS into the HTML head. Inspect source before saving.
3. Export downloads an authenticated ZIP for the selected saved version. Unsaved edits are excluded. Each export has independent HTML, Node service, configuration, checks, release metadata and instructions. Run it on a separate origin with separate credentials after reviewing all files. Preview intentionally disables arbitrary JavaScript and network requests. Run the export for OAuth, databases, checkout and custom scripts.
4. Register from Guest before leaving the session. Signing into another account loses the guest workspace. To grant team access, register both accounts first, add the registered address under Team, then switch workspaces on the recipient account. Email ownership is **not verified**. Only add accounts whose identities you have independently checked. An owner can invite administrators. Developers and designers currently have equal editing rights. Viewers can read and export.
5. To configure the platform operator, register privately, obtain the account UUID under Account, independently verify it and set ROOT_ID on the server, then restart. This grants global account suspension, plan limits and Stripe price mapping, support replies, organization counts by plan, recent usage and audit data. It does not grant project source access. BRAND controls the product name.

## Architecture and schema

Vite bundles React and Inter. Express serves the built assets and a JSON API. PostgreSQL runs embedded via PGlite in ./data for a single process by default. Set DATABASE_URL to use a separate PostgreSQL service through pg. The external PostgreSQL path has not been exercised. Configure verified TLS and least privilege there. migration.sql is applied idempotently on startup. Use explicit versioned deployment migrations before scaling.

| Tables | Main relationships and purpose |
|---|---|
| users, sessions | UUID accounts, optional guest credentials, unique email, suspension. Hashed expiring session token links account and selected organization. |
| orgs, members, plans | Plan and Stripe subscription belong to an organization. Membership keys combine organization and user with role validation. Plans store monthly attempts and a Stripe price reference. Free initially permits 30 attempts. |
| projects, jobs | Organization owns project. Each prompt creates a job linked to author and project, with state, timestamps, optional uploaded source and provider opt-in. A partial unique index limits a project to one active job. |
| versions, usage | A successful static check creates a full single-file snapshot keyed by job. Model calls can produce token and estimated cost records. The ordered jobs form one conversation per project. |
| tickets, audit | Organization tickets have one response field. Audit rows record actor, workspace, action and time, including attempts. This is not a tamper-proof event log. |

### Orchestration and costs

The server reserves quota in a transaction. A polling worker claims queued jobs with row locking, rechecks membership, loads the latest snapshot, routes to a manual edit, deterministic transformer, local engine or one model call, then validates HTML and parses inline JavaScript. A successful transaction commits the version. Failure preserves prior versions. Stale jobs fail after three minutes. Cancellation suppresses commit but cannot reverse a provider charge. Jobs persist across reloads. The worker shares the API process and never executes submitted code. No shell or autonomous terminal access is provided.

The specialist functions are deterministic handlers, not independent LLM agents. No planning swarm, automatic repair loop, long-term semantic memory or autonomous deployment is present. For arbitrary single-page HTML generation, configure AI_KEY and optionally AI_URL (HTTPS OpenAI-compatible base), AI_MODEL, AI_ADVANCED and AI_CHAR_LIMIT. Register and switch Local to AI in the composer. Prompts over 400 characters use the advanced model if configured. Context contains the current source, target and request. One call is capped at 8,000 completion tokens. Configure AI_RATES as JSON keyed by model with numeric input, cached and output USD rates per million tokens. Missing rates mean unavailable cost. Usage estimates exclude failed calls, infrastructure and non-token charges. No paid model calls were made during local tests. Set an external hard spend limit before enabling AI.

### API quick reference

Use same-origin JSON POST with the session cookie. GET /api/state returns user, memberships, projects, plans, tickets and monthly usage. POST /api/guest with {} creates a workspace. POST /api/register or /api/login takes email and password. POST /api/logout clears the current session. POST /api/switch accepts org. POST /api/member takes email and role. POST /api/remove takes uid. POST /api/build takes prompt, target, optional source and ai. POST /api/build/:project creates a revision. POST /api/cancel/:project stops commit. GET /api/project/:project returns history. Add ?download=VERSION_UUID for ZIP. POST /api/ticket takes body. Operator endpoints include /api/reply, /api/plan and /api/suspend. POST /api/subscribe accepts a plan name. POST /webhook requires a Stripe signature.

### Credentials and integrations

- Platform subscriptions require STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, PUBLIC_URL (exact origin), and recurring Stripe price IDs assigned through Admin. Subscribe to customer.subscription.created, updated and deleted. Test mode only until replay handling, reconciliation, duplicate checkout protection, invoices, cancellation and entitlement changes are verified.
- Exported shops use their own Stripe keys and checkout.session.completed endpoint. ADMIN_KEY protects the operations data endpoint. The sample catalog is fixed. Booking stores accounts and appointment slots in SQLite, with server-local times and no reminders. Admin access uses a shared bearer key. Generated Google login requires GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET and an HTTPS PUBLIC_URL with /auth/google/callback registered. It creates a separate session and does not link existing accounts.
- Mobile exports include Capacitor dependencies and app ID configuration. Install platform tools and generate native projects as described in the ZIP. Native API origins, CORS, signing keys, provisioning, APNs/FCM, store accounts, screenshots and privacy metadata are outstanding. No binary was produced. No cloud hosting, Git provider, email, monitoring or store credentials were used. Adding credentials alone cannot implement missing connectors.

## Security and launch gates

Passwords use salted scrypt. Session cookies use HttpOnly, SameSite=Lax and seven-day expiration. Set SECURE_COOKIE=1 behind HTTPS. JSON and origin checks, rate limits, parameterized queries, membership checks and Helmet headers provide initial defenses. The opaque-origin preview uses sandboxed srcdoc, a restrictive resource policy and a server hash list for the bundled engine scripts. Imported HTML and styles can still consume browser resources. This is not a resource-limited build sandbox. Do not enable arbitrary execution, install generated dependencies on the host, or serve exports on the platform origin.

Before launch, complete all of the following.

- [ ] Verify email, add MFA and account recovery, support secure guest migration and cleanup, enforce per-user and per-tenant quotas, audit session revocation and add project permissions. Do not use DISABLE_GUEST yet because sign-in currently starts with a guest session.
- [ ] Add an encrypted secret store, instrumented redaction, data export and deletion, retention limits, terms, consent and privacy review. Never paste secrets into prompts. Prompts, code and tickets persist in plaintext at the application layer.
- [ ] Separate queue workers, implement per-job CPU, memory, time, disk and network isolation, dependency controls, output scanning and independent security review. Add retry, observability, pagination and load tests.
- [ ] Test managed PostgreSQL with multiple workers, implement database-side isolation as defense in depth and rehearse encrypted backup recovery. For local backup stop the app before copying the entire data directory. Restore to a separate DATA_DIR and verify organization counts, login and snapshots before switching.
- [ ] Validate subscription events, provider costs, OAuth, checkout, speech and notification delivery against test services. Add production support procedures, abuse response and monitoring. Keep gambling simulation virtual-only. No monetary wagering, cash-out or compliance approval workflow is supplied.
- [ ] Verify each acceptance workflow below on supported devices, exercise disaster recovery and rollback, complete accessibility and penetration reviews, then approve release separately.

## Validation and deployment

TESTS.txt records the actual Node test run. AUDIT.txt records npm audit for the platform dependency tree only. Vite built successfully with nonfatal Lucide module directive warnings. No public deployment, production data migration, signing or store submission occurred.

| Acceptance workflow | Evidence and limits |
|---|---|
| Ecommerce | Chromium added an item and checked the subtotal. Export includes SQLite orders, admin view and Stripe routes. Live checkout, payment fulfillment and deployment unverified. |
| Appointment booking | Generated Capacitor config, started exported server, booked a slot and rejected a duplicate. Native builds, notifications and device tests pending. |
| Offline racing | Started race in Chromium and observed level display. Code includes car selection, obstacle collision, score, increasing speed and synthesized effects. Offline device play, sound and frame performance unverified. |
| Voice revision | Browser speech controls and editable chart transform implemented. No microphone exercise. Chart uses manual data and its inline handlers require export. |
| Google login | Added to existing shop, started exported server, checked missing configuration and invalid callback denials. Real Google sign-in and account linking unverified. |
| Virtual slots | Chromium spun once and observed balance history. Session-only virtual currency. No cash or prize redemption. Audio and distribution unverified. |
