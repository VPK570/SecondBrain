# Roadmap

A short, honest list of where things stand. There are no dates, because this is a one-person project. For details, or to suggest something, see the [open issues](https://github.com/VPK570/SecondBrain/issues).

## Works today

- Sign-in with Google or an email link, with each person's data kept separate
- One box behind the **+** for tasks, notes, events, changes and questions, by typing or voice
- Today page with the current task, what comes next, and morning and evening check-ins
- Calendar with your tasks and Google Calendar events, where you can add and move both
- Tasks with repeats, checklists, priorities and estimates
- Projects with a board and notes
- Notes, and a search across everything
- Habits, a focus timer, study tracker and a page of what you finished
- Dark and light theme
- Android app with reminders that work offline, widgets, a scroll pause and screen time
- Notifications on the website, with quiet hours
- JSON export and encrypted weekly backups

## Next

The big rewrite has just gone live, so the first job is finding out what doesn't work well in daily use. [Bug reports](https://github.com/VPK570/SecondBrain/issues/new/choose) help most, above all from Android phones other than Samsung.

## Maybe later

- Importing from other task apps
- More export formats
- More languages, and dates in your own format
- Tags
- Reading list and learning goals

## Not planned for now

- Money tracking
- An iPhone app. The web app can be added to the Home Screen instead

## How the database is documented

[`docs/migrations`](migrations) is the source of truth for the tables. The [plan for tasks T1 to T15](DAILY_DRIVER_PLAN.md), which some commit messages mention, is finished and kept for reference.
