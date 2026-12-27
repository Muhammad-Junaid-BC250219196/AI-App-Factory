# Vercel release

Use the repository root, Node 24, Vite, npm run build and dist. Keep api/index.js and vercel.json together. Clear any dashboard overrides for build and output, especially a bare vite build command that would skip policy.js. Redeploy after changing variables.

Without DATABASE_URL the API returns browserOnly on GET /api/state. Local requests use POST /api/local for generation and POST /api/export for ZIP download. Prompts and source are processed on the server. Guest history is stored in localStorage on this origin only. Download exports before clearing storage, changing domains or enabling PostgreSQL. No account, team, ticket, billing or provider functionality is available in browser mode. The five starter engines support limited prompts.

For account mode set a pooled PostgreSQL DATABASE_URL in Vercel's encrypted project settings. Use separate databases for preview and production. Set PUBLIC_URL to the production HTTPS origin with no trailing slash. Use AI_KEY only if an external model is desired and provider spending controls are set. See README.md for release limitations. In Vercel mode each build request processes its own job before responding. This replaces the local polling loop on serverless hosts. Long jobs still need an external queue for reliable retry.

## Verification

Run npm ci and npm run build. Run npm test for the standalone API. With DATABASE_URL unset, run node check-vercel.js to test the built frontend and guest handler locally. Run node check-vercel.js https://your-production-host to repeat against an accessible deployment in a fresh browser. This checks generation, preview, cart interaction, reload, revision and ZIP contents. The local test does not verify Vercel routing, managed PostgreSQL, or live AI.
