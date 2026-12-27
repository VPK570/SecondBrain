# Security

Second Brain holds people's tasks, notes and calendar access, so security reports are very welcome.

## Supported version

Only the latest code on the `main` branch gets fixes. There are no numbered releases yet.

## Report a problem privately

Please don't open a public issue. Use GitHub's private form instead:

**<https://github.com/VPK570/SecondBrain/security/advisories/new>**

Only you and the maintainer can see it. It helps to include:

- what an attacker could do
- the steps to make it happen, or a small example
- the file, page or API route involved
- the commit you tested, and whether you changed anything in your setup

Leave out real keys, passwords and other people's data. Please test only on your own copy of the app and your own Supabase project.

## What happens next

One person looks after this project, so expect a first reply within a few days rather than hours. You'll be told whether the report is accepted, and kept up to date while it is being fixed. Once a fix is on `main`, the advisory can be published with credit to you, if you'd like that. There is no bug bounty.

## What to look at

These are the parts where a mistake would matter most:

- **Row Level Security.** Policies in [`docs/migrations`](docs/migrations) are what keep one person's rows away from another. Any way to read or change someone else's rows is a serious bug.
- **The service role key.** `SUPABASE_SERVICE_ROLE_KEY` skips Row Level Security. Only [`src/lib/supabase/admin.ts`](src/lib/supabase/admin.ts) reads it in the app. It must never reach the browser, and every query made with it must be limited to one user or to the scheduled job.
- **Google tokens.** Calendar refresh tokens are stored in the `user_secrets` table. It has Row Level Security on and no policies, on purpose, so only the server can read it.
- **API routes.** Each route in `src/app/api` checks the signed-in user itself. The exception is `/api/push/tick`, which checks `CRON_SECRET` instead.
- **Cached pages.** The service worker must never cache `/api/*` or answers from Supabase. The pages it does cache hold no data, and are cleared on sign-out together with the saved lists. Changes that couldn't be sent yet stay on the device after signing out, so they aren't lost. Only the same user sees them in the app.

Out of scope: problems in Supabase, Vercel or Google themselves, and copies of the app whose owner has published their own keys or turned off Row Level Security.

## If you run your own copy

- Keep `.env.local` out of git. It is ignored by default.
- If a key leaks, replace it in Supabase or Google first, then update your deployment.
- Run new files in `docs/migrations` when you update. They can include security changes: migration 010, for example, moved Google tokens to a table the browser can't read.
