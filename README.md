# Second Brain & Life Assistant PWA

![CI](https://github.com/krishna/SecondBrain/actions/workflows/ci.yml/badge.svg)

A secure, offline-first, AI-powered "Second Brain" designed for lightning-fast mobile capture and deep desktop management. Think of it as your personal operating system — tasks, notes, habits, money, and learning, all unified by AI.

## Core Features

### Built Now
- **Mobile Capture First:** Optimized PWA interface for dumping thoughts, tasks, and notes on the go.
- **AI Brain Dump Parsing:** Automatically classifies unstructured text into relevant projects using Gemini.
- **Project & Task Management:** Multi-project support with Kanban boards and orphan task handling.
- **Notion-Style Editor:** Rich-text block editing using @blocknote/react.
- **Zero-Cost & Secure:** Hosted on Vercel with database Row-Level Security (RLS) via Supabase.

### Coming Soon
- **Standalone Todo List:** Quick-add todos with due dates, recurrence, and tags.
- **Notes System:** Free-form Notion-style notes with folders, tags, and search.
- **Ideation Pipeline:** Brain dump → AI parses into tasks, notes, or todos with confidence scoring.
- **Life & Learning Tracking:** Habit tracker with streaks, learning goals, reading list.
- **Money Tracking:** Income/expenses, category budgets, monthly financial summaries.
- **AI Assistant:** Daily briefs, natural language input, smart suggestions across all modules.

## Tech Stack
- **Framework:** Next.js 14 (App Router, TypeScript)
- **Styling:** Tailwind CSS + shadcn/ui (Obsidian Grove design system)
- **Database & Auth:** Supabase (PostgreSQL + RLS + Google OAuth)
- **AI Engine:** Google Gemini API
- **Editor:** @blocknote/react
- **PWA:** @ducanh2912/next-pwa
- **Charts:** Chart.js + react-chartjs-2
- **Drag & Drop:** @hello-pangea/dnd
- **Icons:** lucide-react

## Development Status

| Phase | Status |
|-------|--------|
| Phase 1: Foundation & Auth | 🔲 Not started |
| Phase 2: Core Layouts | ✅ UI shell done |
| Phase 3: Tasks & Projects | 🔲 Static only |
| Phase 4: AI Brain Dump | 🔲 Placeholder |
| Phase 5: Integrations & Polish | 🔲 Not started |
| Phase 6: Todo Module | 🔲 Future |
| Phase 7: Notes Module | 🔲 Future |
| Phase 8: Ideation Enhancement | 🔲 Future |
| Phase 9: Life & Learning | 🔲 Future |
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
│   │   ├── review/page.tsx
│   │   ├── analytics/page.tsx
│   │   ├── projects/[id]/page.tsx
│   │   └── settings/page.tsx
│   └── api/brain-dump/route.ts
├── components/
│   ├── layout/                   ← Sidebar, TopBar, MobileNav
│   ├── shared/                   ← CommandPalette, StatCard, StreamItem, etc.
│   └── ui/                       ← shadcn components
└── lib/
    ├── supabase/                 ← Client & server helpers
    └── utils.ts
```

## Documentation

- [Development Roadmap](docs/ROADMAP.md) — Full phase breakdown with checkboxes
- [Database Schema](docs/DATABASE_SCHEMA.md) — SQL for all tables (current + future)
