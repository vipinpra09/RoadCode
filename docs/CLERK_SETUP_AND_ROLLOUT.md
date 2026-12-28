# RoadCode — Clerk Dual Authentication Setup, Rollout & Rollback Guide

This guide documents how to configure **Clerk** (free tier) for RoadCode's dual authentication architecture on **React/Vite + Express + Prisma + Neon PostgreSQL + Cloudflare Workers**.

> **Security rule:** Never commit `CLERK_SECRET_KEY`, `CLERK_WEBHOOK_SIGNING_SECRET`, or any private key to Git, `VITE_*` variables, logs, screenshots, or documentation.

---

## 1. Architecture Summary

| User Type | Login Path | Result |
| --- | --- | --- |
| **Existing legacy user (first time)** | Username + password → short-lived HttpOnly pre-auth challenge → Clerk verification (Google/GitHub) | Atomically links `User.clerkUserId`, keeps original UUID `User.id`, `passwordHash`, role, and all data |
| **Linked existing user** | Username + password → Clerk verification (must match linked `clerkUserId`) **OR** direct Google/GitHub | Issues normal HttpOnly RoadCode session bound to `clerkUserId` + `clerkSessionId` |
| **New user** | Continue with Google / GitHub → `/sso-callback` → `/onboarding` | Prompts: *link existing account* or *create new account* (username, DPDP consent, age attestation, optional AI consent, `role: USER`, `passwordHash: null`) |
| **Suspended user** | Any path | Rejected with `403 ACCOUNT_SUSPENDED` |

---

## 2. Create Clerk Applications (Free Tier)

Use **two separate Clerk instances** (Development and Production) at [https://dashboard.clerk.com](https://dashboard.clerk.com):

1. Create an application named **RoadCode**.
2. Choose **Google** and **GitHub** under *Social Connections* (Clerk's free plan supports social OAuth; use shared dev credentials in development and create your own OAuth apps for production).
3. Under **Configure → Paths / Redirect URLs**:
   - Sign-in URL: `/login`
   - Sign-up URL: `/register`
   - Allowed redirect URLs (Development):
     - `http://localhost:5173/sso-callback`
     - `http://localhost:5173/verify-clerk`
     - `http://localhost:5173/onboarding`
   - Allowed redirect URLs (Production):
     - `https://roadcode.xyz/sso-callback`
     - `https://roadcode.xyz/verify-clerk`
     - `https://roadcode.xyz/onboarding`
4. **Custom Domain (Production):**
   - Add `clerk.roadcode.xyz` in Clerk Dashboard → *Domains* and configure the CNAME DNS records in Cloudflare (DNS-only / gray cloud as instructed by Clerk).
5. **Webhooks (Optional, recommended for instant session revocation):**
   - Endpoint URL: `https://roadcode.xyz/api/v1/auth/clerk/webhook`
   - Subscribe to events: `session.revoked`, `session.ended`, `session.removed`, `user.deleted`
   - Copy the **Signing Secret** (`whsec_...`) into `CLERK_WEBHOOK_SIGNING_SECRET` as a Cloudflare Worker secret.

---

## 3. Environment Variables & Cloudflare Worker Secrets

### Local Development (`.env` / `client/.env.local`)

```bash
# Backend (.env)
CLERK_AUTH_ENABLED="true"
CLERK_PUBLISHABLE_KEY="pk_test_..."
CLERK_SECRET_KEY="sk_test_..."
CLERK_ISSUER="https://<your-dev-instance>.clerk.accounts.dev"
CLERK_AUTHORIZED_PARTIES="http://localhost:5173"
CLERK_WEBHOOK_SIGNING_SECRET="whsec_..." # optional in dev

# Frontend (client/.env.local — public key only!)
VITE_CLERK_AUTH_ENABLED="true"
VITE_CLERK_PUBLISHABLE_KEY="pk_test_..."
```

### Production (Cloudflare Workers)

Set **secrets** via Wrangler (never in `wrangler.jsonc` `vars`):

```bash
npx wrangler secret put CLERK_PUBLISHABLE_KEY
npx wrangler secret put CLERK_SECRET_KEY
npx wrangler secret put CLERK_JWT_KEY                 # optional PEM key for networkless JWT verify
npx wrangler secret put CLERK_WEBHOOK_SIGNING_SECRET
```

Set **non-secret vars** in `wrangler.jsonc` (only when ready to cut over):

```jsonc
"CLERK_AUTH_ENABLED": "true",
"CLERK_ISSUER": "https://clerk.roadcode.xyz",
"CLERK_AUTHORIZED_PARTIES": "https://roadcode.xyz,https://roadcode.zunoweb.workers.dev"
```

And build `client/` with:

```bash
VITE_CLERK_AUTH_ENABLED=true VITE_CLERK_PUBLISHABLE_KEY=pk_live_... npm run cf:build
```

---

## 4. Database Migration (Non-Destructive)

The migration [`server/prisma/migrations/20261228150000_clerk_dual_auth/migration.sql`](../server/prisma/migrations/20261228150000_clerk_dual_auth/migration.sql):
- Makes `User.passwordHash` nullable (preserving every existing hash)
- Adds nullable unique `User.clerkUserId`, `User.authProvider` (`DEFAULT 'LEGACY'`), `User.clerkLinkedAt`
- Adds `Session.clerkUserId`, `Session.clerkSessionId`, `Session.authMethod` (`DEFAULT 'LEGACY'`)
- Creates `AuthChallenge`, `ClerkWebhookEvent`, and `SecurityAuditEvent` tables

Test on a **Neon branch** first before running against production:

```bash
# On staging/branch DATABASE_URL:
npm --workspace=server run prisma:migrate
```

**Do NOT run on production until explicitly approved.**

---

## 5. Phased Rollout Plan

1. **Stage 0 (Flag Off — Safe Deploy):** Deploy code + migration with `CLERK_AUTH_ENABLED="false"` and `VITE_CLERK_AUTH_ENABLED="false"`. Verify existing login, dashboards, notes, AI, and admin routes continue working identically.
2. **Stage 1 (Staging / Neon Branch):** Enable flags with Clerk **Development** instance (`pk_test_`, `sk_test_`). Test:
   - Existing user password → `/verify-clerk` → Google/GitHub → linked UUID preserved
   - Repeat login with wrong Clerk identity → rejected
   - New OAuth user → `/onboarding` → DPDP consent → `USER` role
   - Unmapped OAuth user → link existing account
   - Webhook `session.revoked` revokes local RoadCode session
3. **Stage 2 (Production Enable):** Configure `clerk.roadcode.xyz` DNS, add production secrets via `wrangler secret put`, rebuild client with `VITE_CLERK_AUTH_ENABLED=true`, and flip `CLERK_AUTH_ENABLED="true"`.
4. **Monitor:** Watch Cloudflare Worker logs, `/api/v1/health/ready`, and `SecurityAuditEvent` counts (`CLERK_ACCOUNT_LINKED`, `CLERK_LINK_MISMATCH`, `LEGACY_CHALLENGE_FAILED`).

---

## 6. Rollback Plan

- **Immediate Auth Rollback (< 1 minute):** Set `CLERK_AUTH_ENABLED="false"` and rebuild client with `VITE_CLERK_AUTH_ENABLED="false"`. All legacy accounts with a `passwordHash` immediately resume normal username/password login with zero data loss.
- **Database Safety:** The migration is strictly additive and non-destructive; you do **not** need to drop columns or tables during rollback.
- **OAuth-only Accounts:** Any users created exclusively via Clerk OAuth during rollout retain all data safely and will resume access as soon as Clerk is re-enabled.
