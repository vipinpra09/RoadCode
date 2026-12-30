# December 30 audit and production release

These changes start from `f7d0aa731567b631ce88710043fa0d0de1ee93a1`, which was still the head of `origin/main` at review. GitHub `verify` failed on an unused initial assignment in admin analytics. The Cloudflare check on the same commit succeeded. Read-only inspection confirmed that Workers Builds watches `main`, runs `npm run build` from `/`, then runs `npx wrangler deploy`. Preview builds are enabled. The zone Browser Cache TTL is 14,400 seconds and the cache settings phase had no Cache Rules entrypoint. Hyperdrive query caching is already disabled.

[GitHub CI run #186](https://github.com/vipinpra09/RoadCode/actions/runs/52580713494) · [Cloudflare build](https://dash.cloudflare.com/f60b5f22b31b4011d13a7a1f9fbe4172/workers/services/view/roadcode/production/builds/24c499da-6260-4142-94b3-269451673ae4)

## Approval and deployment

Apply the following configuration only after approval. Complete steps 1–3 before merging this branch or running the release workflow.

1. In Cloudflare, open **Workers & Pages → roadcode → Settings → Builds**. Record the build variable names and make sure any build-time secrets are recoverable from the existing secret store before disconnecting the Git repository from this Worker. This removes the independent production trigger and auto-preview path. Remove any remaining deploy hooks or automation with production write access. Keep the existing Worker and its custom domains, cron, Hyperdrive ID and runtime secrets. Record the active version ID and retain a reviewed rollback target. Cloudflare [Workers Builds configuration](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/).
2. In GitHub, protect `main` with PR review and the `verify` check, and restrict workflow changes to trusted maintainers. Under **Settings → Environments**, create `production` with required reviewers, prevent self-review and administrator bypass where available, and restrict deployments to `main`. Add the environment variable `CLOUDFLARE_ACCOUNT_ID` and environment secret `CLOUDFLARE_API_TOKEN`, scoped to the production Cloudflare account and the permissions needed to deploy the Worker. Put the existing **public** Clerk production publishable key in the repository Actions variable `VITE_CLERK_PUBLISHABLE_KEY`. Store Clerk backend credentials, database credentials and other runtime secrets in their existing Worker bindings. GitHub [deployment environments](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments).
3. In the `roadcode.xyz` zone, set **Caching → Configuration → Browser Cache TTL → Respect Existing Headers**. Add a final Cache Rule in **Caching → Cache Rules** with **Cache eligibility → Bypass cache** and this expression. Ensure any equivalent Page Rule or response-header transform lets the Worker directives through. Keep Hyperdrive **Query caching** disabled.

   ```text
   (http.host eq "roadcode.xyz" and (
     lower(http.request.uri.path) eq "/api" or
     starts_with(lower(http.request.uri.path), "/api/") or
     starts_with(lower(http.request.uri.path), "/resources/") or
     starts_with(lower(http.request.uri.path), "/roadmaps/public/") or
     starts_with(lower(http.request.uri.path), "/company-packs/") or
     starts_with(lower(http.request.uri.path), "/study-material/") or
     starts_with(lower(http.request.uri.path), "/notes/") or
     lower(http.request.uri.path) eq "/sitemap.xml"
   ))
   ```

   The rule bypasses ordinary CDN caching for the external paths. The Worker stores eligible anonymous jobs separately under `/.roadcode-cache/v2/jobs` with the original host and full query string. The entry expires after 60 seconds at the serving data center. Hits and misses both send `public, max-age=30, s-maxage=60`. Requests with cookies, authorization, Origin, conditional or range headers, or cache directives skip that cache. The response bypasses storage for cookies, unexpected `Vary` values and errors. Static fingerprinted assets retain their immutable policy. Cloudflare [Browser Cache TTL](https://developers.cloudflare.com/cache/how-to/edge-browser-cache-ttl/) · [Cache Rules settings](https://developers.cloudflare.com/cache/how-to/cache-rules/settings/) · [Workers Cache API](https://developers.cloudflare.com/workers/runtime-apis/cache/).
4. Merge the reviewed branch. Manually dispatch **Actions → CI → Run workflow → main** for the reviewed commit. Verify the run SHA, then approve its `production` job. The deploy job checks that the SHA is still the head of `main`, uses that checkout and downloads the client artifact from the same successful verify job. Wrangler attaches the SHA to the deployment message and preserves dashboard variables with `--keep-vars`. The workflow runs migrations on its disposable PostgreSQL service.
5. After rollout, purge the old dynamic cache entries by URL prefix for `roadcode.xyz/api/`, `roadcode.xyz/roadmaps/public/`, `roadcode.xyz/notes/`, `roadcode.xyz/study-material/`, `roadcode.xyz/company-packs/`, `roadcode.xyz/resources/` and by URL for `https://roadcode.xyz/sitemap.xml`. Check equivalent custom hosts if configured. If prefix purge is unavailable, use an approved zone purge. Previously delivered content can remain in browsers until the original freshness lifetime expires. Updated client API requests bypass old browser cache entries.
6. Verify readiness, allowed and denied CORS origins, unauthenticated protected routes, public list and detail cache headers on repeated requests, and Clerk with an authorized test identity. From one POP, send two identical anonymous jobs GETs with no Cookie, Origin or cache-control request headers. Check `X-Edge-Cache` for MISS then HIT and verify the same Cache-Control on both. Repeat with a different query and with a test cookie to verify isolation. Check a fingerprinted asset still serves its immutable header.

For an emergency rollback, use **Workers & Pages → roadcode → Deployments** and roll back to a previously verified version. Keep the cache bypass rule and Hyperdrive query caching disabled. A version containing the old Worker Cache API allowlist can reintroduce stale reads, so use a verified version without that policy or roll forward with the privacy fix. Worker rollback operates independently of the database. [Cloudflare rollback procedure](https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/).

## Source findings and regression coverage

| Finding | Root cause and changes | Regression coverage |
| --- | --- | --- |
| 1. CI lint | Both analytics branches assign `topPublicRoadmaps` before returning it. Removed the initial value in `server/src/services/admin/analytics.service.ts`. | Existing admin tests, PostgreSQL aggregate assertions and lint. |
| 2. Release gate | Workers Builds deployed independently. `.github/workflows/ci.yml` now requires verification, a same-run artifact, a main SHA match and production-environment approval. `package.json` removes the direct deployment shortcut. | GitHub workflow review and Wrangler dry run. External cutover and a real deployment require approval. |
| 3. Public cache | The old Worker reused URL-keyed stored responses for mutable public content. Removed those routes from Cache API use in `server/src/worker.ts` and set defaults in `server/src/app.ts`. Removed cache overrides from `server/src/routes/{companyPacks,notes,resource,roadmap,seo,youtube}.routes.ts`. The sitemap and generated SEO HTML follow the no-store policy too. Updated `client/src/lib/{api,queryClient}.ts` and the affected public content queries to bypass old HTTP entries and revalidate on return or focus. | `server/tests/workerLatency.test.ts` covers old cache entry bypass, keys, credentials, CORS and errors. `server/tests/postgres/queries.integration.ts` covers access, visibility transitions, moderation, deletion and account cascade. |
| 4. Optimized SQL | Raw SQL selection now depends on adapter capability across `server/src/services/{analytics,companyPacks,leaderboard,notes,resource,roadmap,roadmapAttachment,roadmapCommunity}.service.ts`, `server/src/services/admin/{analytics,ai-monitor,dashboard,roadmaps}.service.ts` and `server/src/middleware/auth.ts`. Roadmap search counts on out-of-range pages now reuse the paginated SQL filters. `server/src/db/prisma.ts` and `server/src/routes/health.routes.ts` expose and consume a shared readiness check so mocks need not advertise SQL capabilities. | `server/tests/postgres/{run.mjs,vitest.config.ts,queries.integration.ts}` applies the migration chain and exercises production query paths with test data. Existing test doubles in `server/tests/{admin.test.ts,auth.test.ts,notesDownloadCount.test.ts,helpers/mockPrisma.ts}` cover the mock paths. |
| 5. Browser and edge TTL | The zone minimum was four hours, while the Worker rewrote a single header only on hits. `server/src/worker.ts` now applies one outgoing jobs policy on hits and misses. The zone adjustment in step 3 is required for production. | Worker HIT/MISS, cache-key, cookie, conditional request and Origin tests. Production POP validation follows deployment. |

Client query changes are in `client/src/components/landing/FeaturedRoadmaps.tsx`, `client/src/components/roadmaps/{DiscoveryRoadmapPreview,RoadmapAttachmentsModal,RoadmapFeedbackModal}.tsx`, and `client/src/pages/{CompanyPacksPage,DashboardPage,ExploreRoadmapsPage,NotesPage,PublicRoadmapChartPage,ResourcesPage,ShareProgressCardPage}.tsx`. The dependency lockfile updates the ESLint transitive `minimatch` dependency to resolve the npm audit advisory.

## Database checks

Run `ROADCODE_TEST_DATABASE_URL=postgresql://roadcode@127.0.0.1:55432/roadcode_test npm run test:postgres` against a disposable PostgreSQL server. The URL must be loopback and point at a database named `roadcode_test`. The test role needs permission to create a database. The runner creates and removes a uniquely named database per execution. It uses the migrations as committed, including the PostgreSQL-only partial and covering indexes.

The Prisma schema validates and its index declarations match the migrated database where Prisma models the index types. Prisma diff reports pre-existing defaults on four `updatedAt` columns and a differing `ON UPDATE` action on the guardian consent foreign key. This release needs no new migration. The existing December 29 index migration uses ordinary index builds, which can block table writes if it must be applied to a populated database. Confirm migration status independently before releasing to an environment whose database has not received that migration.

The integration suite exercises the PostgreSQL driver selected with a Hyperdrive connection string and the Neon HTTP fallback using a local wire-format fixture that forwards queries to PostgreSQL. Production connectivity and the Neon WebSocket fallback require live staging verification. Existing Clerk tests use a mocked provider. Real OTP, OAuth and recovery verification require an authorized Clerk test environment and test identity.

## Verification on the fix branch

- Clean dependency install, ESLint, TypeScript, 158 server tests, 149 client tests, and nine isolated PostgreSQL tests passed. `npm audit` reported zero vulnerabilities after the lockfile update.
- The Cloudflare production build and Wrangler dry run passed.
- The local Worker served the React Explore page and the public catalog endpoints, returned 200 for database readiness, 401 for an anonymous session request, and 403 for a regular test account on the admin endpoint. Allowed CORS origins received their origin header and denied origins did not. Fingerprinted assets retained a one-year immutable TTL.
- Local jobs requests returned MISS then HIT with identical 30-second browser and 60-second shared-cache headers. A synthetic cookie forced a no-store response. The local browser completed legacy sign-up, login, logout and recovery using a disposable fixture account.
