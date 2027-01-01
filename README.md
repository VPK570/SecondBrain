# Second Brain

**One place for your tasks, calendar, notes, habits and study, on your phone and your laptop. Open source, and you host it yourself.**

[![CI](https://github.com/VPK570/SecondBrain/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/VPK570/SecondBrain/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](CONTRIBUTING.md)

![Four phone screens: Today with the current task and a countdown, the calendar, the habit garden, and Today in the light theme](docs/images/phone.png)

## What it does

Tasks end up in one app, habits in another, deadlines in a calendar and ideas in a chat with yourself. Second Brain keeps them together, and makes adding something quick enough that you will bother to do it.

It is a web app you can install on your phone, with an optional [Android app](mobile/README.md) for the things only a phone can do. It runs on your own free [Supabase](https://supabase.com) database, so your data stays in your account.

**Add and change things by saying so**

- Tap **+** and type or say `call mom tomorrow 5pm`. It also takes notes and calendar events, moves and finishes tasks, and answers questions such as "when am I free?".
- Simple sentences are understood on your device, without AI. Harder ones can go to Google's Gemini, which suggests a plan. The app asks you before it deletes something or changes several things.
- No connection? What you add is kept on your device and saved when you're back online.
- On Android, share a link or some text from another app straight to your Inbox.

**See your day**

- Today shows what to do now with a countdown, what comes next, and what is overdue.
- The calendar shows tasks and Google Calendar events together. Add and move events there, or drag a task onto a free hour.
- Plan the day in the morning, wrap it up in the evening, and see where your focus time went.

**Keep track**

- Tasks have due dates, a day to work on them, priorities, checklists, time estimates and repeats.
- Projects have a drag-and-drop board and a place for notes.
- Notes are quick to write, pin and search.
- Habits have streaks and a month view. Each one is a plant that grows with you, and it never wilts if you miss a day.
- The study tracker holds subjects, exam dates, topics, revision, study sessions, assessments and assignments.

**On Android**

- Reminders that ring without internet, a "Now / Next" line and home-screen widgets.
- A short pause before the apps you scroll in, and your screen time per app.

**Own your data**

- Download everything as a JSON file from Settings.
- A GitHub workflow can make an encrypted backup of your database every week.

![The week calendar on a laptop, with tasks to drag onto a free time](docs/images/laptop.png)

It's a young project with one maintainer, so expect some rough edges. It is English only for now.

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

Run every file in [`docs/migrations`](docs/migrations) in number order, from `001_full_setup.sql` to `022_event_reminders.sql`. Paste one file, run it, then go to the next. Supabase may ask you to confirm some of them, because they replace older rules and triggers. All files except 001 and 005 are safe to run again if you lose your place.

Each table has Row Level Security, so a signed-in person can only reach their own rows.

<details>
<summary>Prefer the command line?</summary>

If you have `psql`, copy the session pooler connection string from **Connect** in the dashboard and run all the files in one go.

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

Open <http://localhost:3000>, enter the email address of your Supabase account and choose **Email me a link**. Open the link in the same browser.

Supabase's built-in email only reaches members of your Supabase team, and only a couple of times an hour. To let other people in, or to skip the emails, turn on [Google sign-in](https://supabase.com/docs/guides/auth/social-login/auth-google) or [add your own email service](https://supabase.com/docs/guides/auth/auth-smtp).

## Optional features

Leave these out and the rest of the app still works.

| Variable | Turns on | Where to get it |
|---|---|---|
| `GEMINI_API_KEY` | Voice on the website, harder requests in the **+** box, sorting the Inbox, and the AI version of the daily brief | [Google AI Studio](https://aistudio.google.com/apikey) |
| `GEMINI_MODEL` | A fixed model instead of `gemini-flash-latest` | Any Gemini model name |
| `AI_DAILY_LIMIT` | A different limit on AI requests per person per day (default 50) | Your choice |
| `SUPABASE_SERVICE_ROLE_KEY` | Needed by Google Calendar and by notifications on the website | Supabase → **Settings → API Keys**. Use a secret key (`sb_secret_…`), or the older `service_role` key |
| `GOOGLE_CALENDAR_CLIENT_ID`, `GOOGLE_CALENDAR_CLIENT_SECRET` | Google Calendar | An OAuth client in [Google Cloud](https://console.cloud.google.com/apis/credentials) |
| `GOOGLE_CALENDAR_REDIRECT_URI` | Google Calendar | Already set for local use. Change it when you deploy |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | Notifications | Run `npx web-push generate-vapid-keys` |
| `VAPID_SUBJECT` | Contact address sent to push services | For example `mailto:you@example.com` |
| `CRON_SECRET` | Scheduled notifications | Any long random string |
| `NEXT_PUBLIC_SITE_URL` | The Android app. It tells the app where your website is | Your address, with `https://` |

`SUPABASE_SERVICE_ROLE_KEY` skips Row Level Security. Keep it on the server, never commit it, and never give it a `NEXT_PUBLIC_` name.

**AI.** When you use it, the text or recording and your project names are sent to Google's Gemini API. A harder request in the **+** box also sends the titles and dates of up to 80 of your open tasks, calendar events from the next two weeks and habits, plus the titles of notes that share a word with your request. What is written in your notes is not sent. The daily brief sends the titles of tasks that are overdue or due today, the habits you have left and today's calendar events. On Gemini's free tier, Google may [use that content to improve its products](https://ai.google.dev/gemini-api/terms). Without a key nothing is sent, and the brief is a plain summary made by the app.

**Android app.** It shows the same screens as the website and needs a deployed website for calendar and AI. [mobile/README.md](mobile/README.md) explains how to get the APK from GitHub and install it. In the app, speech is turned into text by Android itself: on the phone if it can, otherwise by the speech service your phone uses.

**Google Calendar.** In Google Cloud, enable the Google Calendar API and create an OAuth client of type "Web application". Add `http://localhost:3000/api/google-calendar/callback` as a redirect URI. Then choose **Connect** in Settings. Tasks with a due date are added to your calendar, and events from the calendars you pick appear on Today and in the calendar, where you can add, move and delete them. While your Google app is in "Testing" mode, Google ends the connection every 7 days.

**Notifications on the website.** They need a production build, because the service worker is off in `npm run dev`. The scheduler also needs a public address: after you deploy, follow part 2 at the bottom of [`015_push.sql`](docs/migrations/015_push.sql). On iPhone, add the app to your Home Screen first.

**Weekly backups.** In your fork, enable GitHub Actions and the Backup workflow. Then add two repository secrets, `SUPABASE_DB_URL` and `BACKUP_PASSPHRASE` (at least 20 characters). [`backup.yml`](.github/workflows/backup.yml) explains both, and how to open a backup. It also queries the database every three days, which helps keep a free Supabase project from pausing.

## Deploy to Vercel

1. Fork this repository and import your fork at [vercel.com/new](https://vercel.com/new).
2. Add your variables from `.env.local` before the first build. The build fails without the two Supabase ones.
3. Deploy, then add your new address in Supabase under **Authentication → URL Configuration**: `https://your-app.vercel.app` as the Site URL and `https://your-app.vercel.app/auth/callback` as a redirect URL.
4. If you use Google Calendar, set `GOOGLE_CALENDAR_REDIRECT_URI` to `https://your-app.vercel.app/api/google-calendar/callback`, add the same address in Google Cloud, and redeploy.

If the app is only for you, turn off new sign-ups in Supabase's Authentication settings once you have signed in.

When you update later, run any new files in `docs/migrations` **before** you deploy the new code.

## How it works

Built with [Next.js 15](https://nextjs.org) (App Router), React 19, TypeScript, [Supabase](https://supabase.com) (Postgres, Auth, Realtime), [SWR](https://swr.vercel.app), [Tailwind CSS](https://tailwindcss.com), [BlockNote](https://www.blocknotejs.org), [Capacitor](https://capacitorjs.com) for Android, and the [Gemini API](https://ai.google.dev). Tests use [Vitest](https://vitest.dev) and [Playwright](https://playwright.dev).

- **Reading.** Pages are the same for everyone and open at once. Your rows are loaded in the browser and saved on the device, so the next visit shows them straight away and then refreshes them. Changes also arrive live from your other devices. If something can't be loaded, the page says so instead of looking empty.
- **Writing.** Every change goes through `runMutation` in `src/lib/mutate.ts`. It updates the screen before the database answers. If the write fails, it puts things back and shows a message.
- **Privacy.** Row Level Security in Postgres decides who can see a row, not the app code.
- **Offline.** In production, every page opens without a connection and shows your lists as they were last loaded, from the browser's IndexedDB. What you add, tick off or change waits there too and is sent when you are back online. New rows get their id on the device, so sending one twice doesn't create a copy. Google Calendar events, settings and the AI need a connection.

[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) has the details, and [docs/design/mockup.html](docs/design/mockup.html) is the design. Open that one in a browser.

```text
docs/migrations/      the database, one numbered SQL file per change
src/app/              pages and API routes
src/components/       screens and shared pieces
src/lib/              data hooks, writes, dates, AI, calendar, notifications, offline queue
src/worker/           offline pages and notifications, for the service worker
mobile/               the Android app
tests/e2e/            browser tests with a pretend database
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
| `npm run test:e2e` | Browser tests. They use a pretend database, so they never touch your data. Run `npx playwright install chromium` once first |
| `npm run mobile:web` | The screens for the Android app |

## Troubleshooting

**A page says the database needs an update.** A file in `docs/migrations` hasn't been run. The message names the file. Run it in the SQL Editor and choose **Try again**. Your data is still there.

**"permission denied for table …".** Run [`019_grants.sql`](docs/migrations/019_grants.sql). It lets the app reach its tables, and can be run again at any time.

**"Your project's URL and API key are required"** (or "URL and Key"). `.env.local` is missing or its first two values are empty. Fill them in and restart the server.

**The sign-in email never arrives.** Use the email address of your Supabase account. The built-in sender refuses other addresses and has a low hourly limit.

**The sign-in link doesn't sign me in.** Check that `/auth/callback` is in your redirect URLs, and open the link in the browser you asked from.

**Voice on the website, or anything with AI, fails.** Check `GEMINI_API_KEY` and migration 012. The microphone also needs `https` or `localhost`.

**Google Calendar won't connect.** Check `SUPABASE_SERVICE_ROLE_KEY`, migration 010, and that the redirect URI is exactly the same in Google Cloud and in your variables.

**Notifications or offline pages don't work locally.** Use `npm run build && npm run start`. The service worker is off in development.

**The build runs out of memory.** Try `NODE_OPTIONS=--max-old-space-size=3072 npm run build`.

Still stuck? [Open an issue](https://github.com/VPK570/SecondBrain/issues/new/choose). Leave out your keys.

## Roadmap

[docs/ROADMAP.md](docs/ROADMAP.md) has the short version, and the [open issues](https://github.com/VPK570/SecondBrain/issues) have the details. [CHANGELOG.md](CHANGELOG.md) lists what has changed.

## Contributing

Help is welcome, and it doesn't have to be code. Telling us where the setup confused you is useful too. Start with [CONTRIBUTING.md](CONTRIBUTING.md), or pick a [good first issue](https://github.com/VPK570/SecondBrain/labels/good%20first%20issue).

Please follow the [Code of Conduct](CODE_OF_CONDUCT.md). To report a security problem privately, see [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE)
