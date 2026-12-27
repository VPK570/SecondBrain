# Second Brain

**One place for your tasks, quick notes, habits and study, on your phone and your laptop. Open source, and you host it yourself.**

[![CI](https://github.com/VPK570/SecondBrain/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/VPK570/SecondBrain/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](CONTRIBUTING.md)

<!-- screenshots -->

## What it does

Tasks end up in one app, habits in another, deadlines in a calendar and ideas in a chat with yourself. Second Brain keeps them together, and makes adding something quick enough that you will bother to do it.

It is a web app you can install on your phone. It runs on your own free [Supabase](https://supabase.com) database, so your data stays in your account.

**Add things fast**

- Type `call mom tomorrow 5pm !high #home` and it fills in the date, the priority and the project.
- Or talk for up to a minute. Google's Gemini turns the recording into tasks, notes and ideas. Tasks it isn't sure about wait on a Review page for you.
- No connection? What you add is kept on your device and saved when you're back online.
- On Android, once the app is installed, share a link or some text from another app straight to your Inbox.

**See your day**

- The Today page shows what needs doing, your habits and your Google Calendar events.
- A short daily brief sums up what is overdue, what is due and what to start with.
- Optional notifications remind you about timed tasks, send the morning brief and nudge you about habits. You can set quiet hours.

**Keep track**

- Tasks have due dates, a day to work on them, priorities, checklists, time estimates and repeats.
- Projects have a drag-and-drop board, a list view and a place for notes.
- Habits have daily check-ins, streaks and a month view.
- The study tracker holds subjects, exam dates, topics, revision, study sessions, assessments and assignments.

**Own your data**

- Download everything as a JSON file from Settings.
- A GitHub workflow can make an encrypted backup of your database every week.

It's a young project with one maintainer, so expect some rough edges. Today it is English only, dark theme only, and notes live in the Inbox because there is no separate notes page yet.

## Quick start

You need [Node.js 22](https://nodejs.org) and a free [Supabase](https://supabase.com) account. Everything else is optional and can be added later.

### 1. Get the code

```bash
git clone https://github.com/VPK570/SecondBrain.git
cd SecondBrain
npm ci
```

### 2. Create the database

Create a new project in the [Supabase dashboard](https://supabase.com/dashboard) and open its **SQL Editor**.

Run every file in [`docs/migrations`](docs/migrations) in number order, from `001_full_setup.sql` to `016_capture_client_id.sql`. Paste one file, run it, then go to the next. Supabase may ask you to confirm some of them, because they replace older rules and triggers. All files except 001 and 005 are safe to run again if you lose your place.

Then run this once. New Supabase projects don't let an app reach its tables until you allow it:

```sql
grant select, insert, update, delete on all tables in schema public to authenticated, service_role;
revoke all on public.user_secrets from authenticated;
```

Each table also has Row Level Security, so a signed-in person can only reach their own rows.

<details>
<summary>Prefer the command line?</summary>

If you have `psql`, copy the session pooler connection string from **Connect** in the dashboard and run all the files in one go. You still need to run the two lines above afterwards.

```bash
export SUPABASE_DB_URL='postgresql://...'
for f in docs/migrations/*.sql; do psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f "$f" || break; done
```

</details>

### 3. Allow sign-in from your computer

In Supabase, open **Authentication → URL Configuration**:

- **Site URL:** `http://localhost:3000`
- **Redirect URLs:** add `http://localhost:3000/auth/callback`

### 4. Add your keys

```bash
cp .env.example .env.local
```

Fill in the first two values in `.env.local`. Only these are required:

| Variable | Where to get it |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → **Connect** (your project URL) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase → **Settings → API Keys**. Use the publishable key (`sb_publishable_…`), or the older `anon` key |

### 5. Run it

```bash
npm run dev
```

Open <http://localhost:3000>, enter the email address of your Supabase account and choose **Send Magic Link**. Open the link in the same browser.

Supabase's built-in email only reaches members of your Supabase team, and only a couple of times an hour. To let other people in, or to skip the emails, turn on [Google sign-in](https://supabase.com/docs/guides/auth/social-login/auth-google) or [add your own email service](https://supabase.com/docs/guides/auth/auth-smtp).

## Optional features

Leave these out and the rest of the app still works.

| Variable | Turns on | Where to get it |
|---|---|---|
| `GEMINI_API_KEY` | Voice capture, sorting the Inbox with AI, and the AI version of the daily brief | [Google AI Studio](https://aistudio.google.com/apikey) |
| `GEMINI_MODEL` | A fixed model instead of `gemini-flash-latest` | Any Gemini model name |
| `AI_DAILY_LIMIT` | A different limit on AI requests per person per day (default 50) | Your choice |
| `SUPABASE_SERVICE_ROLE_KEY` | Needed by Google Calendar, notifications and the end-to-end tests | Supabase → **Settings → API Keys**. Use a secret key (`sb_secret_…`), or the older `service_role` key |
| `GOOGLE_CALENDAR_CLIENT_ID`, `GOOGLE_CALENDAR_CLIENT_SECRET` | Google Calendar | An OAuth client in [Google Cloud](https://console.cloud.google.com/apis/credentials) |
| `GOOGLE_CALENDAR_REDIRECT_URI` | Google Calendar | Already set for local use. Change it when you deploy |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | Notifications | Run `npx web-push generate-vapid-keys` |
| `VAPID_SUBJECT` | Contact address sent to push services | For example `mailto:you@example.com` |
| `CRON_SECRET` | Scheduled notifications | Any long random string |

`SUPABASE_SERVICE_ROLE_KEY` skips Row Level Security. Keep it on the server, never commit it, and never give it a `NEXT_PUBLIC_` name.

**AI.** When you use it, the text or recording and your project names are sent to Google's Gemini API. The daily brief sends the titles of tasks that are overdue or due today, the habits you have left and today's calendar events. On Gemini's free tier, Google may [use that content to improve its products](https://ai.google.dev/gemini-api/terms). Without a key nothing is sent, and the brief is a plain summary made by the app.

**Google Calendar.** In Google Cloud, enable the Google Calendar API and create an OAuth client of type "Web application". Add `http://localhost:3000/api/google-calendar/callback` as a redirect URI. Then choose **Connect** in Settings. Tasks with a due date are added to your calendar, and events from the calendars you pick appear on Today. While your Google app is in "Testing" mode, Google ends the connection every 7 days.

**Notifications.** They need a production build, because the service worker is off in `npm run dev`. The scheduler also needs a public address: after you deploy, follow part 2 at the bottom of [`015_push.sql`](docs/migrations/015_push.sql). On iPhone, add the app to your Home Screen first.

**Weekly backups.** In your fork, enable GitHub Actions and the Backup workflow. Then add two repository secrets, `SUPABASE_DB_URL` and `BACKUP_PASSPHRASE` (at least 20 characters). [`backup.yml`](.github/workflows/backup.yml) explains both, and how to open a backup. It also queries the database every three days, which helps keep a free Supabase project from pausing.

## Deploy to Vercel

1. Fork this repository and import your fork at [vercel.com/new](https://vercel.com/new).
2. Add your variables from `.env.local` before the first build. The build fails without the two Supabase ones.
3. Deploy, then add your new address in Supabase under **Authentication → URL Configuration**: `https://your-app.vercel.app` as the Site URL and `https://your-app.vercel.app/auth/callback` as a redirect URL.
4. If you use Google Calendar, set `GOOGLE_CALENDAR_REDIRECT_URI` to `https://your-app.vercel.app/api/google-calendar/callback`, add the same address in Google Cloud, and redeploy.

If the app is only for you, turn off new sign-ups in Supabase's Authentication settings once you have signed in.

When you update later, run any new files in `docs/migrations` **before** you deploy the new code. If they add tables, run the two lines from [step 2](#2-create-the-database) again as well.

## How it works

Built with [Next.js 14](https://nextjs.org) (App Router), TypeScript, [Supabase](https://supabase.com) (Postgres, Auth, Realtime), [SWR](https://swr.vercel.app), [Tailwind CSS](https://tailwindcss.com), [BlockNote](https://www.blocknotejs.org) and the [Gemini API](https://ai.google.dev). Tests use [Vitest](https://vitest.dev) and [Playwright](https://playwright.dev).

- **Reading.** A page in `src/app/(dashboard)` loads your rows on the server and hands them to a client component in `src/components`. From there, SWR keeps them fresh. Changes to tasks, projects and the Inbox also arrive live from your other devices.
- **Writing.** Every change goes through `runMutation` in `src/lib/mutate.ts`. It can update the screen before the database answers. If the write fails, it puts things back and shows a message.
- **Privacy.** Row Level Security in Postgres decides who can see a row, not the app code.
- **Offline.** New captures wait in the browser's IndexedDB. Each has its own id, so sending one twice doesn't create a copy. In production, pages you opened recently still open without a connection.

```text
docs/migrations/      the database, one numbered SQL file per change
src/app/              pages and API routes
src/components/       screens and shared pieces
src/lib/              data hooks, writes, dates, AI, calendar, notifications, offline queue
src/worker/           notification handlers for the service worker
tests/e2e/            Playwright tests
```

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm run build` | Production build |
| `npm run start` | Serve the production build |
| `npm run lint` | ESLint |
| `npm run test` | Unit tests |
| `npm run test:watch` | Unit tests, re-run as you edit |
| `npm run test:coverage` | Unit tests with coverage |
| `npm run test:e2e` | Playwright tests. They write to the Supabase project in `.env.local`, so use a test project |

## Troubleshooting

**The task list is empty, but I added tasks.** This usually means a file in `docs/migrations` hasn't been run. Your tasks are still there. Look at the failed requests in your browser's Network tab:

- "column … does not exist" or "Could not find the table": run the missing migration.
- "permission denied for table …": run the two `grant` and `revoke` lines from [step 2](#2-create-the-database).

**"Your project's URL and API key are required"** (or "URL and Key"). `.env.local` is missing or its first two values are empty. Fill them in and restart the server.

**The sign-in email never arrives.** Use the email address of your Supabase account. The built-in sender refuses other addresses and has a low hourly limit.

**The sign-in link doesn't sign me in.** Check that `/auth/callback` is in your redirect URLs, and open the link in the browser you asked from.

**Voice capture or AI sorting fails.** Check `GEMINI_API_KEY` and migration 012. The microphone also needs `https` or `localhost`.

**Google Calendar won't connect.** Check `SUPABASE_SERVICE_ROLE_KEY`, migration 010, and that the redirect URI is exactly the same in Google Cloud and in your variables.

**Notifications or offline pages don't work locally.** Use `npm run build && npm run start`. The service worker is off in development.

**The build runs out of memory.** Try `NODE_OPTIONS=--max-old-space-size=3072 npm run build`.

Still stuck? [Open an issue](https://github.com/VPK570/SecondBrain/issues/new/choose). Leave out your keys.

## Roadmap

New screens, a calendar page and an Android app are being worked on. [docs/ROADMAP.md](docs/ROADMAP.md) has the short version, and the [open issues](https://github.com/VPK570/SecondBrain/issues) have the details. [CHANGELOG.md](CHANGELOG.md) lists what has changed.

## Contributing

Help is welcome, and it doesn't have to be code. Telling us where the setup confused you is useful too. Start with [CONTRIBUTING.md](CONTRIBUTING.md), or pick a [good first issue](https://github.com/VPK570/SecondBrain/labels/good%20first%20issue).

Please follow the [Code of Conduct](CODE_OF_CONDUCT.md). To report a security problem privately, see [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE)
