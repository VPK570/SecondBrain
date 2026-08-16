# Development Roadmap

## Priority Phases (Build Now)

### Phase 1: Foundation & Auth
- [ ] Connect Supabase client and configure environment variables.
- [ ] Build `/login` page with Google OAuth.
- [ ] Set up database tables (`projects`, `tasks`, `inbox_dumps`) with Row Level Security.

### Phase 2: Core Layouts (Stitch UI Implementation)
- [x] Implement Desktop Layout: Persistent sidebar, top command bar (`Cmd+K`), and dashboard shell.
- [x] Implement Mobile Layout: Bottom navigation bar, responsive shell.
- [x] Build shared components: Sidebar, TopBar, MobileNav, CommandPalette, StatCard, StreamItem.

### Phase 3: Tasks & Projects (The Backbone)
- [ ] Build the Project CRUD interface (`/projects`).
- [ ] Implement the Kanban board (`To Do`, `In Progress`, `Done`) with drag-and-drop.
- [ ] Build orphan task handling (global to-dos outside projects).
- [ ] Connect pages to Supabase (fetch real projects/tasks).

### Phase 4: The AI Brain Dump Pipeline
- [ ] Create the global input parsing API route (`/api/brain-dump`).
- [ ] Configure Gemini structured JSON output for task extraction and project matching.
- [ ] Build the "Unsure Pile" (`/review`) UI for ambiguous AI classifications.

### Phase 5: Integrations & Polish
- [ ] Integrate Google Calendar API for automatic deadline syncing.
- [ ] Integrate @blocknote/react block editor for task detail views.
- [ ] Finalize @ducanh2912/next-pwa manifest and offline caching rules.
- [ ] Add PWA icons (192x192, 512x512).

---

## Future Phases (Add Later)

### Phase 6: Todo Module
- [ ] Build standalone todo list (`/todos`) — independent of projects.
- [ ] Quick-add input with natural language date parsing ("tomorrow", "next Friday").
- [ ] Recurring todos (daily, weekly, monthly).
- [ ] Tags and filtering.
- [ ] API route + Supabase integration.
- [ ] Database table: `todos`.

### Phase 7: Notes Module
- [ ] Build Notion-style note editor (`/notes`) using @blocknote/react.
- [ ] Folder hierarchy for organizing notes.
- [ ] Tags, pinning, and full-text search.
- [ ] `/notes/[id]` detail view with block editor.
- [ ] Database tables: `notes`, `folders`.

### Phase 8: Ideation Enhancement
- [ ] Build brain dump capture flow (`/ideas`).
- [ ] AI parses raw text into structured tasks, notes, or todos.
- [ ] Confidence scoring and review UI.
- [ ] One-click accept/move/dismiss for AI suggestions.
- [ ] Database table: `ideas`.
- [ ] Depends on: Phase 4 (Gemini), Phase 6 (Todos), Phase 7 (Notes).

### Phase 9: Life & Learning Tracking
- [ ] Build habit tracker (`/life/habits`) with daily check-in grid.
- [ ] Streak counting and visual progress.
- [ ] Learning goals with progress bars (`/life/learning`).
- [ ] Reading list (books, articles, videos, podcasts).
- [ ] Analytics integration (habit charts, learning progress).
- [ ] Database tables: `habits`, `habit_logs`, `learning_goals`, `reading_list`.

### Phase 10: Money Tracking
- [ ] Build income/expenses tracker (`/money`).
- [ ] Category breakdown with monthly budgets.
- [ ] Transaction history with filters and search.
- [ ] Monthly/yearly financial summary charts.
- [ ] Recurring transactions support.
- [ ] Database tables: `transactions`, `budgets`.

### Phase 11: AI Assistant
- [ ] Build AI chat interface (`/assistant`).
- [ ] Daily brief: tasks due, habits remaining, spending summary.
- [ ] Natural language input: "Add task to review paper by Friday".
- [ ] Smart suggestions based on patterns and history.
- [ ] Proactive nudges for overdue items and habit streaks.
- [ ] Context from all modules (tasks, notes, habits, money).
- [ ] Database table: `assistant_conversations`.
- [ ] Depends on: Phase 4, Phases 6-10.

---

## Phase Dependencies

```
Phase 1 (Auth/DB)
  └─→ Phase 2 (Layouts) ✅ UI shell done
       └─→ Phase 3 (Tasks/Projects)
            └─→ Phase 4 (AI Brain Dump)
                 └─→ Phase 5 (Integrations)
                      ├─→ Phase 6 (Todos)
                      ├─→ Phase 7 (Notes)
                      │    └─→ Phase 8 (Ideation Enhancement)
                      ├─→ Phase 9 (Life & Learning)
                      ├─→ Phase 10 (Money)
                      └─→ Phase 11 (Assistant) ← needs all modules
```
