import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/brief/server", () => ({ getOrCreateBrief: vi.fn() }));
vi.mock("./events", () => ({ remindOfEvents: vi.fn() }));
vi.mock("./send", () => ({ sendToUser: vi.fn() }));

import { dueReminders, reminderPayload } from "./tick";

const now = new Date("2026-03-10T10:00:00Z");
const task = (id: string, due_date: string) => ({ id, user_id: "u", title: id, due_date });

describe("dueReminders", () => {
  it("picks timed tasks inside the lead window and not too late", () => {
    const picked = dueReminders(
      [
        task("in5", "2026-03-10T10:05:00Z"),
        task("in30", "2026-03-10T10:30:00Z"),
        task("past10", "2026-03-10T09:50:00Z"),
        task("past2h", "2026-03-10T08:00:00Z"),
        task("allday", "2026-03-10T00:00:00+00:00"),
      ],
      10,
      now
    );
    expect(picked.map((t) => t.id)).toEqual(["in5", "past10"]);
  });
  it("with zero lead only fires once due", () => {
    expect(dueReminders([task("in1", "2026-03-10T10:01:00Z")], 0, now)).toEqual([]);
  });
});

describe("reminderPayload", () => {
  it("names the local due time and deep-links to the task", () => {
    const p = reminderPayload(task("abc", "2026-03-10T10:05:00Z"), now, "Asia/Kolkata");
    expect(p.body).toBe("Due at 3:35 PM (in 5 min)");
    expect(p.url).toBe("/today?task=abc");
    expect(p.tag).toBe("task-abc");
  });
  it("says due now when overdue", () => {
    expect(reminderPayload(task("x", "2026-03-10T09:59:00Z"), now, "UTC").body).toBe("Due now");
  });
});
