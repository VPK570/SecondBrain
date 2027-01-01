import { describe, expect, it } from "vitest";
import { formatDueChip, matchProject, parseQuickAdd, toLocalDateString } from "./parseQuickAdd";

// Wednesday 17 Dec 2025, 10:00 local time.
const NOW = new Date(2025, 11, 17, 10, 0, 0);
const projects = [
  { id: "p1", title: "School" },
  { id: "p2", title: "Second Brain" },
  { id: "p3", title: "Home Admin" },
];

const local = (y: number, m: number, d: number) => toLocalDateString(new Date(y, m - 1, d));

describe("parseQuickAdd", () => {
  it("returns plain text untouched", () => {
    const r = parseQuickAdd("Buy milk", projects, NOW);
    expect(r).toMatchObject({ title: "Buy milk", dueDate: null, priority: null, project: null });
  });

  it("parses 'tomorrow' as an all-day date", () => {
    const r = parseQuickAdd("Call mom tomorrow", projects, NOW);
    expect(r.title).toBe("Call mom");
    expect(r.dueDate).toBe(local(2025, 12, 18));
    expect(r.hasTime).toBe(false);
  });

  it("parses 'tomorrow 5pm' with a time", () => {
    const r = parseQuickAdd("Call mom tomorrow 5pm", projects, NOW);
    expect(r.hasTime).toBe(true);
    const d = new Date(r.dueDate!);
    expect(toLocalDateString(d)).toBe(local(2025, 12, 18));
    expect(d.getHours()).toBe(17);
  });

  it("parses weekday names forward", () => {
    const r = parseQuickAdd("Gym fri", projects, NOW);
    expect(r.dueDate).toBe(local(2025, 12, 19));
    expect(r.title).toBe("Gym");
  });

  it("treats a past weekday as next week", () => {
    const r = parseQuickAdd("Review monday", projects, NOW);
    expect(r.dueDate).toBe(local(2025, 12, 22));
  });

  it("parses 'today' and 'tonight'", () => {
    expect(parseQuickAdd("Read today", projects, NOW).dueDate).toBe(local(2025, 12, 17));
    const tonight = parseQuickAdd("Read tonight", projects, NOW);
    const day = tonight.hasTime ? toLocalDateString(new Date(tonight.dueDate!)) : tonight.dueDate;
    expect(day).toBe(local(2025, 12, 17));
  });

  it("parses explicit dates and rolls them forward", () => {
    expect(parseQuickAdd("Pay rent Jan 1", projects, NOW).dueDate).toBe(local(2026, 1, 1));
    expect(parseQuickAdd("Exam 3 dec", projects, NOW).dueDate).toBe(local(2026, 12, 3));
  });

  it("parses 'in 3 days' and 'next week'", () => {
    expect(parseQuickAdd("Follow up in 3 days", projects, NOW).dueDate).toBe(local(2025, 12, 20));
    expect(parseQuickAdd("Plan trip next week", projects, NOW).dueDate).not.toBeNull();
  });

  it("strips dangling connectors", () => {
    expect(parseQuickAdd("Submit essay by friday", projects, NOW).title).toBe("Submit essay");
    expect(parseQuickAdd("Dentist on Monday", projects, NOW).title).toBe("Dentist");
  });

  it("strips the connector when the date is in the middle", () => {
    const title = (text: string) => parseQuickAdd(text, projects, NOW).title;
    expect(title("pay rent by friday and email sam")).toBe("pay rent and email sam");
    expect(title("submit form due tomorrow with photo")).toBe("submit form with photo");
    expect(title("hand in essay due by friday !high")).toBe("hand in essay");
  });

  it("keeps the same words where they don't lead to the date", () => {
    const title = (text: string) => parseQuickAdd(text, projects, NOW).title;
    expect(title("stand by me tomorrow")).toBe("stand by me");
    expect(title("tomorrow find out who the gift is for")).toBe("find out who the gift is for");
  });

  it("parses priority tokens", () => {
    expect(parseQuickAdd("Fix bug !high", projects, NOW)).toMatchObject({ title: "Fix bug", priority: "high" });
    expect(parseQuickAdd("Fix bug !2", projects, NOW).priority).toBe("medium");
    expect(parseQuickAdd("!low tidy desk", projects, NOW)).toMatchObject({ title: "tidy desk", priority: "low" });
    expect(parseQuickAdd("Fix bug !!!", projects, NOW).priority).toBe("high");
  });

  it("keeps unknown !tokens in the title", () => {
    expect(parseQuickAdd("Wow !important", projects, NOW)).toMatchObject({ title: "Wow !important", priority: null });
  });

  it("matches projects by #tag, ignoring case, spaces and dashes", () => {
    expect(parseQuickAdd("Essay #school", projects, NOW).project?.id).toBe("p1");
    expect(parseQuickAdd("Bug #second-brain", projects, NOW).project?.id).toBe("p2");
    expect(parseQuickAdd("Taxes #home", projects, NOW).project?.id).toBe("p3");
  });

  it("reports unknown #tags and leaves them in the title", () => {
    const r = parseQuickAdd("Thing #nope", projects, NOW);
    expect(r.project).toBeNull();
    expect(r.unknownProject).toBe("nope");
    expect(r.title).toBe("Thing #nope");
  });

  it("combines everything", () => {
    const r = parseQuickAdd("Submit physics lab tomorrow 9am !high #school", projects, NOW);
    expect(r.title).toBe("Submit physics lab");
    expect(r.priority).toBe("high");
    expect(r.project?.id).toBe("p1");
    expect(new Date(r.dueDate!).getHours()).toBe(9);
  });

  it("handles empty input", () => {
    expect(parseQuickAdd("   ", projects, NOW).title).toBe("");
  });
});

describe("matchProject", () => {
  it("prefers an exact match over a prefix", () => {
    const list = [
      { id: "a", title: "Home Admin" },
      { id: "b", title: "Home" },
    ];
    expect(matchProject("home", list)?.id).toBe("b");
  });
});

describe("formatDueChip", () => {
  it("labels today, tomorrow and other days", () => {
    expect(formatDueChip({ dueDate: local(2025, 12, 17), hasTime: false }, NOW)).toBe("Today");
    expect(formatDueChip({ dueDate: local(2025, 12, 18), hasTime: false }, NOW)).toBe("Tomorrow");
    expect(formatDueChip({ dueDate: local(2025, 12, 19), hasTime: false }, NOW)).toMatch(/Fri/);
    const at5 = new Date(2025, 11, 18, 17, 0).toISOString();
    expect(formatDueChip({ dueDate: at5, hasTime: true }, NOW)).toBe("Tomorrow 17:00");
    expect(formatDueChip({ dueDate: null, hasTime: false }, NOW)).toBeNull();
  });
});
