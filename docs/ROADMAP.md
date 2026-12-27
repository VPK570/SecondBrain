# Roadmap

A short, honest list of where things stand. There are no dates, because this is a one-person project. For details, or to suggest something, see the [open issues](https://github.com/VPK570/SecondBrain/issues).

## Works today

- Sign-in with Google or an email link, with each person's data kept separate
- Inbox and quick capture, by typing or voice, also offline
- AI sorting, with a Review page for uncertain tasks
- Today page with a daily brief, calendar events and habits
- Tasks with repeats, checklists, priorities and estimates
- Projects with a board, a list and notes
- Habits, study tracker and simple statistics
- Google Calendar: tasks go to your calendar, and your events show on Today
- Push notifications with quiet hours
- JSON export and encrypted weekly backups

## Being worked on

These touch most screens, so please ask in an issue before you change them.

- New look and navigation, including a light theme
- Clear messages when something can't load, instead of an empty list
- A calendar page where you can add and move events
- A notes page with search
- An Android app with reminders that work offline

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
