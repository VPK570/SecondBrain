import { afterEach, describe, expect, it } from "vitest";
import type { CalendarItem } from "./calendarEvent";
import {
  dayMarks,
  daySpan,
  edgeScroll,
  hourRows,
  isOnDay,
  lineAt,
  momentAt,
  mondayOf,
  monthStart,
  nearbyMonth,
  placeItems,
  shiftMonth,
  snap,
  toItems,
  type HourRow,
} from "./calendarLayout";
import type { Task } from "./queries";

const realZone = process.env.TZ;
afterEach(() => {
  if (realZone === undefined) delete process.env.TZ;
  else process.env.TZ = realZone;
});
const INDIA = "Asia/Kolkata";
const NEW_YORK = "America/New_York";
const inZone = (zone: string) => (process.env.TZ = zone);

const HOUR = 3_600_000;
const at = (iso: string) => new Date(iso).getTime();
const clock = (moment: number | null) =>
  moment === null ? null : `${new Date(moment).getHours()}:${String(new Date(moment).getMinutes()).padStart(2, "0")}`;
const firstColumn = (rows: HourRow[]) => rows.map((row) => clock(row[0]));

const event = (start: string, end: string, more: Partial<CalendarItem> = {}): CalendarItem => ({
  id: start,
  calendarId: "primary",
  title: start,
  start,
  end,
  allDay: start.length === 10,
  htmlLink: null,
  location: null,
  ...more,
});
const task = (more: Partial<Task>): Task => ({ id: "t", title: "Task", status: "todo", due_date: null, project_id: null, ...more });

describe("days", () => {
  it("starts weeks and months on a Monday", () => {
    expect(mondayOf("2026-12-27")).toBe("2026-12-21");
    expect(mondayOf("2026-12-28")).toBe("2026-12-28");
    expect(monthStart("2026-12-27")).toBe("2026-11-30");
    expect(monthStart("2027-02-10")).toBe("2027-02-01");
  });

  it("goes a month on, to a day that exists", () => {
    expect(shiftMonth("2026-12-31", 2)).toBe("2027-02-28");
    expect(shiftMonth("2027-01-05", -1)).toBe("2026-12-05");
    expect(nearbyMonth("2026-12-31")).toBe("2027-01-31");
    expect(nearbyMonth("2026-12-03")).toBe("2026-11-03");
    expect(nearbyMonth("2026-12-15")).toBe("2026-12-15");
  });
});

describe("hours in India, half an hour off", () => {
  it("has 24 lines that start on the local hour", () => {
    inZone(INDIA);
    const rows = hourRows(["2026-12-27"]);
    expect(rows).toHaveLength(24);
    expect(rows[0][0]).toBe(at("2026-12-26T18:30:00Z"));
    expect(firstColumn(rows).slice(0, 3)).toEqual(["0:00", "1:00", "2:00"]);
  });

  it("turns moments into places and back", () => {
    inZone(INDIA);
    const rows = hourRows(["2026-12-27"]);
    const quarterPastFive = at("2026-12-27T17:15:00+05:30");
    expect(lineAt(rows, 0, quarterPastFive)).toBe(17.25);
    expect(momentAt(rows, 0, 17.25)).toBe(quarterPastFive);
    // 5:22 pm goes to 5:15, 5:23 to 5:30: quarters of the local hour, not of UTC's.
    expect(clock(snap(at("2026-12-27T17:22:00+05:30")))).toBe("17:15");
    expect(clock(snap(at("2026-12-27T17:23:00+05:30")))).toBe("17:30");
  });

  it("keeps places outside the day on its edges", () => {
    inZone(INDIA);
    const rows = hourRows(["2026-12-27"]);
    expect(lineAt(rows, 0, at("2026-12-26T10:00:00Z"))).toBe(0);
    expect(lineAt(rows, 0, at("2026-12-29T10:00:00Z"))).toBe(24);
    expect(clock(momentAt(rows, 0, -3))).toBe("0:00");
    expect(clock(momentAt(rows, 0, 99))).toBe("23:59");
  });
});

describe("clock changes", () => {
  it("leaves out the hour that is skipped in spring", () => {
    inZone(NEW_YORK);
    const day = "2027-03-14";
    expect((daySpan(day).end - daySpan(day).start) / HOUR).toBe(23);
    const rows = hourRows([day]);
    expect(firstColumn(rows).slice(0, 4)).toEqual(["0:00", "1:00", "3:00", "4:00"]);
    expect(rows).toHaveLength(23);
    // 1:30 to 3:30 is one real hour, and is drawn as one.
    const [placed] = placeItems([{ start: at("2027-03-14T01:30:00-05:00"), end: at("2027-03-14T03:30:00-04:00") }], rows, 0);
    expect(placed).toMatchObject({ top: 1.5, height: 1 });
  });

  it("shows the hour that comes twice in autumn, both times", () => {
    inZone(NEW_YORK);
    const rows = hourRows(["2026-11-01"]);
    expect(rows).toHaveLength(25);
    expect(firstColumn(rows).slice(0, 4)).toEqual(["0:00", "1:00", "1:00", "2:00"]);
    const first = at("2026-11-01T01:30:00-04:00");
    const second = at("2026-11-01T01:30:00-05:00");
    expect([lineAt(rows, 0, first), lineAt(rows, 0, second)]).toEqual([1.5, 2.5]);
    expect([momentAt(rows, 0, 1.5), momentAt(rows, 0, 2.5)]).toEqual([first, second]);
  });

  it("keeps the other days of that week in line", () => {
    inZone(NEW_YORK);
    const spring = hourRows(["2027-03-13", "2027-03-14"]);
    expect(spring).toHaveLength(24);
    expect(spring[2].map(clock)).toEqual(["2:00", null]);
    expect(spring[9].map(clock)).toEqual(["9:00", "9:00"]);
    // Dropping something on the missing hour uses the next one.
    expect(clock(momentAt(spring, 1, 2.5))).toBe("3:00");

    const autumn = hourRows(["2026-10-31", "2026-11-01"]);
    expect(autumn).toHaveLength(25);
    expect(autumn[2].map(clock)).toEqual([null, "1:00"]);
    expect(autumn[10].map(clock)).toEqual(["9:00", "9:00"]);
  });
});

describe("placeItems", () => {
  const place = (...spans: [string, string][]) => {
    inZone(INDIA);
    const items = spans.map(([start, end], id) => ({
      id,
      start: at(`2026-12-27T${start}:00+05:30`),
      end: at(`2026-12-27T${end}:00+05:30`),
    }));
    return placeItems(items, hourRows(["2026-12-27"]), 0)
      .sort((a, b) => a.item.id - b.item.id)
      .map((p) => [p.lane, p.lanes]);
  };

  it("gives things that don't meet the full width, also when they touch", () => {
    expect(place(["09:00", "10:00"], ["10:00", "11:00"], ["12:00", "13:00"])).toEqual([[0, 1], [0, 1], [0, 1]]);
  });

  it("shares the width between things that overlap", () => {
    expect(place(["09:00", "11:00"], ["10:00", "12:00"])).toEqual([[0, 2], [1, 2]]);
    expect(place(["09:00", "10:00"], ["09:00", "10:00"], ["09:00", "10:00"])).toEqual([[0, 3], [1, 3], [2, 3]]);
  });

  it("uses a lane again when it is free, and keeps one width for the whole group", () => {
    // The third meets only the first, but still can't be wider than half.
    expect(place(["09:00", "12:00"], ["09:30", "10:30"], ["10:30", "11:30"], ["12:00", "13:00"])).toEqual([
      [0, 2],
      [1, 2],
      [1, 2],
      [0, 1],
    ]);
  });

  it("counts short things as half an hour, because they are drawn that tall", () => {
    expect(place(["09:00", "09:10"], ["09:15", "10:00"])).toEqual([[0, 2], [1, 2]]);
    expect(place(["09:00", "09:10"], ["09:30", "10:00"])).toEqual([[0, 1], [0, 1]]);
    expect(place(["09:00", "09:00"], ["09:00", "09:00"])).toEqual([[0, 2], [1, 2]]);
  });

  it("cuts what crosses midnight, and keeps late short things on the grid", () => {
    inZone(INDIA);
    const night = { start: at("2026-12-27T23:00:00+05:30"), end: at("2026-12-28T01:30:00+05:30") };
    const on = (day: string, span = night) => placeItems([span], hourRows([day]), 0)[0];
    expect(on("2026-12-27")).toMatchObject({ top: 23, height: 1 });
    expect(on("2026-12-28")).toMatchObject({ top: 0, height: 1.5 });
    const late = { start: at("2026-12-27T23:50:00+05:30"), end: at("2026-12-28T00:00:00+05:30") };
    expect(on("2026-12-27", late)).toMatchObject({ top: 23.5, height: 0.5 });
  });

  it("does not choke on an empty day", () => expect(placeItems([], hourRows(["2026-12-27"]), 0)).toEqual([]));
});

describe("toItems and isOnDay", () => {
  it("puts events and tasks on their local days", () => {
    inZone(INDIA);
    const items = toItems(
      [
        event("2026-12-27", "2026-12-29", { title: "Trip" }),
        event("2026-12-27T17:15:00+05:30", "2026-12-27T17:45:00+05:30", { title: "Call" }),
        event("2026-12-27T23:00:00+05:30", "2026-12-28T01:00:00+05:30", { title: "Night bus" }),
      ],
      [
        // 11:30 pm in India is still the 27th there, though it is not in this text's UTC.
        task({ id: "a", title: "Late", due_date: "2026-12-27T18:00:00Z", estimated_minutes: 45 }),
        task({ id: "b", title: "Rent", due_date: "2026-12-28T00:00:00+00:00" }),
        task({ id: "c", title: "Someday" }),
        task({ id: "d", title: "Done", status: "done", due_date: "2026-12-28T10:00:00Z" }),
      ]
    );
    const on = (day: string) => items.filter((item) => isOnDay(item, day)).map((item) => item.title);
    expect(on("2026-12-26")).toEqual([]);
    expect(on("2026-12-27")).toEqual(["Trip", "Call", "Night bus", "Late"]);
    expect(on("2026-12-28")).toEqual(["Trip", "Night bus", "Late", "Rent", "Done"]);
    expect(on("2026-12-29")).toEqual([]);
    const late = items.find((item) => item.title === "Late")!;
    expect((late.end - late.start) / 60_000).toBe(45);
    expect(dayMarks(items, ["2026-12-26", "2026-12-27", "2026-12-29"])).toEqual({
      "2026-12-26": { event: false, task: false },
      "2026-12-27": { event: true, task: true },
      "2026-12-29": { event: false, task: false },
    });
  });

  it("does not put something that ends at midnight on the next day", () => {
    inZone(INDIA);
    const [item] = toItems([event("2026-12-27T22:00:00+05:30", "2026-12-28T00:00:00+05:30")], []);
    expect([isOnDay(item, "2026-12-27"), isOnDay(item, "2026-12-28")]).toEqual([true, false]);
  });
});

describe("edgeScroll", () => {
  it("speeds up toward the edges and rests between them", () => {
    expect(edgeScroll(400, 200, 700)).toBe(0);
    expect(edgeScroll(250, 200, 700)).toBeLessThan(0);
    expect(edgeScroll(200, 200, 700)).toBeLessThan(edgeScroll(250, 200, 700));
    expect(edgeScroll(690, 200, 700)).toBeGreaterThan(0);
  });
});
