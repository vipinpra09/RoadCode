# ZUNO — AI-Powered Learning Roadmap & Progress Management Platform

> **Your journey. Your progress.**  
> **Learn smarter. Build faster.**

ZUNO is a full-stack personal learning operating system built with React, TypeScript, Tailwind CSS, Express.js, Prisma, PostgreSQL, and server-side Gemini AI integration.

---

## Core Features

- **Username + Password Authentication Only**: No email address, phone number, OTP, or OAuth login required. Passwords and one-time recovery codes are hashed with **Argon2id**. Sessions use HTTP-only cookies, CSRF protection, Helmet headers, and rate limiting.
- **Hierarchical Roadmap Management**: Roadmaps → Sections/Phases → Topics → Subtopics, Notes, & Resources, with `@dnd-kit` drag-and-drop reordering and dynamically derived completion percentages.
- **Zuno AI Workspace (Gemini API)**:
  - **Roadmap Generator** with Zod-validated structured JSON and an editable preview before saving.
  - **Roadmap Improver** proposing upgrades without overwriting existing roadmaps unconfirmed.
  - **Progress Analyst** grounded strictly in real database records.
  - **AI Study Planner** generating schedules from pending topics.
  - **AI Knowledge Tester** with MCQ, True/False, and Short-Answer grading and weak-area detection.
  - **AI Learning Mentor** with persisted conversation history and roadmap context.
  - **AI Resource Finder** with explicit unverified indicators and search hints.
- **Study Planner & Live Timer**: Start/pause/finish live study sessions, log manual hours, and manage daily scheduled plans with missed-session rescheduling.
- **Progress Analytics**: Recharts visualizations for weekly/monthly study hours, topic completion trends, roadmap progress, learning streaks, and an activity heatmap (`7d`, `30d`, `90d`, `all`).
- **Resource Library**: Organize documentation, YouTube videos, courses, articles, GitHub repositories, and books per roadmap or topic.

---

## Project Structure

```
zuno/
├── client/          # React 19 + Vite + TypeScript + Tailwind CSS + Recharts + dnd-kit
├── server/          # Express + TypeScript + Prisma + PostgreSQL + Gemini AI
│   ├── prisma/      # schema.prisma & SQL migrations
│   └── tests/       # Vitest + Supertest integration test suites
├── shared/          # Shared Zod validation schemas & TypeScript contracts
├── docs/API.md      # Full REST API documentation
├── .env.example     # Environment variable template
└── package.json     # Monorepo workspaces & scripts
```

---

## Local Setup

### 1. Prerequisites
- **Node.js** 20+ (tested on Node 26.13)
- **PostgreSQL** 15+ (or a Neon PostgreSQL database)
- **Gemini API Key** (optional for core app; required to execute live Zuno AI features)

### 2. Configure Environment Variables
Copy `.env.example` to `.env` in the repository root and update the values:

```bash
cp .env.example .env
```

Required variables:
- `DATABASE_URL`: PostgreSQL connection string (e.g. `postgresql://postgres:password@localhost:5432/zuno?schema=public`)
- `SESSION_SECRET`: Random secret string (32+ characters in production)
- `CLIENT_URL`: Frontend origin (`http://localhost:5173` locally)
- `GEMINI_API_KEY`: Server-side Gemini API key (never exposed to the client)
- `GEMINI_MODEL`: Defaults to `gemini-2.5-flash`

### 3. Install Dependencies & Initialize Database

```bash
npm install
npm run build:shared
npm run prisma:generate
npm run prisma:migrate
```

### 4. Start Development Servers (Frontend + Backend)

```bash
npm run dev
```

- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:4000/api/v1`
- Health check: `http://localhost:4000/api/v1/health`

---

## Testing & Production Builds

Run the backend integration test suite:
```bash
npm test
```

Build all packages (`shared`, `server`, `client`) for production:
```bash
npm run build
```

---

## Production Deployment

1. **PostgreSQL (Neon)**:
   - Provision a Neon PostgreSQL database and copy its pooled/direct connection string into `DATABASE_URL`.
   - Run `npm run prisma:migrate` against production `DATABASE_URL` to apply `server/prisma/migrations`.
2. **Backend (Render / Railway / Fly.io)**:
   - Build command: `npm install && npm run build:shared && npm --workspace=server run prisma:generate && npm --workspace=server run build`
   - Start command: `npm --workspace=server run start`
   - Set `NODE_ENV=production`, `DATABASE_URL`, `SESSION_SECRET`, `GEMINI_API_KEY`, `GEMINI_MODEL`, and `CLIENT_URL` (your deployed Vercel URL).
3. **Frontend (Vercel)**:
   - Root directory: `client` (or build from monorepo root after `npm run build:shared`).
   - Build command: `npm --workspace=shared run build && npm --workspace=client run build`
   - Output directory: `client/dist`
   - Configure Vercel rewrite/proxy for `/api/*` to your backend service URL (or set up a custom API domain).

---

## Admin Dashboard & First Administrator Setup

The Admin Console (`/admin`) is protected by database-backed `UserRole` (`USER` | `ADMIN`) RBAC and `requireAdmin` middleware. Public registration always assigns `USER` and never exposes administrator creation.

### 1. Apply Database Migrations
```bash
npm run prisma:migrate
npm --workspace=server run prisma:generate
```

### 2. Bootstrap the First Administrator (Trusted Server-Side CLI)
Run one of the following on a trusted server shell with `DATABASE_URL` configured:

- **Create a new initial admin account via environment variables:**
  ```bash
  ADMIN_USERNAME=zuno_admin ADMIN_PASSWORD="YourStrongPassword!1" npm --workspace=server run admin:bootstrap
  ```
- **Or promote an existing registered user:**
  ```bash
  PROMOTE_USERNAME=existing_user npm --workspace=server run admin:bootstrap
  ```
- **Or run interactively in a TTY:**
  ```bash
  npm --workspace=server run admin:bootstrap
  ```

By default, `admin:bootstrap` aborts if an `ADMIN` account already exists to prevent accidental duplicate admin creation (pass `--force` or `ALLOW_ADDITIONAL_ADMIN=true` only when intentionally adding another administrator).


### Curated Roadmap Catalog Seeding

Vercel builds intentionally do not write to the production database. To seed or synchronize the curated Computer Science roadmap catalog, run this command manually from a trusted environment with the intended `DATABASE_URL` configured:

```bash
npm run seed:cs
```

Run it after applying database migrations when initializing a new database, or when you intentionally want to synchronize the curated catalog. Do not run it as part of every deployment build.
