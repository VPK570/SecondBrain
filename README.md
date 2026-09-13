# Second Brain & Life Assistant PWA

![CI](https://github.com/krishna/SecondBrain/actions/workflows/ci.yml/badge.svg)

A secure, offline-first, AI-powered "Second Brain" designed for lightning-fast mobile capture and deep desktop management. Think of it as your personal operating system — tasks, notes, habits, money, and learning, all unified by AI.

## Core Features

### Built Now
- **Mobile Capture First:** Optimized PWA interface for dumping thoughts, tasks, and notes on the go.
- **Project & Task Management:** Multi-project support with Kanban boards (drag-and-drop) and orphan task handling.
- **Notion-Style Editor:** Rich-text block editing for project notes and task descriptions using @blocknote/react.
- **Habits Tracker:** Daily check-in, count-based habits, calendar heatmap, streak tracking.
- **Study Tracker:** Subjects, hierarchical topics with confidence levels, smart revision scoring, assessments, assignments, session logging.
- **Analytics:** Weekly task completion charts, stat cards for key metrics.
- **Zero-Cost & Secure:** Hosted on Vercel with database Row-Level Security (RLS) via Supabase.

### Coming Soon
- **AI Brain Dump Parsing:** Automatically classify unstructured text into tasks, notes, or todos using Gemini.
- **Standalone Todo List:** Quick-add todos with due dates, recurrence, and tags.
- **Notes System:** Free-form Notion-style notes with folders, tags, and search.
- **Ideation Pipeline:** Brain dump → AI parses into tasks, notes, or todos with confidence scoring.
- **Money Tracking:** Income/expenses, category budgets, monthly financial summaries.
- **AI Assistant:** Daily briefs, natural language input, smart suggestions across all modules.

## Tech Stack
- **Framework:** Next.js 14 (App Router, TypeScript)
- **Styling:** Tailwind CSS (custom design system)
- **Database & Auth:** Supabase (PostgreSQL + RLS + Google OAuth)
- **Data Fetching:** SWR with Supabase Realtime revalidation
- **Editor:** @blocknote/react
- **PWA:** @ducanh2912/next-pwa
- **Drag & Drop:** @hello-pangea/dnd
- **Icons:** lucide-react

## Development Status

| Phase | Status |
|-------|--------|
| Phase 1: Foundation & Auth | ✅ Done |
| Phase 2: Core Layouts | ✅ Done |
| Phase 3: Tasks & Projects | ✅ Done |
| Phase 4: AI Brain Dump | 🔲 Placeholder — no API route yet |
| Phase 5: Integrations & Polish | 🔲 Not started |
| Phase 6: Todo Module | 🔲 Future |
| Phase 7: Notes Module | 🔲 Future |
| Phase 8: Ideation Enhancement | 🔲 Future |
| Phase 9: Life & Learning | ✅ Habits + Study Tracker built |
| Phase 10: Money Tracking | 🔲 Future |
| Phase 11: AI Assistant | 🔲 Future |

## Getting Started

```bash
# Install dependencies
npm install

# Set up environment variables
cp .env.example .env.local
# Fill in Supabase, Gemini, and Google Calendar keys

# Run database schema
# Copy SQL from docs/DATABASE_SCHEMA.md into Supabase SQL Editor

# Start development server
npm run dev
```

## Project Structure

```
src/
├── app/
│   ├── (auth)/login/page.tsx
│   ├── (dashboard)/
│   │   ├── layout.tsx
│   │   ├── page.tsx              ← Dashboard/Inbox
│   │   ├── today/page.tsx
│   │   ├── tasks/page.tsx
│   │   ├── projects/
│   │   │   ├── page.tsx          ← Projects list
│   │   │   └── [id]/page.tsx     ← Project detail + Kanban
│   │   ├── habits/page.tsx
│   │   ├── study/page.tsx
│   │   ├── review/page.tsx
│   │   ├── analytics/page.tsx
│   │   └── settings/page.tsx
│   └── auth/callback/route.ts
├── components/
│   ├── layout/                   ← Sidebar, TopBar, MobileNav
│   ├── shared/                   ← CommandPalette, TaskDetailSheet, BlockNoteEditor, etc.
│   ├── study/                    ← SubjectsTab, TopicTree, RevisionTab, etc.
│   └── *.tsx                     ← Page-level client components (DashboardClient, HabitsClient, etc.)
└── lib/
    ├── supabase/                 ← Client & server helpers
    ├── queries.ts                ← SWR hooks + Supabase Realtime
    ├── habitQueries.ts           ← Habits SWR hooks
    ├── dashboardViews.ts         ← Derived dashboard data
    ├── smartRevision.ts          ← Study revision priority scoring
    └── *.ts                      ← Utilities (timeAgo, formatDue, groupByDay, etc.)
```

## Documentation

- [Development Roadmap](docs/ROADMAP.md) — Full phase breakdown with checkboxes
- [Database Schema](docs/DATABASE_SCHEMA.md) — SQL for all tables (current + future)
