# Contributing to Second Brain

Thanks for being here. This is a small project with one maintainer, so every bit of help is noticed. If something in this guide is wrong or unclear, fixing it is a good first contribution.

By taking part you agree to follow the [Code of Conduct](CODE_OF_CONDUCT.md).

## Ways to help

You don't have to write code.

- **Try the setup** in the [README](README.md#quick-start) and tell us where you got stuck.
- **Report a bug** with the steps to make it happen.
- **Suggest an idea.** Describe the problem you have, not only the feature.
- **Improve the docs,** including typos.
- **Test on your phone,** with a keyboard only, or with a screen reader.
- **Fix something.** See below.

Found a security problem? Please don't open an issue. Follow [SECURITY.md](SECURITY.md).

## Find a first task

Look at the issues labelled [good first issue](https://github.com/VPK570/SecondBrain/labels/good%20first%20issue) and [help wanted](https://github.com/VPK570/SecondBrain/labels/help%20wanted). Leave a comment before you start so two people don't do the same work. If you go quiet for a couple of weeks, someone else may pick it up, and that's fine.

For anything bigger than a small fix, open an issue first. It saves you from writing something that doesn't fit.

## Set up

1. Fork the repository and clone your fork.
2. Use Node.js 22. With nvm, run `nvm install`, which reads `.nvmrc`.
3. Follow the [quick start](README.md#quick-start). Use a separate Supabase project for development, not the one with your real tasks.

You can run the unit tests and the browser tests without a Supabase project.

[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) explains how the code fits together, including the shared pieces that every screen is made of. Read it before you change a screen.

## Branches and commits

Branch from `main` and name the branch after the change, such as `fix/overdue-timezone` or `feat/csv-export`.

Commit messages follow [Conventional Commits](https://www.conventionalcommits.org), with an optional area in brackets. Some real ones from this repository:

```text
feat(habits): add habit tracker with checklist, heatmap, and stats
fix: detect RLS silent block when data is null without error
docs: refresh README and add MIT license
```

The types in use are `feat`, `fix`, `docs`, `test`, `refactor`, `perf`, `style`, `ci` and `chore`.

## Rules that matter here

**Never push to `main`.** Merging to `main` deploys the app. Open a pull request instead.

**Database changes are new files.** Add the next numbered file in [`docs/migrations`](docs/migrations) and never edit an existing one. A migration must:

- be safe to run twice (`if not exists`, or `drop policy if exists` before `create policy`)
- turn on Row Level Security for a new table, with a policy that checks `user_id = auth.uid()`
- grant access to a new table: `grant select, insert, update, delete on public.your_table to authenticated, service_role;` (leave out `authenticated` if only the server should read it)

Migrations are run by hand before the code is merged, so say in your pull request which file to run.

**Write through `runMutation`.** When Row Level Security blocks a write, Supabase returns no error, only an empty result. [`runMutation`](src/lib/mutate.ts) catches that, undoes the change on screen and shows a message. End each write with `.select()` so it has something to check. For tasks and habits, use the functions in `src/lib/taskActions.ts` and `src/lib/habitActions.ts`.

**Pages must also work inside the Android app.** Its screens are plain files without a server, so a page can't read cookies, load data on the server or redirect. Call our API with `apiFetch`, never with a bare `fetch("/api/…")`.

**Be careful with dates.** `tasks.due_date` stores an all-day date as midnight UTC. Use `isAllDayValue()` from `src/lib/recurrence.ts` to tell all-day and timed dates apart, and `parseLocalDate()` instead of `new Date("YYYY-MM-DD")`, which can land on the wrong day.

**Browser tests use a pretend database.** It is in `tests/e2e/fake`, with sample data and a clock that stands still. If your change asks the database for something new, teach the pretend one about it.

**Keep secrets on the server.** Never give a secret key a `NEXT_PUBLIC_` name, and never commit `.env.local`.

## Run the checks

These are the checks CI runs. If your computer is short on memory, run them one at a time.

```bash
npm run lint
npx tsc --noEmit
npm run test:coverage
npm run build
```

`npm run build` needs the two Supabase values in `.env.local`.

If you changed a screen, run the browser tests too. GitHub runs them on your pull request and keeps a screenshot of every page.

```bash
npx playwright install chromium   # once
npm run test:e2e
```

To run one test file, use `npx vitest run src/lib/recurrence.test.ts`. Put tests for plain functions next to the file they test, as `name.test.ts`.

## A good pull request

- does one thing, and is small enough to read in one sitting
- explains what changed and why, and links the issue
- says how you tested it, with a screenshot if something looks different
- adds a test when it fixes a bug or adds logic
- names any migration that has to be run first
- adds a line under "Unreleased" in [CHANGELOG.md](CHANGELOG.md) if people using the app would notice

Draft pull requests are welcome if you want early feedback.

## How review works

One person reviews everything, in their spare time. A reply may take a few days, sometimes longer. If you've heard nothing after a week, leave a comment. You aren't being a nuisance.

You may be asked for changes, and sometimes the answer will be no because an idea doesn't fit. That is about the project, not about you. GitHub may also hold back the checks on your first pull request until the maintainer approves them.

## Using AI tools

Code written with AI help is welcome; parts of this project were written that way. You are still the author, so please:

- read every line, and be able to explain it
- run it yourself, not only the tests
- mention in the pull request that you used it

Changes that nobody has read or tried will be closed.

## License

Your contributions are released under the [MIT license](LICENSE), like the rest of the project.
