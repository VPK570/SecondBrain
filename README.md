# Second Brain

![CI](https://github.com/VPK570/SecondBrain/actions/workflows/ci.yml/badge.svg)

A mobile-first personal task manager and second brain built with Next.js and Supabase. Capture from a PWA, triage an inbox, plan the day, and keep projects, habits, and study work in one place.

## Features

- **Quick capture:** Save tasks, notes, and ideas to an inbox from the mobile shell or command palette.
- **Inbox and Today:** Triage captures, schedule work, and focus on the current day.
- **Tasks and projects:** Kanban project boards, orphan tasks, priorities, checklists, estimates, and task detail.
- **Habits:** Daily check-ins, streaks, and calendar history.
- **Study tracker:** Subjects, topics, revision scoring, assessments, assignments, and session logs.
- **Analytics:** Weekly completion and habit metrics.
- **PWA:** Installable mobile shell with service-worker caching for static assets.
- **Auth and data:** Supabase Auth with Google OAuth and row-level security.
- **Google Calendar:** Optional calendar sync from settings.

## Tech Stack

- **Framework:** Next.js 14 App Router, TypeScript
- **Styling:** Tailwind CSS with the Obsidian Grove design tokens
- **Database and auth:** Supabase Postgres, Auth, Realtime, and RLS
- **Data fetching:** SWR
- **Editor:** BlockNote
- **PWA:** `@ducanh2912/next-pwa`
- **Drag and drop:** `@hello-pangea/dnd`
- **Icons:** `lucide-react`

## Status

| Area | Status |
|------|--------|
| Foundation, auth, RLS | Done |
| Mobile shell and Obsidian Grove theme | Done |
| Inbox, Today, tasks, projects | Done |
| Habits, study, analytics | Done |
| Google Calendar sync | Done |
| AI brain dump | Planned |
| Money tracking, notes, assistant | Planned |

## Getting Started

```bash
npm ci
cp .env.example .env.local

# Fill in the Supabase, Gemini, and Google Calendar values in .env.local.
# Apply the SQL files in docs/migrations in numeric order in the Supabase SQL Editor.

npm run dev
```

For a production build on a low-memory machine:

```bash
NODE_OPTIONS=--max-old-space-size=3072 npm run build
```

## Scripts

```bash
npm run dev             # development server
npm run build           # production build
npm run start           # serve the production build
npm run lint            # ESLint
npm run test            # Vitest
npm run test:coverage   # Vitest with coverage
npm run test:e2e        # Playwright
```

## Project Structure

```text
src/
├── app/
│   ├── (auth)/login/page.tsx
│   ├── (dashboard)/
│   │   ├── page.tsx              # Inbox
│   │   ├── today/page.tsx
│   │   ├── tasks/page.tsx
│   │   ├── projects/
│   │   ├── habits/page.tsx
│   │   ├── study/page.tsx
│   │   ├── review/page.tsx
│   │   ├── analytics/page.tsx
│   │   ├── settings/page.tsx
│   │   └── more/page.tsx
│   └── auth/callback/route.ts
├── components/
│   ├── layout/                   # BottomSheet, CaptureSheet, MobileNav, Sidebar, TopBar
│   ├── shared/                   # CommandPalette, TaskDetailSheet, BlockNoteEditor
│   ├── study/
│   └── *Client.tsx               # InboxClient, TodayClient, ProjectsListClient, etc.
└── lib/
    ├── supabase/
    ├── queries.ts
    ├── habitQueries.ts
    ├── navConfig.ts
    ├── smartRevision.ts
    └── utilities
```

## Troubleshooting

If a list appears empty after setup, check the project URL in `.env.local` and run `npm run db:check` from the repository root. The script uses `NEXT_PUBLIC_SUPABASE_URL` and the server-only `SUPABASE_SERVICE_ROLE_KEY` from that file. Keep it private. The script selects a single column per schema migration with a zero-row limit and does not modify the database.

Review missing files in numeric order. Permission failures mean access needs checking before you conclude anything is missing. Either condition, an unknown migration or a failed request produces a nonzero exit code. A successful probe confirms a column exists, not every change in a file. Migration 004 changes a publication only, so check Realtime membership separately in Supabase. Some columns are also created in multiple migrations.

## Documentation

- [Development roadmap](docs/ROADMAP.md)
- [Database migrations](docs/migrations)

## License

MIT. See [LICENSE](LICENSE).
