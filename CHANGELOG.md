# Changelog

What has changed in Second Brain, newest first. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). There are no numbered releases yet, so entries are grouped by the date they reached `main`.

## [Unreleased]

### Added

- A home page of its own for laptops, with the whole day at a glance, and a full-screen focus timer ([#39](https://github.com/VPK570/SecondBrain/pull/39)).
- Every page opens without internet ([#40](https://github.com/VPK570/SecondBrain/pull/40)). What you add, change, tick off or delete there waits on the device and is sent when you're back online.

### Changed

- Say or type several things in one go, and each is saved on its own, also without commas. If the AI can't be reached, the app splits them itself.
- "Umm" and "uhh" are left out. When you change your mind halfway ("at 5, no wait, 6"), the AI works out what you settled on, and nothing is saved or changed on a guess.
- On Android, listening no longer stops at a short pause, if the phone's speech service allows it.

### Fixed

- Everything that uses AI works again: the **+** box, voice on the website, sorting the Inbox and the daily brief.
- "What to study first" puts topics you haven't looked at for a while on top, not the one you just studied. Exams that are over no longer count ([#20](https://github.com/VPK570/SecondBrain/issues/20)).
- Adding "pay rent by friday and email sam" no longer leaves a stray "by" in the title ([#21](https://github.com/VPK570/SecondBrain/issues/21)).

## 2026-12-27

A new look, faster loading and an Android app ([#33](https://github.com/VPK570/SecondBrain/pull/33)). Run migrations 017 to 021 before deploying it.

### Added

- A calendar page. Add, move and delete Google Calendar events, and drag tasks onto a free time.
- A notes page, and a search across tasks, notes, projects and events.
- One box behind the **+** that adds, changes and finds things. Simple sentences work without AI.
- Morning and evening check-ins, a focus timer, and a Done page that shows where your time went.
- An Android app: reminders that work offline, a "Now / Next" line, widgets, a scroll pause, screen time and voice.
- A light theme.
- Undo after finishing, snoozing or moving a task.
- Browser tests that use a pretend database, and an architecture guide.
- Guides for contributors: contributing guide, code of conduct, security policy, issue forms and a pull request template.
- This changelog.

### Changed

- A retro look with original pixel creatures, on every page.
- Pages open at once with the data saved on your device, then refresh.
- Next.js 15 and React 19.
- The README now has a full setup guide.
- The roadmap matches what the app does today.

### Fixed

- A list that can't be loaded now says so, and names the missing database update, instead of looking empty.

### Security

- Next.js 14 is replaced, which closes several security holes in it.

## 2026-12-24

### Security

- Weekly database backups are encrypted before they are uploaded. They need a `BACKUP_PASSPHRASE` secret.

## 2026-12-21

A large update to make the app dependable enough for daily use ([#18](https://github.com/VPK570/SecondBrain/pull/18)). Run migrations 010 to 016 before deploying it.

### Added

- Quick add that understands dates, priorities and projects, such as `call mom tomorrow 5pm !high #home`.
- Voice capture and AI sorting with Gemini, with a daily limit per person. Uncertain tasks go to Review.
- Repeating tasks: daily, on weekdays, weekly or monthly.
- Google Calendar events on the Today page, from the calendars you choose.
- A daily brief, with a plain version when AI is off or fails.
- Push notifications for task reminders, the morning brief and habits, with quiet hours.
- Offline capture. Items wait on the device and are sent when the connection returns.
- Sharing links and text to the Inbox from Android, and home screen shortcuts.
- JSON export in Settings, and a weekly database backup workflow.

### Changed

- Every write goes through one helper that undoes the change on screen and shows a message if it fails.

### Security

- Google refresh tokens moved to a table that only the server can read.
- Connecting Google Calendar now checks a `state` value to stop forged requests.
- The service worker no longer caches `/api/*` responses.

## 2026-12-15

### Added

- A mobile-first redesign: bottom navigation, quick capture, Inbox, Today, task details and a More page ([#16](https://github.com/VPK570/SecondBrain/pull/16)).
- Checklists and time estimates on tasks.
- MIT license ([#17](https://github.com/VPK570/SecondBrain/pull/17)).

## 2026-09-14

### Added

- Edit and delete for projects, study subjects and topics.

### Fixed

- Writes blocked by Row Level Security are now reported instead of failing silently.
- Adding a task from the task list no longer fails because of a missing user id.

## 2026-09-13

### Added

- Tasks with a due date can be added to Google Calendar.

## 2026-09-06

### Added

- Assessments and assignments shown in the Inbox ([#6](https://github.com/VPK570/SecondBrain/pull/6)).

## 2026-09-05

### Added

- Habit tracker with a daily checklist, a month view and streaks ([#7](https://github.com/VPK570/SecondBrain/pull/7)).

### Changed

- CI runs on Node.js 22, and Vercel handles deployments.

## 2026-08-30

### Added

- Study tracker with subjects, topics, revision, assessments and assignments.

### Fixed

- Rich text notes load correctly when the database returns them already parsed.

## 2026-08-29

### Changed

- Lists are cached in the browser and update live through Supabase Realtime.

## 2026-08-28

### Added

- A page for all tasks, with status and priority filters.
- Drag and drop on the project board, and a rich text editor for task details.

## 2026-08-20

### Added

- Unit tests, end-to-end tests and a CI workflow.

## 2026-08-17

### Added

- First version: sign-in with Google or an email link, dashboard, tasks, projects and an installable app.

[Unreleased]: https://github.com/VPK570/SecondBrain/commits/main
