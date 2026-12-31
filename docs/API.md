# ZUNO REST API Documentation (`/api/v1`)

All authenticated endpoints use HTTP-only session cookies (`zuno_session`) paired with CSRF double-submit validation (`zuno_csrf` cookie + `X-CSRF-Token` request header on `POST`, `PUT`, `PATCH`, `DELETE`).

Every response follows the envelope:
```json
{
  "success": true,
  "data": { ... }
}
```
Errors return:
```json
{
  "success": false,
  "error": {
    "code": "ERROR_CODE",
    "message": "Human readable explanation"
  }
}
```

---

## Health
- `GET /health` and `GET /api/v1/health` — Returns service and PostgreSQL connectivity status.

## Authentication (`/api/v1/auth`)
- `POST /auth/register` — Register with `{ username, password, confirmPassword }`. Issues HTTP-only session cookie, CSRF token, and one-time recovery code.
- `POST /auth/login` — Authenticate with `{ username, password }`.
- `POST /auth/logout` — Revokes active session in PostgreSQL and clears cookies (requires auth + CSRF).
- `GET /auth/me` — Returns authenticated user profile and refreshes CSRF token cookie.
- `POST /auth/change-password` — `{ currentPassword, newPassword, confirmNewPassword }`. Revokes all other active sessions.
- `POST /auth/recover` — `{ username, recoveryCode, newPassword, confirmNewPassword }`. Consumes recovery code, rotates a new one, and logs in.

## Roadmaps (`/api/v1/roadmaps`)
- `GET /roadmaps/public` — Public unauthenticated catalog of `PUBLIC` roadmaps with section/topic previews.
- `GET /roadmaps?scope=mine|public&search=&category=&status=&page=1&limit=20` — Paginated roadmap listing with dynamically computed `progress`.
- `POST /roadmaps` — Create manual roadmap.
- `POST /roadmaps/from-graph` — Create a roadmap directly from visual graph nodes (`phase` / `topic`) and directed arrow edges, automatically building normalized `Section` / `Topic` records and `prerequisites`.
- `GET /roadmaps/:id` — Fetch full hierarchy (`sections` -> `topics` -> `resources`) and dynamic `progress`.
- `PUT /roadmaps/:id` — Update roadmap metadata (owner only).
- `PUT /roadmaps/:id/graph` — Update a roadmap's visual arrow graph (`nodes`, `edges`) while preserving matching topics' completion status and study notes (owner only).
- `DELETE /roadmaps/:id` — Delete roadmap (owner only, cascades sections & topics).
- `POST /roadmaps/:id/clone` — Clone a `PUBLIC` roadmap into caller's private workspace.
- `POST /roadmaps/:id/sections` — Add a section to a roadmap.

## Sections (`/api/v1/sections`)
- `PUT /sections/:id` — Update section title, phase label, or description.
- `DELETE /sections/:id` — Delete section (cascades its topics).
- `PATCH /sections/reorder` — `{ roadmapId, sectionIds: string[] }` — Persist drag-and-drop section ordering.
- `POST /sections/:id/topics` — Create a topic inside a section.

## Topics (`/api/v1/topics`)
- `PUT /topics/:id` — Update topic fields, notes, learningObjectives, subtopics, duration, or sectionId.
- `PATCH /topics/:id/status` — `{ status: "NOT_STARTED" | "IN_PROGRESS" | "COMPLETED" | "ON_HOLD" }` — Updates status and manages `startedAt` / `completedAt`.
- `DELETE /topics/:id` — Delete topic.
- `PATCH /topics/reorder` — `{ roadmapId, items: [{ id, sectionId, orderIndex }] }` — Persist drag-and-drop topic ordering.

## Zuno AI (`/api/v1/ai`)
- `GET /ai/status` — Returns whether `GEMINI_API_KEY` is configured, configured `GEMINI_MODEL`, and daily quota limits.
- `POST /ai/generate-roadmap` — Generates a Zod-validated roadmap draft without auto-saving.
- `POST /ai/save-roadmap` — Saves a reviewed/edited generated roadmap atomically.
- `POST /ai/improve-roadmap` — Proposes improvements for an existing roadmap without overwriting it.
- `POST /ai/analyze-progress` — Analyzes real DB progress metrics (`overview`, `activity`, `roadmaps`).
- `POST /ai/create-study-plan` — Generates a schedule draft from pending topics.
- `POST /ai/generate-quiz` — Generates & stores a mixed MCQ / True-False / Short-Answer quiz.
- `GET /ai/quizzes` — Lists user's quizzes and recent attempts.
- `POST /ai/quizzes/:id/submit` — Grades answers, stores `QuizAttempt`, and identifies `weakAreas`.
- `POST /ai/chat` — Conversational AI Learning Mentor with optional `roadmapId` context and persisted message history.
- `GET /ai/conversations`, `GET /ai/conversations/:id`, `DELETE /ai/conversations/:id` — Manage saved mentor conversations.
- `POST /ai/find-resources` — Recommends study resources marked `verified: false` with search hints.

## Study Planner (`/api/v1/study-sessions` & `/api/v1/study-plans`)
- `GET /study-sessions` — List recorded study sessions.
- `POST /study-sessions` — Start a live study session (`completed: false`) or log a completed session (`completed: true`).
- `PATCH /study-sessions/:id/complete` — Finish a live session, record duration/notes, accumulate `topic.actualMinutes`, and optionally mark topic `COMPLETED`.
- `GET /study-plans` — List study plans and scheduled items. Each plan includes an integer `version`.
- `POST /study-plans` — Create a study plan with scheduled items.
- `PUT /study-plans/:id` — Update a plan or a single item. For example, `{ "editItemId": "<item UUID>", "itemTitle": "New title" }` changes only that title; `{ "toggleItemId": "<item UUID>", "toggleCompleted": true }` sets completion. Mark an item missed with `markMissedItemId`, or reschedule it with `rescheduleItemId` and `newScheduledDate`.
- A whole-list replacement (`items`) must include `expectedVersion`, copied from the most recent plan response: `{ "expectedVersion": 4, "items": [...] }`. A missing or stale version returns `409 CONFLICT`; fetch the current plan, reconcile changes, and retry with its version. Each successful update advances `version`. Item operations do not require a version.

## Analytics (`/api/v1/analytics`)
- `GET /analytics/overview` — Real totals, hours, streaks, overall percentage, and recently completed topics.
- `GET /analytics/activity?range=7d|30d|90d|all` — Daily study minutes, topic completions, consistency %, and heatmap levels.
- `GET /analytics/roadmaps` — Per-roadmap progress breakdown.
- `GET /analytics/study-time?range=7d|30d|90d|all` — Weekly, monthly, and category study hour aggregations.

## Resources (`/api/v1/resources`)
- `GET /resources?search=&type=&roadmapId=&topicId=` — List saved resources.
- `POST /resources` — Save a new resource.
- `PUT /resources/:id` — Update resource.
- `DELETE /resources/:id` — Delete resource.

## Settings (`/api/v1/users`)
- `GET /users/preferences` — Fetch user's learning preferences.
- `PUT /users/preferences` — Update daily goal, preferred difficulty, and learning style.
- `PUT /users/username` — Change username (verifies current password + case-insensitive uniqueness).

## External Activity Heatmaps (`/api/v1/integrations`)
- `GET /integrations/activity` — List connected GitHub & LeetCode profiles and their stored heatmaps.
- `POST /integrations/activity/connect` — `{ url }` — Auto-detects GitHub or LeetCode from the pasted profile URL, fetches live contribution heatmap & streaks, and persists it.
- `POST /integrations/activity/:id/sync` — Refreshes a connected profile's heatmap from GitHub or LeetCode.
- `DELETE /integrations/activity/:id` — Disconnects a tracked profile.
