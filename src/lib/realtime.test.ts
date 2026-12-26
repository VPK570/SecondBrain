import { beforeEach, describe, expect, it, vi } from "vitest";

const fake = vi.hoisted(() => ({
  opened: [] as { name: string; table: string; filter: string; fire: () => void }[],
  removed: [] as string[],
  refreshed: [] as string[],
}));
vi.mock("swr", () => ({ mutate: async (key: string) => void fake.refreshed.push(key) }));
vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    channel: (name: string) => {
      const channel = {
        name,
        on: (_: string, opts: { table: string; filter: string }, fire: () => void) => {
          fake.opened.push({ name, table: opts.table, filter: opts.filter, fire });
          return channel;
        },
        subscribe: () => channel,
      };
      return channel;
    },
    removeChannel: async (channel: { name: string }) => void fake.removed.push(channel.name),
  }),
}));

import { watchTable } from "./realtime";

beforeEach(() => {
  vi.useFakeTimers();
  fake.opened.length = fake.removed.length = fake.refreshed.length = 0;
  return () => {
    vi.runAllTimers();
    vi.useRealTimers();
  };
});

describe("watchTable", () => {
  it("shares one channel per table and refreshes every key once", () => {
    const stops = [watchTable("u", "tasks", ["tasks:u"]), watchTable("u", "tasks", ["tasks:u", "projectTasks:u:p"])];
    expect(fake.opened).toHaveLength(1);
    expect(fake.opened[0]).toMatchObject({ table: "tasks", filter: "user_id=eq.u" });
    fake.opened[0].fire();
    expect(fake.refreshed.sort()).toEqual(["projectTasks:u:p", "tasks:u"]);
    stops.forEach((stop) => stop());
  });

  it("opens separate channels for other tables and users", () => {
    const stops = [watchTable("u", "tasks", ["a"]), watchTable("u", "habits", ["b"]), watchTable("v", "tasks", ["c"])];
    expect(fake.opened.map((o) => [o.table, o.filter])).toEqual([
      ["tasks", "user_id=eq.u"],
      ["habits", "user_id=eq.u"],
      ["tasks", "user_id=eq.v"],
    ]);
    stops.forEach((stop) => stop());
  });

  it("closes a while after the last watcher leaves, unless one comes back", () => {
    const first = watchTable("u", "tasks", ["tasks:u"]);
    const second = watchTable("u", "tasks", ["tasks:u"]);
    first();
    first(); // a second call must not count twice
    vi.advanceTimersByTime(60_000);
    expect(fake.removed).toEqual([]);

    second();
    const third = watchTable("u", "tasks", ["tasks:u"]);
    vi.advanceTimersByTime(60_000);
    expect(fake.removed).toEqual([]);
    expect(fake.opened).toHaveLength(1);

    third();
    vi.advanceTimersByTime(60_000);
    expect(fake.removed).toEqual([fake.opened[0].name]);
    watchTable("u", "tasks", ["tasks:u"])();
    expect(fake.opened[1].name).not.toBe(fake.opened[0].name);
  });
});
