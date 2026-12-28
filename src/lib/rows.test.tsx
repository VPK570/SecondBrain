import { Storage } from "happy-dom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { SWRConfig } from "swr";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({
  session: { user: { id: "u1" } } as { user: { id: string } } | null,
  error: null as { name: string; status?: number } | null,
}));
vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: { getSession: async () => ({ data: { session: auth.session }, error: auth.error }) },
  }),
}));

const outbox = vi.hoisted(() => ({ waiting: [] as unknown[], answered: vi.fn() }));
vi.mock("@/lib/offline/outbox", () => ({
  databaseAnswered: outbox.answered,
  useWaitingChanges: () => outbox.waiting,
  mustWait: () => false,
  keepChanges: async () => false,
}));

import { runMutation } from "./mutate";
import { add, edit } from "./offline/changes";
import { fetchRows, loadPages, rowsView, useRows, type LoadResult, type RowsState } from "./rows";
import { clearSavedRows, readSavedRows, writeSavedRows } from "./savedRows";

// Newer Node versions have an empty localStorage of their own that hides happy-dom's.
vi.stubGlobal("localStorage", new Storage());
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Row = { id: string };
const ok = (...ids: string[]): LoadResult<Row> => ({ data: ids.map((id) => ({ id })), error: null });
const MISSING = { code: "42703", message: "column tasks.recurrence_rule does not exist" };
const NOT_GRANTED = { code: "42501", message: "permission denied for table tasks" };

beforeEach(() => {
  localStorage.clear();
  clearSavedRows();
  auth.session = { user: { id: "u1" } };
  auth.error = null;
  outbox.waiting = [];
  outbox.answered.mockClear();
});

describe("fetchRows", () => {
  it("returns and saves the rows", async () => {
    await expect(fetchRows("k", async () => ok("1"))).resolves.toEqual([{ id: "1" }]);
    expect(readSavedRows("k")).toEqual([{ id: "1" }]);
  });

  it("throws on an error and leaves the saved rows alone", async () => {
    writeSavedRows("k", [{ id: "old" }]);
    await expect(fetchRows("k", async () => ({ data: null, error: MISSING }))).rejects.toMatchObject({
      kind: "needs-migration",
      migration: "011_recurrence.sql",
    });
    expect(readSavedRows("k")).toEqual([{ id: "old" }]);
  });

  it("tells what waits that the database answered, but not after an error", async () => {
    await expect(fetchRows("k", async () => ({ data: null, error: { message: "Failed to fetch" } }))).rejects.toMatchObject({ kind: "offline" });
    expect(outbox.answered).not.toHaveBeenCalled();
    await fetchRows("k", async () => ok("1"));
    expect(outbox.answered).toHaveBeenCalledTimes(1);
  });

  it("treats no data without an error as a failure", async () => {
    await expect(fetchRows("k", async () => ({ data: null, error: null }))).rejects.toMatchObject({ kind: "unknown" });
  });

  it("believes an empty list only when someone is signed in", async () => {
    await expect(fetchRows("k", async () => ok())).resolves.toEqual([]);
    clearSavedRows();
    auth.session = null;
    await expect(fetchRows("k", async () => ok())).rejects.toMatchObject({ kind: "signed-out" });
    auth.error = { name: "AuthRetryableFetchError", status: 0 };
    await expect(fetchRows("k", async () => ok())).rejects.toMatchObject({ kind: "offline" });
    expect(readSavedRows("k")).toBeUndefined();
  });

  it("asks for the grants only when someone is signed in", async () => {
    const refused = async () => ({ data: null, error: NOT_GRANTED });
    await expect(fetchRows("k", refused)).rejects.toMatchObject({ migration: "019_grants.sql" });
    auth.session = null;
    await expect(fetchRows("k", refused)).rejects.toMatchObject({ kind: "signed-out" });
  });

  it("does not save rows that arrive after signing out", async () => {
    await fetchRows("k", async () => {
      clearSavedRows();
      return ok("1");
    });
    expect(readSavedRows("k")).toBeUndefined();
  });
});

describe("loadPages", () => {
  const all = Array.from({ length: 2300 }, (_, i) => ({ id: String(i) }));

  it("keeps going past the 1000-row limit", async () => {
    const ranges: number[][] = [];
    const res = await loadPages<Row>(async (from, to) => {
      ranges.push([from, to]);
      return { data: all.slice(from, to + 1), error: null };
    });
    expect(res.data).toHaveLength(2300);
    expect(ranges).toEqual([[0, 999], [1000, 1999], [2000, 2999]]);
  });

  it("drops a row that comes twice", async () => {
    const pages = [all.slice(0, 1000), all.slice(999, 1100)];
    const res = await loadPages<Row>(async (from) => ({ data: pages[from / 1000], error: null }));
    expect(res.data).toHaveLength(1100);
  });

  it("fails as a whole when any page fails", async () => {
    const res = await loadPages<Row>(async (from) => (from === 0 ? { data: all.slice(0, 1000), error: null } : { data: null, error: MISSING }));
    expect(res).toEqual({ data: null, error: MISSING });
  });
});

describe("rowsView", () => {
  const error = { kind: "offline" as const, message: "" };
  it("never shows a failed load as an empty list", () => {
    expect(rowsView(undefined, undefined, undefined).status).toBe("loading");
    expect(rowsView(undefined, undefined, error)).toMatchObject({ status: "error", rows: [], stale: false });
    expect(rowsView(undefined, [1], error)).toMatchObject({ status: "ready", rows: [1], stale: true, error });
    expect(rowsView([2], [1], undefined)).toMatchObject({ status: "ready", rows: [2], stale: false, error: null });
  });
});

describe("useRows", () => {
  let root: Root;
  let box: HTMLElement;
  let latest: RowsState<Row>;

  function Probe({ id, load }: { id: string; load: () => Promise<LoadResult<Row>> }) {
    latest = useRows<Row>(id, load);
    return null;
  }
  async function show(id: string, load: () => Promise<LoadResult<Row>>) {
    // The same options the app sets, keepPreviousData included.
    await act(async () => root.render(<SWRConfig value={{ keepPreviousData: true, dedupingInterval: 0 }}><Probe id={id} load={load} /></SWRConfig>));
  }
  const ids = () => latest.rows.map((r) => r.id);

  beforeEach(() => {
    box = document.createElement("div");
    root = createRoot(box);
  });
  afterEach(async () => {
    await act(async () => root.unmount());
  });

  it("shows saved rows first, then the fresh ones", async () => {
    writeSavedRows("tasks:first", [{ id: "saved" }]);
    let answer: (r: LoadResult<Row>) => void = () => {};
    await show("tasks:first", () => new Promise((resolve) => (answer = resolve)));
    expect(latest).toMatchObject({ status: "ready", stale: false });
    expect(ids()).toEqual(["saved"]);
    await act(async () => answer(ok("fresh")));
    expect(ids()).toEqual(["fresh"]);
  });

  it("keeps saved rows and says why when the refresh fails, then recovers on retry", async () => {
    writeSavedRows("tasks:stale", [{ id: "saved" }]);
    let broken = true;
    await show("tasks:stale", async () => (broken ? { data: null, error: MISSING } : ok("fresh")));
    expect(latest).toMatchObject({ status: "ready", stale: true, error: { kind: "needs-migration" } });
    expect(ids()).toEqual(["saved"]);
    broken = false;
    await act(async () => latest.retry());
    expect(latest).toMatchObject({ status: "ready", stale: false, error: null });
    expect(ids()).toEqual(["fresh"]);
  });

  it("shows changes that wait for a connection in saved and fresh rows, and never saves them", async () => {
    outbox.waiting = [
      { ...add("u9", "tasks", "new", { title: "Milk" }), id: "c1", at: 1 },
      { ...edit("u9", "tasks", "1", { title: "Changed" }), id: "c2", at: 2 },
    ];
    writeSavedRows("tasks:u9", [{ id: "1", title: "Saved" }]);
    let answer: (r: LoadResult<Row>) => void = () => {};
    await show("tasks:u9", () => new Promise((resolve) => (answer = resolve)));
    expect(latest.rows).toMatchObject([{ id: "new", title: "Milk" }, { id: "1", title: "Changed" }]);
    await act(async () => answer({ data: [{ id: "1" }, { id: "2" }], error: null }));
    expect(ids()).toEqual(["new", "1", "2"]);
    expect(readSavedRows("tasks:u9")).toEqual([{ id: "1" }, { id: "2" }]);
    // Sent: what is loaded counts again.
    outbox.waiting = [];
    await show("tasks:u9", async () => ok("1", "2"));
    expect(ids()).toEqual(["1", "2"]);
  });

  it("finds the tasks of a project that was never opened in the list of all tasks", async () => {
    const unreachable = async () => ({ data: null, error: { message: "Failed to fetch" } });
    writeSavedRows("tasks:u8", [{ id: "1", project_id: "p" }, { id: "2", project_id: null }]);
    await show("projectTasks:u8:p", unreachable);
    expect(latest).toMatchObject({ status: "ready", stale: true });
    expect(ids()).toEqual(["1"]);
    await show("projectTasks:u8:new", unreachable);
    expect(latest).toMatchObject({ status: "ready", rows: [] });
  });

  it("reports an error, not an empty list, when nothing is saved", async () => {
    await show("tasks:none", async () => ({ data: null, error: MISSING }));
    expect(latest).toMatchObject({ status: "error", rows: [] });
  });

  it("does not show one user's rows to the next", async () => {
    await show("tasks:one", async () => ok("private"));
    expect(ids()).toEqual(["private"]);
    await show("tasks:two", () => new Promise(() => {}));
    expect(latest.status).toBe("loading");
    expect(ids()).toEqual([]);
  });

  it("changes the saved list on screen while the first load is still running", async () => {
    writeSavedRows("tasks:busy", [{ id: "1" }, { id: "2" }]);
    let loads = 0;
    await show("tasks:busy", () => (++loads === 1 ? new Promise(() => {}) : Promise.resolve(ok("2"))));
    let finish: (r: { data: Row[]; error: null }) => void = () => {};
    let done: Promise<unknown> = Promise.resolve();
    await act(async () => {
      done = runMutation<Row[], Row[]>({
        key: "tasks:busy",
        optimistic: (list) => (list ?? []).filter((r) => r.id !== "1"),
        request: () => new Promise((resolve) => (finish = resolve)),
      });
    });
    expect(ids()).toEqual(["2"]);
    await act(async () => {
      finish({ data: [{ id: "1" }], error: null });
      await done;
    });
    expect(ids()).toEqual(["2"]);
  });

  it("ignores a load that started after a change and answers before it is saved", async () => {
    await show("tasks:race", async () => ok("1"));
    let save: (r: { data: Row[]; error: null }) => void = () => {};
    let done: Promise<unknown> = Promise.resolve();
    await act(async () => {
      done = runMutation<Row[], Row[]>({
        key: "tasks:race",
        optimistic: (list) => [{ id: "new" }].concat(list ?? []),
        request: () => new Promise((resolve) => (save = resolve)),
      });
    });
    expect(ids()).toEqual(["new", "1"]);
    // The database doesn't have the new row yet.
    await act(async () => latest.retry());
    expect(ids()).toEqual(["new", "1"]);
    await show("tasks:race", async () => ok("new", "1", "2"));
    await act(async () => {
      save({ data: [{ id: "new" }], error: null });
      await done;
    });
    // Once it is saved, the list loads again.
    expect(ids()).toEqual(["new", "1", "2"]);
  });

  it("puts the saved list back when that change is refused", async () => {
    writeSavedRows("tasks:refused", [{ id: "1" }]);
    await show("tasks:refused", () => new Promise(() => {}));
    await act(async () => {
      await runMutation<Row[]>({
        key: "tasks:refused",
        optimistic: () => [],
        request: async () => ({ data: null, error: { message: "no" } }),
        toastOnError: false,
      });
    });
    expect(ids()).toEqual(["1"]);
  });
});
