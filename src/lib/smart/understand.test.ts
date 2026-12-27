import { describe, expect, it } from "vitest";
import { dayKey } from "@/lib/dates";
import { isAllDayValue } from "@/lib/recurrence";
import { at, context, NOW, task } from "./fixtures";
import type { AnswerPlan, ChangePlan, SavePlan, SmartContext, SmartPlan, UnclearPlan } from "./types";
import { planAs, splitPlan, understand } from "./understand";

const ctx = context();

/** "2026-12-31 17:00" on the wall clock, "2026-12-31" for a whole day. */
function local(value: string | null | undefined): string | null {
  if (!value) return null;
  if (isAllDayValue(value)) return value.slice(0, 10);
  const d = new Date(value);
  return `${dayKey(d)} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

const plan = (text: string, c: SmartContext = ctx) => understand(text, c) as SmartPlan;
const saved = (text: string, c: SmartContext = ctx) => {
  const p = plan(text, c) as SavePlan;
  expect(p.kind, `${text} -> ${JSON.stringify(p)}`).toBe("save");
  return p.things[0];
};
const changed = (text: string, c: SmartContext = ctx) => {
  const p = plan(text, c) as ChangePlan;
  expect(p.kind, `${text} -> ${JSON.stringify(p)}`).toBe("change");
  return p.changes.map((x) => ({ ...x, item: x.item.id }));
};
const answered = (text: string, c: SmartContext = ctx) => {
  const p = plan(text, c) as AnswerPlan;
  expect(p.kind, `${text} -> ${JSON.stringify(p)}`).toBe("answer");
  return p;
};
const unclear = (text: string, c: SmartContext = ctx) => {
  const p = plan(text, c) as UnclearPlan;
  expect(p.kind, `${text} -> ${JSON.stringify(p)}`).toBe("unclear");
  return p;
};

describe("saving", () => {
  // Titles are only checked where they don't depend on which small words parseQuickAdd leaves behind.
  it.each([
    ["call mom tomorrow 5pm", "2026-12-31 17:00"],
    ["call mom at 5", "2026-12-30 17:00"],
    ["call mom at 9", "2026-12-30 21:00"],
    ["dentist tomorrow at 5", "2026-12-31 17:00"],
    ["wake up at 6 tomorrow", "2026-12-31 06:00"],
    ["submit lab record by friday", "2027-01-01"],
    ["exam day after tomorrow at 9", "2027-01-01 09:00"],
    ["pay rent on the 1st", "2027-01-01"],
    ["pay fee by the 31st at 5", "2026-12-31 17:00"],
    ["submit form 30 dec", "2026-12-30"],
    ["gym tommorow", "2026-12-31"],
    ["call at half past 5", "2026-12-30 17:30"],
    ["check the oven in 20 minutes", "2026-12-30 16:42"],
    ["remind me tomorrow to water plants", "2026-12-31"],
    ["hey tikk, can you please remind me to call dad friday 6pm", "2027-01-01 18:00"],
    ["buy sun cream", null],
    ["read 30 min", null],
    ["50 pushups", null],
    ["meet at 5 places", null],
    ["i need to email prof about the extension", null],
    ["show mom the photos", null],
    ["how to fix bike chain", null],
    ["free up disk space", null],
    ["note taking app research", null],
    ["idea generation for the club", null],
  ])("%s is a task", (text, due) => {
    const thing = saved(text);
    expect(thing.type).toBe("task");
    expect(local(thing.due_date)).toBe(due);
  });

  it("strips what was only said to be polite", () => {
    expect(saved("hey tikk, please add milk to my list").title).toBe("Milk");
    expect(saved("remember to buy eggs").title).toBe("Buy eggs");
    expect(saved("don't forget to submit the form").title).toBe("Submit the form");
  });

  it.each([
    ["note: ideas for the essay", "note", "Ideas for the essay"],
    ["note to self: warden is away", "note", "Warden is away"],
    ["remember the wifi password is x", "note", "The wifi password is x"],
    ["the warden's number is 98765", "note", "The warden's number is 98765"],
    ["idea: a map of campus shortcuts", "idea", "A map of campus shortcuts"],
    ["note: move gym to friday", "note", "Move gym to friday"],
  ])("%s is a note", (text, type, title) => {
    expect(saved(text)).toMatchObject({ type, title, due_date: null });
  });

  it("keeps a long paste as a note, with every word", () => {
    const long = `${"Lecture seven was about paging. ".repeat(60)}The end.`;
    expect(saved(long)).toMatchObject({ type: "note", title: "", details: long });
  });

  it.each([
    ["stretch every day at 7am", "daily", "2026-12-31 07:00"],
    ["drink water every day at 6pm", "daily", "2026-12-30 18:00"],
    ["standup every weekday at 9:30", "weekdays", "2026-12-31 09:30"],
    ["water plants every sunday", "weekly:0", "2027-01-03"],
    ["yoga on tuesdays and thursdays 6pm", "weekly:2,4", "2026-12-31 18:00"],
    ["pay rent monthly on the 5th", "monthly:5", "2027-01-05"],
  ])("%s repeats", (text, rule, due) => {
    const thing = saved(text);
    expect(thing.recurrence_rule).toBe(rule);
    expect(local(thing.due_date)).toBe(due);
  });

  it("makes an event from a stretch of time, if there is a calendar", () => {
    const thing = saved("meeting with sam tomorrow 2-3pm");
    expect([thing.type, local(thing.due_date), local(thing.end)]).toEqual(["event", "2026-12-31 14:00", "2026-12-31 15:00"]);
    expect(saved("meeting with sam tomorrow 2-3pm", context({ calendarConnected: false }))).toMatchObject({ type: "task", estimated_minutes: 60 });
    expect(saved("add dentist to my calendar friday 4pm").type).toBe("event");
  });

  it("reads priority and project, and says when a project doesn't exist", () => {
    expect(saved("submit form tomorrow !high #school")).toMatchObject({ priority: "high", project_id: "school" });
    expect((plan("buy pens #nope") as SavePlan).hint).toContain("nope");
  });
});

describe("near midnight and the end of the month", () => {
  const late = context({ now: new Date(2027, 0, 31, 23, 50) });
  it.each([
    ["call mom tomorrow", "2027-02-01"],
    ["call mom tomorrow 5pm", "2027-02-01 17:00"],
    ["check the oven in 20 minutes", "2027-02-01 00:10"],
    ["exam day after tomorrow", "2027-02-02"],
    ["pay rent on the 1st", "2027-02-01"],
    ["pay rent on the 31st", "2027-01-31"],
    ["gym at 9", "2027-02-01 09:00"],
  ])("%s", (text, due) => expect(local(saved(text, late).due_date)).toBe(due));

  it("skips months that don't have the day", () => {
    expect(local(saved("pay rent on the 31st", context({ now: new Date(2027, 1, 1, 10) })).due_date)).toBe("2027-03-31");
  });
});

describe("changing", () => {
  it.each([
    ["move gym to Friday", "gym", { day: "2027-01-01", minutes: null }],
    ["can you move the gym to friday?", "gym", { day: "2027-01-01", minutes: null }],
    ["mvoe gym to friday", "gym", { day: "2027-01-01", minutes: null }],
    ["move gym to 6", "gym", { day: null, minutes: 18 * 60 }],
    ["move gym to tomorrow evening", "gym", { day: "2026-12-31", minutes: 18 * 60 }],
    ["set gym to 7", "gym", { day: null, minutes: 19 * 60 }],
    ["postpone dentist to monday 5pm", "dentist", { day: "2027-01-04", minutes: 17 * 60 }],
    ["push gym by an hour", "gym", { day: "2026-12-30", minutes: 19 * 60 }],
    ["move the project call 15 min earlier", "call", { day: "2026-12-30", minutes: 17 * 60 }],
    ["push maths sheet by 2 days", "maths", { day: "2027-01-02", minutes: null }],
  ])("%s", (text, item, to) => expect(changed(text)).toEqual([{ action: "move", item, to }]));

  it.each([
    ["finish the maths sheet", "maths"],
    ["finsh the maths sheet", "maths"],
    ["finished the library books", "books"],
    ["I've finished the essay", "essay"],
    ["gym done", "gym"],
    ["done with maths sheet", "maths"],
    ["mark essay outline as done", "essay"],
    ["finished meditate", "meditate"],
  ])("%s", (text, item) => expect(changed(text)).toEqual([{ action: "finish", item }]));

  it("moves several at once", () => {
    const both = [{ action: "move", item: "gym", to: { day: "2026-12-31", minutes: null } }, { action: "move", item: "mom", to: { day: "2026-12-31", minutes: null } }];
    expect(changed("push everything after 6 to tomorrow")).toEqual(both);
    expect(changed("push today's tasks to tomorrow")).toEqual(both);
    expect(changed("reschedule all overdue tasks to today").map((c) => c.item)).toEqual(["books", "mail"]);
    expect(answered("push everything after 10pm to tomorrow").title).toContain("No tasks after 10:00 pm");
  });

  it("deletes, renames and snoozes", () => {
    expect(changed("delete gym")).toEqual([{ action: "delete", item: "gym" }]);
    expect(changed("cancel the project call")).toEqual([{ action: "delete", item: "call" }]);
    expect(changed("delete note about wifi")).toEqual([{ action: "delete", item: "wifi" }]);
    expect(changed("rename gym to swimming")).toEqual([{ action: "edit", item: "gym", edit: { title: "Swimming" } }]);
    expect(changed("snooze gym for an hour")).toEqual([{ action: "snooze", item: "gym", until: at(0, 17, 22) }]);
    expect(unclear("delete everything").options).toEqual([]);
  });

  it.each([
    "finish line photos",
    "finish reading chapter 4",
    "finnish homework tomorrow",
    "move house on Friday",
    "move notes to drive",
    "cancel gym membership",
    "cancel netflix",
    "remove old photos",
    "drop off parcel",
    "change password",
    "push ups 20 minutes",
    "get hair done",
    "set alarm for 7am",
    "complete the form for Riya",
  ])("%s changes nothing that exists", (text) => expect(saved(text).type).toBe("task"));

  it("asks when two tasks have similar names", () => {
    expect(unclear("move physics to friday").options.map((o) => o.label).sort()).toEqual(["Physics lab report", "Physics problem set"]);
    // Finishing could also be a new task.
    expect(unclear("finish physics").options.map((o) => o.label)).toContain("Save as a task");
    expect(unclear("finish essay").options[0].label).toBe("Essay outline");
    const twins = context({ tasks: [task("a", "Maths sheet", "2026-12-31"), task("b", "Maths sheet corrections", null)] });
    expect(changed("finish maths sheet", twins)).toEqual([{ action: "finish", item: "a" }]);
    const same = context({ tasks: [task("a", "Gym", at(0, 18)), task("b", "Gym", at(2, 18))] });
    expect(unclear("move gym to sunday", same).options.map((o) => o.label)).toEqual(["Gym, today 6:00 pm", "Gym, Friday 6:00 pm"]);
  });

  it("asks when a short name is misspelled, or a new plan is as likely", () => {
    expect(unclear("move gmy to friday").options.map((o) => o.label)).toEqual(["Gym"]);
    expect(unclear("make gym 7pm").options).toHaveLength(2);
    expect(unclear("finish maths sheet by friday").options).toHaveLength(2);
    expect(unclear("move gym to friday?").options[0].label).toBe("Yes, do it");
    expect(unclear("postpone dentist").options.map((o) => o.label)).toEqual(["Tomorrow", "Monday"]);
  });

  it("asks Gemini about names it can't find, and never guesses", () => {
    expect(unclear("move my workout to friday")).toMatchObject({ askAi: true });
    expect(unclear("move call with sam to friday")).toMatchObject({ askAi: true });
    expect(unclear("i finished it")).toMatchObject({ askAi: true });
  });

  it("doesn't touch events that can't be changed, or habits that are done", () => {
    const [call] = ctx.events;
    const locked = context({ events: [{ ...call, lock: "invited" }] });
    expect(unclear("move project call to friday", locked).title).toContain("can't change");
    expect(answered("finished read 20 pages").title).toContain("already done");
  });

  it("changes nothing while the tasks haven't loaded", () => {
    const loading = context({ tasks: [], ready: { ...ctx.ready, tasks: false } });
    expect(unclear("finish the maths sheet", loading)).toMatchObject({ askAi: false });
    expect(answered("what should I do now?", loading).title).toContain("can't see your tasks");
  });
});

describe("asking", () => {
  it.each([
    ["what should I do now?", "Renew library books"],
    ["whats next", "Renew library books"],
    ["i have 20 minutes what can i do", "Reply to internship email fits"],
    ["what fits in the next hour", "Physics lab report fits"],
    ["am i free", "You're free until 5:15 pm"],
    ["when do i have 2 hours free tomorrow?", "You have 2 h free"],
    ["when am i free for an hour this week", "You have 1 h free"],
    ["am I free on Thursday afternoon?", "Partly free tomorrow afternoon"],
    ["free thursday evening", "You're free tomorrow evening"],
    ["am i free tomorrow at 3", "You have Dentist then"],
    ["i wonder if i'm free on saturday", "You're free on Saturday"],
    ["what did I do this week?", "2 tasks done this week"],
    ["what i did today", "1 task done today"],
    ["what did i do last week", "Nothing ticked off last week"],
    ["what's on tomorrow", "2 things tomorrow"],
    ["tomorrow", "2 things tomorrow"],
    ["plan for friday", "1 thing on Friday"],
    ["anything due tomorow", "1 task tomorrow"],
    ["do i have any classes on friday", "1 event on Friday"],
    ["what's overdue", "2 tasks overdue"],
    ["how many tasks do i have", "8 open tasks"],
    ["which habits are left?", "1 habit left today"],
    ["did i finish the maths sheet?", "Not yet, Maths sheet is still open"],
    ["did i pay the hostel fee", "Yes, Pay hostel fee is done"],
    ["did I meditate today?", "Not yet, Meditate is still open"],
    ["when is the dentist", "Tomorrow 3:00 pm"],
    ["when's my essay due", "Saturday"],
    ["gym?", "Today 6:00 pm"],
    ["what's my next class", "Operating systems class"],
    ["how long did i study today?", "50 min today"],
    ["how much time did i spend on maths this week", "50 min on maths this week"],
    ["what's the wifi password", "Wifi"],
  ])("%s", (text, title) => expect(answered(text).title).toBe(title));

  it("opens the task it talks about", () => {
    expect(answered("what should I do now?").open).toMatchObject({ kind: "task", id: "books" });
    expect(answered("when is the dentist").open).toBeUndefined();
  });

  it("names what is on now and what follows", () => {
    const during = answered("what now", context({ now: new Date(2026, 11, 30, 17, 30) }));
    expect(during.title).toBe("Project call");
    expect(during.lines.slice(0, 2)).toEqual(["30 min left.", "Then Gym at 6:00 pm."]);
  });

  it("never calls someone free without having seen the calendar", () => {
    const off = answered("am i free tomorrow at 3", context({ events: [], ready: { ...ctx.ready, events: false }, calendarConnected: null }));
    expect(off.title).not.toMatch(/free/i);
    expect(off.lines.join()).toContain("couldn't load your calendar");
    expect(answered("am i free on 20 jan").lines.join()).toContain("can't see your calendar that far");
    expect(answered("do i have classes on friday", context({ calendarConnected: false })).title).toContain("can't see your calendar");
  });

  it("passes on what the lists can't answer", () => {
    expect(unclear("should i start with physics or maths?")).toMatchObject({ askAi: true, question: true });
    expect(unclear("what is the capital of france?")).toMatchObject({ askAi: true, question: true });
  });
});

describe("unclear", () => {
  it("asks about single words", () => {
    expect(unclear("milk").options.map((o) => o.label)).toEqual(["Task", "Note"]);
    expect(unclear("???").askAi).toBe(false);
    expect(understand("   ", ctx)).toBeNull();
  });
  it("sends several things at once to Gemini", () => {
    expect(unclear("buy milk tomorrow and call dad on friday").askAi).toBe(true);
    expect(unclear("essay\nlab report\ncall dad friday").askAi).toBe(true);
  });
  it.each([
    "buy milk and call mom",
    "remind me to pay the rent and email the professor",
    "i need to finish the report by friday and book a train ticket",
    // Finishing the sheet is only half of what was said.
    "finish the maths sheet and remind me to call dad",
  ])("doesn't squeeze “%s” into one task", (text) => {
    expect(unclear(text)).toMatchObject({ askAi: true, title: "That sounds like more than one thing" });
  });
  it("splits new things itself when Gemini can't be reached", () => {
    const parts = splitPlan("hey tikk, tomorrow i have to submit the dbms assignment then call dad at 5 and also buy groceries", ctx)!;
    expect(parts.things.map((thing) => [thing.title, thing.type, local(thing.due_date)])).toEqual([
      ["Submit the dbms assignment", "task", "2026-12-31"],
      ["Call dad", "task", "2026-12-31 17:00"],
      ["Buy groceries", "task", "2026-12-31"],
    ]);
    expect(splitPlan("buy milk and eggs", ctx)).toBeNull();
    // One part would change something, and that needs more than a guess.
    expect(splitPlan("finish the maths sheet and remind me to call dad", ctx)).toBeNull();
    expect(splitPlan("buy milk and delete the gym task", ctx)).toBeNull();
  });
  it("lets the user decide the kind", () => {
    expect((planAs("note", "call mom tomorrow", ctx) as SavePlan).things[0]).toMatchObject({ type: "note", title: "Call mom tomorrow" });
    expect((planAs("task", "note: call mom tomorrow", ctx) as SavePlan).things[0]).toMatchObject({ type: "task", due_date: "2026-12-31" });
  });
});

it("changes nothing it was given", () => {
  const before = JSON.stringify(ctx);
  ["move gym to friday", "what now", "push everything to tomorrow", "call mom"].forEach((t) => understand(t, ctx));
  expect(JSON.stringify(ctx)).toBe(before);
  expect(NOW.getMinutes()).toBe(22);
});
