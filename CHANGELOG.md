# Changelog

What has changed in Second Brain, newest first. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). There are no numbered releases yet, so entries are grouped by the date they reached `main`.

## [Unreleased]

### Added

- Guides for contributors: contributing guide, code of conduct, security policy, issue forms and a pull request template.
- This changelog.

### Changed

- The README now has a full setup guide, including the table permissions that new Supabase projects need.
- The roadmap matches what the app does today.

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
