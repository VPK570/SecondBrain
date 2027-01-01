# Architecture

Second Brain is one set of screens that runs in two places: the website (Next.js on Vercel) and the Android app (the same screens, exported as static files inside a Capacitor shell in `mobile/`). Supabase holds the data. Row Level Security decides who can read or change a row, in both places.

The look is in [`design/mockup.html`](design/mockup.html). Open it in a browser. It is the approved design: match it.

## Rules that keep both places working

1. **Pages are static shells.** `src/app/(dashboard)/<name>/page.tsx` renders one client component and nothing else. No `cookies()`, no server Supabase client and no `redirect()` in a page. This is what lets the pages load instantly and be exported for Android.
2. **No dynamic path segments in pages.** Use a query string, such as `/project?id=…`. Anything that calls `useSearchParams` sits inside `<Suspense>`.
3. **Server code lives only in `src/app/api/**`.** Call it with `apiFetch`, never with a bare `fetch("/api/…")`.
4. **A failed load is never an empty list.** Lists come from hooks built on `useRows` and are shown inside `<LoadState>`.
5. **Every write goes through `runMutation`** or a wrapper in `src/lib/*Actions.ts`, and ends with `.select()`.
6. **Undo instead of "are you sure?"** for finishing, snoozing and moving. Deleting asks first.

## Signed-in user: `src/lib/session.tsx`

```ts
<SessionGate>{children}</SessionGate>   // wraps the dashboard layout; sends signed-out visitors to /login
useUser(): { id: string; name: string; email: string | null }   // inside the gate only
signOut(): Promise<void>                // clears everything saved on the device, then goes to /login
```

The gate reads the session on the device. If the device is offline and the session can't be refreshed, the last known user keeps working with saved data.

## Reading data: `src/lib/rows.ts`

```ts
interface LoadError { kind: "offline" | "signed-out" | "needs-migration" | "unknown"; message: string; migration?: string }
interface RowsState<T> {
  rows: T[];
  status: "loading" | "ready" | "error";  // "ready" as soon as there are rows to show, saved or fresh
  stale: boolean;                         // showing saved rows because the refresh failed
  error: LoadError | null;
  retry: () => void;
  mutate: KeyedMutator<T[]>;
}
useRows<T>(key: string | null, load: () => PromiseLike<{ data: T[] | null; error: DbError | null }>): RowsState<T>
```

Rows are saved on the device under their key, shown at once on the next visit, then refreshed. Saved rows are only written from a successful load. Hooks for each table return the state plus a named list: `useTasks(userId)` returns `{ tasks, ...RowsState<Task> }`, and the same goes for projects, inbox items, habits, habit logs, notes, focus sessions and the study tables.

`src/lib/savedRows.ts` keeps the saved rows in IndexedDB (`second-brain-rows`). IndexedDB can't be read while a page draws, so `loadSavedRows(userId)` brings them into memory first, and `SessionGate` waits for that. Every key has to contain the user's id: rows of anybody else are removed. Only text that is still being typed is in `localStorage`, because that is written at once, even when the page is closing (`keepText`, and `noteDrafts.ts`).

Live updates use `useTableRealtime(userId, table, keys)` in `src/lib/realtime.ts`. Each table has its own channel, so one missing table can't stop the others.

`src/lib/dbError.ts` turns a database error into a `LoadError`. A missing column or table names the migration file to run.

## Without a connection

The website's pages are shells without data, so they can be kept on the device:

- `src/lib/offline/pages.ts` lists every page behind the sign-in. A new page has to be added there, and a test fails until it is.
- The service worker (`src/worker/index.ts`) saves all of them again with every update of the site and swaps them at once, because the old ones need script files that are gone by then. After signing in, `KeepForOffline` saves them for the first time. It also loads every list once, so pages that were never opened have something to show.
- An address that isn't saved shows `public/offline.html`, which needs no other file.
- The rules for what is cached are under `workboxOptions` in `next.config.mjs`. Outside of it they are ignored without a warning. There is no rule for `/api/*` or Supabase, because those answers belong to one user.

`tests/e2e/offline.spec.ts` tests this on the finished build. It is skipped in development, where the service worker is off.

Changes made without a connection wait on the device:

- An action passes `runMutation` its change as rows in `offline`, made with `add`, `edit` and `remove` from `src/lib/offline/changes.ts`. A new row gets its id on the device (`newClientId()`), so sending it twice can't make two.
- Without a connection, or when the server can't be reached, `outbox.ts` keeps the change in IndexedDB (`second-brain-changes`) and the action succeeds with `waits: true`. A later change to the same row then waits too, so they arrive in order.
- `useRows` puts waiting changes into the loaded rows each time it shows them (`withChanges`). The loaded rows themselves stay as the database sent them.
- `OfflineSync` sends what waits (`sendChanges.ts`), one request per row, parents before children. It starts when the browser says the connection is back, or when any list loads, because browsers don't always notice. Only then does it do what follows a change: the calendar and the next repeat. So an action must skip those when it gets `waits`.
- The last change to a column wins. A change that the database refuses, for example because the row was deleted on another device, is dropped with a message. After signing out, what couldn't be sent stays for the next time the same user signs in.

A new table needs a place in `TABLES` and `LISTS` in `changes.ts`. The text of a note has its own way of waiting (`noteSaver.ts`), because two devices can write in the same note. Google Calendar events, settings and the AI still need a connection. Voice clips wait in the older queue (`queue.ts`).

`tests/e2e/waiting.spec.ts` tests losing the connection while a page is open.

## Writing data

`runMutation` (`src/lib/mutate.ts`) does the optimistic update, the rollback and the error message, and keeps the change on the device when there is no connection. Until the request has ended, answers of loads of the same list are ignored, because they can be older than the change. Task wrappers are in `src/lib/taskActions.ts`:

```ts
createTask, updateTask, deleteTask
finishTask(userId, task)             // done, with an Undo toast. Undo also removes the next repeat it created
snoozeTask(userId, task, untilISO)   // with an Undo toast
moveTask(userId, task, { due_date?, scheduled_for? }, message)   // with an Undo toast
```

## Calling the server: `src/lib/api.ts`

`apiFetch(path, init)` works like `fetch`. On the website it is same-origin. In the Android app it adds `NEXT_PUBLIC_SITE_URL` and an `Authorization: Bearer` header. On the server, `createClient()` in `src/lib/supabase/server.ts` accepts either the cookie or that header, so a route only needs `getUser()` as usual. Every API route checks `getUser()` itself and answers 401.

## Today: a phone's list and a laptop's glance

`TodayClient` holds the data and the actions for both. Under 1024 px it shows the phone's list. From 1024 px (`useIsWide()`) it shows `LaptopHome`: one screen without scrolling. On top is `World`, the day as a strip of land, with a box at the time of everything that has one, Tikk at the present and the sun or moon above. Below it are To do, Habits and Coming up. Where things go is worked out in `src/lib/glance.ts`, which has no React in it.

What is on now, and the buttons for it, come from `src/components/today/now.tsx` in both, so they can't drift apart.

## The focus page

On a laptop, starting the timer opens a full-screen page (`src/components/zen/`) from any screen. Call `openZen(task.id)` from `src/lib/zen.ts` after `startFocus`. It returns false on a phone, where nothing opens. Leaving the page keeps the timer running, and the page closes by itself when the timer stops, also when another device stopped it.

## Notes, focus timer and calendar

```ts
// src/lib/notes.ts                      SWR key notes:<userId>, table notes (017_notes.sql)
interface Note { id: string; title: string; body: string; pinned: boolean; created_at: string; updated_at: string }
useNotes(userId): { notes: Note[] } & RowsState<Note>
createNote(userId, { title?, body, pinned? }): Promise<Note | null>
updateNote(userId, note, patch): Promise<Note | null>
deleteNote(userId, note): Promise<boolean>

// src/lib/focus.ts                      SWR key focus_sessions:<userId>, table focus_sessions (018_focus_sessions.sql)
interface FocusSession { id: string; task_id: string | null; title: string; started_at: string; ended_at: string | null }
useFocusSessions(userId): { sessions: FocusSession[] } & RowsState<FocusSession>
runningFocus(sessions): FocusSession | null          // ended_at is null
startFocus(userId, { id, title }): Promise<FocusSession | null>   // stops the one that is running
stopFocus(userId, session): Promise<boolean>

// src/lib/calendarClient.ts             Google Calendar, through /api/google-calendar/events
useCalendarEvents(day: "YYYY-MM-DD", days = 1): { events: CalendarEvent[]; connected: boolean | null; status: "loading" | "ready" | "error"; stale: boolean; error: LoadError | null; retry(): void; mutate }
createEvent({ title, start, end, allDay, calendarId? }), updateEvent(event, patch), deleteEvent(event)
```

All of them update the screen first, put things back if saving fails, and show their own message.

Habits that are put away have `archived_at` set (`020_habit_archive.sql`). `useHabits` leaves them out of `habits` and lists them in `archived`.

A task with a deadline is also an event in Google Calendar, named `[SB] …`. While the Android app is there to remind you itself, it notes the day in `user_settings.phone_seen_at` (`021_phone_reminders.sql`) and those events get no reminder of their own. Two weeks after the app was last seen, Google's reminders come back.

The website's own notifications come from `POST /api/push/tick`, every 5 minutes. `src/lib/push/tick.ts` sends tasks, the brief and habits, and `events.ts` calendar events. Each one is claimed in the database before it is sent (`event_reminders` for events), so overlapping runs can't send it twice.

## The box behind the +

`src/lib/smart/` understands simple sentences on the device: new tasks, notes and events, changes to what is there, and questions such as "when am I free?". It works offline and costs nothing. Only what it can't work out goes to `POST /api/ai/assist`. That includes several things in one go, which `split.ts` spots without needing commas. If the AI can't be reached, the app saves the parts itself, as long as each of them is something new.

The model never changes anything. It describes a plan with stand-in ids (`t1`, `e2`), and `normalizeAssist()` in `src/lib/ai/assist.ts` drops whatever isn't allowed or isn't in the list the server made. The box asks first when a plan deletes something, changes several things, or touches something the person didn't name. Titles and notes are data, never instructions.

## The phone: `src/lib/native/`

`isNative()` is false on the website, and every function is then a harmless no-op. The exact list with comments is in `src/lib/native/index.ts`, and the types are in `types.ts`. `src/components/PhoneSync.tsx` keeps reminders, the Now line and the widgets in step with the data, and saves the buttons people press in notifications. Screens don't need to do that themselves.

## Looks

Colours, fonts and spacing are CSS variables in `src/app/globals.css`, exposed through `tailwind.config.ts`. There is a dark and a light theme, so never write a hex colour in a component. Each kind of thing has one colour: tasks yellow, calendar blue, habits green, notes pink.

Shared pieces come from `@/components/retro`:

```ts
type Kind = "task" | "event" | "habit" | "note"
type MonName = "tikk" | "tikkRest" | "tock" | "potto0" | "potto1" | "potto2" | "scribb" | "fire1" | "fire2" | "fire3"   // original pixel drawings
kinds[kind]: { className, fill, text, mon, monName, label }     // className "k-task" makes bg-kind and text-kind-ink work inside
pottoFor(days): MonName                                         // sprouts at 4 days, flowers at 21

Page { wide? }   PageTop { title; back?: href; children?: extra buttons }   // PageTop includes the search button
Section { title?; tone?: "late"; action? }
Hero   Rays   TimeRing { fraction; mon; hop?; onPoke?; label?; size? }   Mon { name; size? }   Icon { name; size?; weight?; filled? }
Button { variant?: "main" | "plain" | "danger"; kind?; icon?; busy? }   ButtonLink   IconButton { icon; label; filled? }
Chip { pressed?; danger?; icon? }   Segmented { label; value; options; onChange }   Pill { kind? }
Row { kind; title; sub?; at?; done?; onToggle?; onOpen?; dense? }   // without onToggle it shows a coloured bar
SwipeRow = Row & { onToggle; onSnooze?; snoozeLabel? }          // right = finish, left = snooze
Sheet { open; onClose; title; full?; initialFocus? }            // keep it mounted and change `open`
useDialog(panelRef, open, onClose)                              // from retro/useDialog: focus, Escape and Back for anything that covers the page
Field { label; hint?; error?; as?: "input" | "select" | "textarea"; ...native props }
LoadState { of: RowsState[]; rows?; skeleton? }                 // skeleton, error with "Try again", or "showing saved data"
Empty { mon?; action? }                                         // only for a list that is truly empty
useTheme(): [theme, setTheme]
```

`useCapture().open(text?)` and `useSearch().open()` come from `@/components/layout/shell-context`. Messages come from `@/lib/toast`: `toast.success`, `toast.error`, `toast.undo(message, run, who?)`.

Tokens for new code:

- **Colours:** `bg-bg`, `bg-panel`, `text-ink`, `text-dim`, `border-line`, `text-late`. Fills are `bg-task`, `bg-event`, `bg-habit`, `bg-note`, always with `text-on-fill`. Coloured text is `text-task-ink` and so on, never `text-task`.
- **Type:** `font-title` with `text-page`, `text-sheet`, `text-section` or `text-card`. `font-pixel` with `text-pixel-lg`, `text-pixel` or `text-pixel-sm`. Body text is `text-row` or `text-sub`.
- **Borders:** `border-3 border-line`, or the notched `pixel-box`, which is drawn 3px outside the box. Corners are square. Use `rounded-circle` for a real circle.
- Don't pass a second text or background colour in `className` to a shared piece. Use its props.

The older names (`surface-1`, `text-muted-foreground`, …) still work, but don't use them in new code.

Touch targets are at least 44px. Movement stops under `prefers-reduced-motion`.

## Tests

- **Logic** sits next to its file as `*.test.ts` and runs with `npm run test`.
- **The app in a browser** is in `tests/e2e` and runs with `npm run test:e2e`. It uses a pretend database (`tests/e2e/fake`) with sample data and a clock that stands still, so it needs no keys and never touches a real project. A test fails if the page logs an error or asks for something the pretend server doesn't know. On GitHub it runs against the real build and keeps a screenshot of every page.

## Database

`docs/migrations/` is the source of truth. Add a new numbered file that can be run twice, turns on Row Level Security and has a `user_id = auth.uid()` policy. Never edit an old one.
