# RoadCode

RoadCode is a full-stack learning platform for exploring computer science roadmaps, tracking progress, finding study material, and using Zuno AI. The TypeScript monorepo combines a React/Vite client, an Express API, shared schemas, Prisma, and PostgreSQL, with a Cloudflare Workers entry point.

## Features

### Explore without an account

- **Public roadmaps** (`/explore`, `/roadmaps/public/:id`): browse and preview learning paths, including a seed catalog of CS and engineering roadmaps. Sign in to clone one into your workspace.
- **Study material and company packs** (`/study-material`, `/company-packs`): browse categorized PDF notes, Excel DSA sheets, and company interview packs. Browsing is public; downloading requires sign-in. The six curated DSA sheets are served by the API, not as public static files.
- **DSA Pattern Visualizer** (`/dsa-visualizer`): step through coding interview patterns with animated stages, synchronized pseudocode, variable state, playback controls, and custom inputs where supported.
- **Tech jobs** (`/jobs`): search aggregated job listings and follow application links. Results are cached in memory for 10 minutes per runtime instance.
- **Study breaks**: play Bamboo Run (`/bamboo-run`) or explore the Three.js Garden with Zuno (`/garden`). Garden supports guests and saves progress in browser local storage, separately for guests and signed-in accounts.
- **Guides and privacy**: the in-app documentation (`/docs`) and privacy notice (`/privacy`) are publicly accessible.

### Learner workspace

- **Roadmaps** (`/roadmaps`): organize phases, topics, subtopics, notes, and resources; reorder sections and topics; and track completion. The visual builder maps graphs to roadmap structure. Roadmaps support community feedback, cloning, sharing, export, and spreadsheet attachments.
- **Document import** (`/roadmaps/import`): turn a text-based PDF or DOCX into an AI-generated roadmap preview for review before saving. Scanned PDFs without extractable text are not supported.
- **Zuno AI** (`/ai`): generate or improve roadmaps, analyze recorded progress, create knowledge tests, chat with a learning mentor, and find resources. The resource finder uses TinyFish when configured; AI-generated fallback recommendations are marked unverified.
- **Analytics and leaderboard** (`/analytics`, `/leaderboard`): review study time, progress, streaks, and activity; connect GitHub or LeetCode profiles for external activity tracking.
- **Learning resources and settings** (`/resources`, `/settings`): manage saved resources, preferences, consent, data export, and privacy requests. Roadmap pages also support YouTube learning and playback tracking.

The `/planner` route currently redirects to `/dashboard`. Study-session and study-plan API routes remain in the codebase, but a standalone planner is not exposed in the current navigation.

### Administration

Users with the `ADMIN` role can access `/admin` to manage users, roadmaps, study material, company packs, resources, AI usage, analytics, security, privacy requests, and platform settings.

## Authentication and security

RoadCode supports legacy username/password accounts and optional Clerk authentication. With Clerk enabled, the app supports email/password, email verification codes, and configured Google/GitHub sign-in, account onboarding, and linking existing accounts. The public Clerk entry form is used when restricted password login is enabled; otherwise the legacy form remains available with Clerk options. Existing legacy password sign-in requires additional Clerk verification when dual authentication is enabled. `RESTRICTED_PASSWORD_LOGIN=true` disables public legacy password registration/login; the restricted admin flow is separate. The checked-in Worker configuration enables Clerk and restricted password login, while `.env.example` leaves Clerk disabled for local development.

RoadCode sessions use HTTP-only cookies and CSRF protection for authenticated state-changing requests, along with trusted-origin checks, security headers, and rate limiting. Legacy passwords and recovery codes use Argon2id when available, with a PBKDF2-SHA256 fallback in runtimes without it. Clerk secrets must remain server-side: never put a secret key in a `VITE_*` variable or commit one to Git.

See the [Clerk setup and rollout guide](docs/CLERK_SETUP_AND_ROLLOUT.md) for configuration and account-linking details. Review the current code and deployment configuration before following its rollout instructions.

## Local development

### Prerequisites

- Node.js 20 or later and npm; CI uses Node.js 22.
- PostgreSQL, local or Neon, for database-backed features.

### Setup

From the repository root:

1. Install dependencies and create a local environment file:

   ```bash
   npm install
   cp .env.example .env
   ```

2. Set `DATABASE_URL` in `.env` to a working PostgreSQL connection string. The example contains a placeholder password. Configure `CLIENT_URL` and `ALLOWED_ORIGINS` if the client uses a different origin. `SESSION_SECRET` must be at least 32 characters in production; replace the example value with a strong secret for any deployed environment.

3. Generate the shared package and Prisma client, then apply the existing migrations:

   ```bash
   npm run build:shared
   npm run prisma:generate
   npm run prisma:migrate
   ```

   `prisma:migrate` runs `prisma migrate deploy` and changes the database identified by `DATABASE_URL`; use a development database.

4. Optionally seed the curated public roadmap catalog or create the initial administrator:

   ```bash
   npm run seed:cs
   npm --workspace=server run admin:bootstrap
   ```

   Both commands write to the database. The seed can replace existing curated roadmap sections, topics, and resources and remove outdated curated entries; review [`seed-cs-roadmaps.ts`](server/prisma/seed-cs-roadmaps.ts) before running it on an existing database. The admin bootstrap prompts for credentials in an interactive terminal and refuses to create another administrator by default if one already exists.

5. Start development servers:

   ```bash
   npm run dev
   ```

   Open `http://localhost:5173`; Vite proxies `/api` and `/health` to the API on port 4000. `npm run dev` builds the shared package once while starting the client and server; rebuild it after changing shared code. `npm run dev:client` starts only the client, but database/API-backed features still need the server and database.

### Optional services

| Configuration | Purpose |
| --- | --- |
| `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_MODELS` | Server-side AI features and document-to-roadmap import. |
| `TINYFISH_API_KEY` | Live search for the AI resource finder. |
| `YOUTUBE_API_KEY` | YouTube Data API integration; playlist loading also has fallbacks. |
| `UPLOADTHING_TOKEN` | Storage for admin-uploaded study material and company packs, and roadmap attachments. |
| `CLERK_AUTH_ENABLED`, `CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` | Enable Clerk on the server. Configure the matching Clerk instance and authorized frontend origins; `CLERK_JWT_KEY`, `CLERK_ISSUER`, `CLERK_AUTHORIZED_PARTIES`, and `CLERK_WEBHOOK_SIGNING_SECRET` provide additional verification and lifecycle options. |
| `VITE_CLERK_AUTH_ENABLED`, `VITE_CLERK_PUBLISHABLE_KEY` | Optional public Vite build-time Clerk configuration; the client can also load public configuration from `/api/v1/auth/config`. Vite environment files belong in `client/`. |

See [`.env.example`](.env.example) for defaults and other limits. Despite their names, `AI_DAILY_REQUEST_LIMIT` and `TINYFISH_USER_LIMIT` currently use a one-hour quota window.

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Build shared code once and start the API and Vite development server. |
| `npm run build` | Build shared, generate Prisma client, compile server, and build client. |
| `npm run lint` | Run ESLint on shared, server, and client source and server tests. |
| `npm test` | Build shared, generate Prisma client, and run server and client Vitest suites. |
| `npm run prisma:generate` | Generate the Prisma client. |
| `npm run prisma:migrate` | Apply existing Prisma migrations to the configured database. |
| `npm run seed:cs` | Seed or update curated public roadmaps. |
| `npm run cf:build` / `npm run cf:dev` | Build for Cloudflare Workers / run Wrangler locally. |
| `npm run cf:deploy` | Build and deploy using Wrangler. |

[CI](.github/workflows/ci.yml) installs dependencies, generates the shared package and Prisma client, then runs lint, tests, and the Cloudflare build. Cloudflare configuration is in [`wrangler.jsonc`](wrangler.jsonc); its explicit `run_worker_first` paths and static-asset handling matter when configuring deep links.

## Repository structure

```text
client/               React, Vite, Tailwind CSS, Three.js, and client tests
server/               Express API, Worker entry, Prisma schema/migrations/seeds, and server tests
shared/               Shared TypeScript types, Zod schemas, and constants
docs/                 API reference and Clerk setup guide
wrangler.jsonc        Cloudflare Worker and static-asset configuration
```

The [API reference](docs/API.md) describes many existing endpoints but predates the current Clerk integration and uses outdated cookie names; consult the routes in `server/src/routes/` for current behavior.

## License

[MIT](LICENSE)
