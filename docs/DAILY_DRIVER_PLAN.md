# Second Brain → daily driver: agent-executable plan

> **Finished.** Tasks T1 to T15 were merged in [#18](https://github.com/VPK570/SecondBrain/pull/18). This page is kept for reference, because commit messages mention the task numbers. For what comes next, see the [roadmap](ROADMAP.md).

Stack: Next.js 14 App Router, Supabase (Postgres + RLS + Auth), SWR, Tailwind, PWA via `@ducanh2912/next-pwa`, deployed on Vercel. AI: Gemini (`GEMINI_API_KEY` already in `.env.example`).

## Rules for every agent (paste this into each task)
- One task = one branch (`feat/<task-id>-short-name`) = one PR to `main`. Never push to `main` directly.
- Before finishing: `npm run lint`, `npx tsc --noEmit`, `npm run test`, `npm run build` must all pass.
- Every DB change is a new numbered file in `docs/migrations/` (next is `010_...sql`), idempotent (`if not exists`), with RLS enabled and a `user_id = auth.uid()` policy. Never edit old migrations.
- Every Supabase call must check `error` AND null data (past bugs: RLS silently blocking writes). Surface failures to the user, never swallow them.
- Secrets/API keys only in server code (`src/app/api/**`, server components). Never `NEXT_PUBLIC_` an AI key.
- Add unit tests (Vitest, `*.test.ts` next to the file) for any pure logic; keep existing tests green.
- Don't touch files outside the task's listed scope without saying why in the PR description.
- PR description: what changed, migration to run (if any), how to test manually on phone.

## Parallelism map
- Wave 1 (parallel, no deps): T1, T2, T3, T4
- Wave 2 (after T1): T5, T6, T7, T8
- Wave 3 (after T5 + T6): T9, T10, T11
- Wave 4: T12 calendar, T13 daily brief, T14 push, T15 offline capture
- Apply each PR's migration in Supabase SQL Editor BEFORE merging (Vercel deploys on merge).

---

## Wave 1 — Reliability foundation

### T1 · Shared mutation helper + toast
- Scope: new `src/lib/mutate.ts`, new `src/components/shared/Toast.tsx` (+ provider in `src/app/(dashboard)/layout.tsx`).
- Build `runMutation({ optimistic, request, rollback, successMsg })`: applies SWR optimistic update, runs the Supabase call, treats `error` or `data === null` on insert/update as failure, rolls back and shows an error toast.
- Done when: unit tests cover success, error, and null-data cases; toast renders on mobile above bottom nav.

### T2 · Fix service-worker caching + security
- Scope: `next.config.mjs`, `src/app/api/google-calendar/**`, new migration `010_secure_tokens.sql`.
- Remove the `/api/*` NetworkFirst runtime cache (risk of stale/user-mixed data); keep static + font caching.
- Move `google_calendar_refresh_token` from client-readable `user_settings` to a new `user_secrets` table with NO select policy for `authenticated`; read/write it only from API routes using a server-only service-role client (`SUPABASE_SERVICE_ROLE_KEY`, add to `.env.example`).
- Done when: browser client cannot select the token (verify with a query in devtools); calendar connect/sync still works.

### T3 · PWA install polish
- Scope: `public/manifest.json`, `public/icons/`, `src/app/layout.tsx`.
- Generate PNG icons 192, 512, 512-maskable and `apple-touch-icon.png` (180) from `public/icons/icon.svg`; add `apple-mobile-web-app-capable` meta and theme color.
- Add `shortcuts`: "Quick capture" (`/?capture=1`) and "Today" (`/today`).
- Add `share_target` (GET, `title`, `text`, `url` → `/share`) — Android only; page built in T7.
- Done when: Lighthouse PWA installability passes; icon looks right on iOS + Android home screen.

### T4 · Data export + backup
- Scope: new `src/app/api/export/route.ts`, button in `src/app/(dashboard)/settings/SettingsContent.tsx`, new `.github/workflows/backup.yml`.
- Export: authenticated GET returns JSON of all the user's rows (tasks, projects, inbox_items, habits, habit_logs, study tables) as a download.
- Backup workflow: weekly `pg_dump` using `SUPABASE_DB_URL` secret, upload as a GitHub Actions artifact (90-day retention). Also add a cron hit to keep the free Supabase project from pausing.
- Done when: export downloads valid JSON; workflow runs green via `workflow_dispatch`.

---

## Wave 2 — Daily-loop features (all depend on T1)

### T5 · Migrate all writes to the mutation helper
- Scope: `src/components/*Client.tsx`, `src/components/shared/TaskDetailSheet.tsx`, `src/components/layout/CaptureSheet.tsx`, `src/components/study/*`.
- Replace ad-hoc Supabase writes with `runMutation`; delete duplicated error-state code.
- Done when: `grep -rn "\.insert(\|\.update(\|\.delete(" src/components` shows only calls wrapped by `runMutation`.

### T6 · Natural-language dates in capture
- Scope: `CaptureSheet.tsx`, new `src/lib/parseQuickAdd.ts` (+ test). Add dependency `chrono-node`.
- Parse "tomorrow 5pm", "fri", "next week", `!high`, `#project` from the capture text; show parsed chips live under the input; save to `due_date`, `priority`, `project_id`.
- Capture sheet: Enter saves and keeps sheet open; `/?capture=1` auto-opens it.
- Done when: 15+ unit test cases for the parser (incl. timezone edge cases using `parseLocalDate.ts`).

### T7 · Share target page
- Scope: new `src/app/(dashboard)/share/page.tsx`.
- Reads `title/text/url` query params, creates an `inbox_items` row with `source: 'share'`, shows confirmation, link back to Inbox.
- Done when: sharing a link from Chrome on Android lands it in Inbox.

### T8 · Recurring tasks
- Scope: migration `011_recurrence.sql` (add `recurrence_rule text`, `recurrence_parent_id uuid` to `tasks`), `TaskDetailSheet.tsx`, new `src/lib/recurrence.ts` (+ test).
- Options: daily, weekdays, weekly on X, monthly on day N. On completing a recurring task, create the next instance with the next due date (client-side via `runMutation`).
- Done when: completing a daily task creates tomorrow's copy; unit tests cover month-end and DST.

---

## Wave 3 — AI + voice (depend on T5 + T6)

### T9 · AI parse API
- Scope: new `src/app/api/ai/parse/route.ts`, new `src/lib/ai/gemini.ts`, `src/lib/ai/schema.ts`. Use the official `@google/genai` SDK, server only.
- Input: `{ text?: string, audio?: base64, mimeType?: string }`. Auth required (Supabase server client); per-user rate limit (e.g. 50 calls/day, count in a `ai_usage` table via migration `012_ai_usage.sql`).
- Gemini call with structured JSON output: `{ transcript, items: [{ type: task|note|idea, title, due_date?, priority?, project_match?, confidence }] }`. Send the user's project titles in the prompt for matching.
- Done when: route tested with mocked Gemini (Vitest); invalid/oversized input rejected (max 60s audio / 10k chars).

### T10 · Voice capture
- Scope: new `src/components/shared/VoiceRecorder.tsx`, integrate into `CaptureSheet.tsx`.
- Use `MediaRecorder` (NOT Web Speech API — unreliable in installed PWAs on iOS). Hold-to-record or tap start/stop, show timer + level meter, auto-stop at 60s.
- Send audio to T9; insert results into `inbox_items` with `source: 'voice'`, `suggested_type`, `extracted_data` (columns already exist from migration 008).
- Done when: works in installed PWA on iOS Safari and Android Chrome; mic-permission-denied state handled.

### T11 · AI brain dump + review pile
- Scope: `InboxClient.tsx`, `ReviewClient.tsx`, `src/app/(dashboard)/review/page.tsx`.
- "Process with AI" button on inbox items → calls T9 → high-confidence (≥0.8) items become tasks automatically; lower ones set `is_unsure = true` and appear on `/review`.
- Review UI: per item Accept / Edit / Move to project / Dismiss, one tap each.
- Done when: a messy paragraph produces correct tasks; nothing is created without either confidence ≥0.8 or user acceptance.

---

## Wave 4 — Optional, after 2+ weeks of real use

### T12 · Two-way Google Calendar
- Today, tasks are only pushed to Google. Add reading: `src/lib/calendarEvents.ts` lists today's and the next 7 days' events (the existing `calendar.events` scope already allows this, so no re-consent).
- New `GET /api/google-calendar/events?from&to` route, server-only, cached 5 minutes per user; it returns `[]` when not connected.
- Today page gets a "Schedule" strip that merges events and timed tasks in time order; events are read-only and tap through to Google.
- Skip the app's own synced task events (match `google_calendar_event_id`) so nothing shows twice.
- Settings: a calendar picker (primary plus others) stored in `user_settings.calendar_ids` (migration 013).
- Handle a revoked token: on `invalid_grant`, clear the secret, set connected=false and show a toast.
- Tests: event/task merge and de-duplication, and all-day event handling across timezones.

### T13 · Daily brief
- `src/lib/brief/collect.ts` gathers overdue tasks, tasks due today, habits left, today's events and inbox count (pure function plus tests).
- `POST /api/brief` sends this to Gemini for 3–5 short lines plus a "top 3" list; reuse the AI quota RPC.
- Migration 014: a `daily_briefs` table (user_id, date, content, created_at, unique on user and date) so it generates at most once per day; a "Regenerate" button counts against the quota.
- A card at the top of `/today` that can be collapsed, with a plain non-AI fallback if Gemini fails.

### T14 · Push notifications
- Create VAPID keys and add `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT` env vars; use the `web-push` package on the server.
- Migration 015: `push_subscriptions` (endpoint, keys, user_id, RLS) and settings fields for brief time, reminder lead time, quiet hours and timezone.
- Service worker: add `push` and `notificationclick` handlers through next-pwa `customWorkerSrc`; tapping opens the task or `/today`.
- `POST /api/push/subscribe` and `/unsubscribe`, plus a Settings toggle with a "Send test" button.
- Scheduler: Vercel Hobby cron only runs once a day, so use Supabase `pg_cron` + `pg_net` to call `POST /api/push/tick` every 5 minutes, protected by a `CRON_SECRET` header.
- `tick` sends task reminders (due_at minus lead time, recorded in a `notified_at` column so nothing is sent twice), habit nudges, and the morning brief at the user's chosen time.
- Delete subscriptions when the push service returns 404 or 410. On iPhone, push only works after "Add to Home Screen", so show that hint.

### T15 · Offline capture
- `src/lib/offlineQueue.ts` stores captures in IndexedDB through the `idb-keyval` package (text, quick-add result, voice blob, created_at, client id).
- CaptureSheet: when offline or a save fails on the network, add to the queue, show "Saved offline", and display a pending badge on the capture button.
- Flush on the `online` event and when the app opens, oldest first; use the client id as an idempotency key (unique column, migration 016) so retries never create duplicates.
- Queued voice clips go to `/api/ai/parse` once back online; if parsing fails they fall back to an inbox item.
- Cache the app shell and `/today` page HTML so the app opens offline; data stays network-first.
- Tests: queue order, retry and backoff, and duplicate-safe flushing with mocked Supabase.

## Native app decision point
- Only if after Wave 3 you miss lock-screen/widget/Siri capture or iOS share sheet: wrap the deployed site with Capacitor (separate task, separate repo folder `mobile/`). No rewrite.

## How to run agents
- Give each agent: the "Rules" section + one task section + "read README.md and docs/DATABASE_SCHEMA.md first".
- Review each PR yourself on the Vercel preview URL on your phone before merging.
- After each wave, update `docs/ROADMAP.md` checkboxes.
