import { describe, expect, it } from "vitest";
import { DEFAULT_REMINDERS, parseReminders, toPlanSettings } from "./reminderSettings";

const read = (value: unknown) => parseReminders(JSON.stringify(value));

describe("parseReminders", () => {
  it("starts with the defaults", () => {
    expect(parseReminders(null)).toEqual(DEFAULT_REMINDERS);
    expect(parseReminders("not json")).toEqual(DEFAULT_REMINDERS);
    expect(parseReminders("null")).toEqual(DEFAULT_REMINDERS);
  });

  it("keeps what was chosen, also when something is switched off", () => {
    const chosen = { eventLeadMinutes: 0, habitTime: null, quietStart: "23:00", quietEnd: "06:30", repeatImportant: false };
    expect(read(chosen)).toEqual(chosen);
  });

  it("replaces damaged values and half a range", () => {
    expect(read({ eventLeadMinutes: "10", habitTime: "25:00" })).toEqual(DEFAULT_REMINDERS);
    expect(read({ quietStart: "23:00" })).toMatchObject({ quietStart: null, quietEnd: null });
  });

  it("turns repeating off by naming no priority as important", () => {
    expect(toPlanSettings(DEFAULT_REMINDERS)).not.toHaveProperty("importantPriorities");
    expect(toPlanSettings({ ...DEFAULT_REMINDERS, repeatImportant: false }).importantPriorities).toEqual([]);
  });
});
