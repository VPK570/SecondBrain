import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Note } from "./notes";
import { createNoteSaver, SAVE_AFTER_MS, type NoteDb, type NoteDraft, type NoteReply } from "./noteSaver";

let clock = 0;
const stamp = () => new Date(Date.UTC(2026, 11, 27, 10, 0, ++clock)).toISOString();
const row = (id: string, title: string, body: string): Note => ({
  id,
  title,
  body,
  pinned: false,
  created_at: stamp(),
  updated_at: stamp(),
});

/** A database with one table, which can lose its answers or be out of reach. */
function setup(start: Note | null, draft: Partial<NoteDraft> = {}) {
  const server = { note: start, writes: 0, mode: "ok" as "ok" | "down" | "lost", online: true, slow: null as Promise<void> | null };
  const answer = async (work: () => Note | null): Promise<NoteReply> => {
    if (server.slow) await server.slow;
    if (server.mode === "down") return { problem: "down" };
    const note = work();
    return server.mode === "lost" ? { problem: "down" } : { note };
  };
  const db: NoteDb = {
    insert: (id, text) =>
      answer(() => {
        if (server.note) return null;
        server.writes++;
        return (server.note = row(id, text.title, text.body));
      }),
    update: (_id, text, updatedAt) =>
      answer(() => {
        if (server.note?.updated_at !== updatedAt) return null;
        server.writes++;
        return (server.note = { ...server.note, ...text, updated_at: stamp() });
      }),
    read: () => answer(() => server.note),
  };
  const kept: { draft: NoteDraft | null } = { draft: null };
  const saver = createNoteSaver({
    draft: {
      id: "n",
      title: start?.title ?? "",
      body: start?.body ?? "",
      base: start && { title: start.title, body: start.body, updated_at: start.updated_at },
      ...draft,
    },
    db,
    offline: () => (server.online ? null : "offline"),
    keep: (d) => ((kept.draft = d), true),
    onChange: () => {},
  });
  return { server, kept, saver };
}

const pause = (ms = SAVE_AFTER_MS) => vi.advanceTimersByTimeAsync(ms);

beforeEach(() => {
  vi.useFakeTimers();
  clock = 0;
});
afterEach(() => vi.useRealTimers());

describe("saving while typing", () => {
  it("waits for a pause, keeps a draft until then, and saves once", async () => {
    const { server, saver, kept } = setup(row("n", "Plan", "a"));
    saver.type({ title: "Plan", body: "ab" });
    saver.type({ title: "Plan", body: "abc" });
    expect(kept.draft?.body).toBe("abc");
    expect(server.writes).toBe(0);
    await pause();
    expect(server.note?.body).toBe("abc");
    expect(server.writes).toBe(1);
    expect(saver.view().state).toBe("saved");
    expect(kept.draft).toBeNull();
  });

  it("doesn't save a new note while it is blank", async () => {
    const { server, saver } = setup(null);
    saver.type({ title: " ", body: "" });
    await saver.flush();
    expect(server.note).toBeNull();
    expect(saver.view().state).toBe("new");
    saver.type({ title: "Hi", body: "" });
    await saver.flush();
    expect(server.note?.title).toBe("Hi");
    expect(saver.view()).toMatchObject({ state: "saved", onServer: true });
  });

  it("saves what was typed during a save", async () => {
    const { server, saver, kept } = setup(row("n", "", "a"));
    let go = () => {};
    server.slow = new Promise((resolve) => (go = resolve));
    saver.type({ title: "", body: "ab" });
    const saving = saver.flush();
    saver.type({ title: "", body: "abc" });
    server.slow = null;
    go();
    await saving;
    expect(server.note?.body).toBe("ab");
    expect(kept.draft?.body).toBe("abc");
    await pause();
    expect(server.note?.body).toBe("abc");
    expect(kept.draft).toBeNull();
  });
});

describe("when it can't be saved", () => {
  it("keeps the draft offline and saves when the connection is back", async () => {
    const { server, saver, kept } = setup(row("n", "", "a"));
    server.online = false;
    saver.type({ title: "", body: "ab" });
    await saver.flush();
    expect(saver.view()).toMatchObject({ state: "failed", problem: "offline", body: "ab" });
    expect(kept.draft?.body).toBe("ab");
    server.online = true;
    await saver.flush();
    expect(server.note?.body).toBe("ab");
    expect(kept.draft).toBeNull();
  });

  it("tries again by itself", async () => {
    const { server, saver } = setup(row("n", "", "a"));
    server.mode = "down";
    saver.type({ title: "", body: "ab" });
    await pause();
    expect(saver.view()).toMatchObject({ state: "failed", problem: "down" });
    server.mode = "ok";
    await pause(5000);
    expect(saver.view().state).toBe("saved");
  });

  it("knows its own text when an answer got lost", async () => {
    const { server, saver } = setup(row("n", "", "a"));
    server.mode = "lost";
    saver.type({ title: "", body: "ab" });
    await saver.flush();
    saver.type({ title: "", body: "abc" });
    server.mode = "ok";
    await saver.flush();
    expect(saver.view().state).toBe("saved");
    expect(server.note?.body).toBe("abc");
  });

  it("doesn't make a new note twice when an answer got lost", async () => {
    const { server, saver } = setup(null);
    server.mode = "lost";
    saver.type({ title: "New", body: "" });
    await saver.flush();
    server.mode = "ok";
    saver.type({ title: "New note", body: "" });
    await saver.flush();
    expect(server.note?.title).toBe("New note");
    expect(saver.view().state).toBe("saved");
  });

  it("finishes a draft left from an earlier visit", async () => {
    const before = row("n", "", "a");
    const { server, saver } = setup(before, { body: "ab" });
    expect(saver.isUnsaved()).toBe(true);
    // It did arrive, just before the app was closed.
    server.note = { ...before, body: "ab", updated_at: stamp() };
    await saver.flush();
    expect(saver.view().state).toBe("saved");
  });
});

describe("changes from another device", () => {
  it("shows them when nothing is unsaved here", () => {
    const start = row("n", "", "a");
    const { saver } = setup(start);
    saver.incoming({ ...start, body: "older", updated_at: "2020-01-01T00:00:00Z" });
    expect(saver.view().body).toBe("a");
    saver.incoming({ ...start, body: "from laptop", updated_at: stamp() });
    expect(saver.view()).toMatchObject({ body: "from laptop", refreshed: 1, state: "saved" });
  });

  it("asks instead of overwriting, and can keep this text", async () => {
    const start = row("n", "", "a");
    const { server, saver, kept } = setup(start);
    server.note = { ...start, body: "from laptop", updated_at: stamp() };
    saver.type({ title: "", body: "from phone" });
    await pause();
    expect(saver.view()).toMatchObject({ state: "conflict", body: "from phone" });
    expect(saver.view().theirs?.body).toBe("from laptop");
    expect(server.note.body).toBe("from laptop");
    expect(kept.draft?.body).toBe("from phone");
    await saver.keepMine();
    expect(server.note.body).toBe("from phone");
    expect(saver.view().state).toBe("saved");
  });

  it("can take the other text", async () => {
    const start = row("n", "", "a");
    const { server, saver, kept } = setup(start);
    server.note = { ...start, body: "from laptop", updated_at: stamp() };
    saver.type({ title: "", body: "from phone" });
    await pause();
    saver.takeTheirs();
    expect(saver.view()).toMatchObject({ state: "saved", body: "from laptop", theirs: null });
    expect(kept.draft).toBeNull();
    expect(server.writes).toBe(0);
  });

  it("carries on when only the time of the change differs", async () => {
    const start = row("n", "", "a");
    const { server, saver } = setup(start);
    server.note = { ...start, updated_at: stamp() };
    saver.type({ title: "", body: "ab" });
    await pause();
    expect(server.note.body).toBe("ab");
  });

  it("says when the note was deleted, and can put it back", async () => {
    const { server, saver } = setup(row("n", "", "a"));
    server.note = null;
    saver.type({ title: "", body: "ab" });
    await pause();
    expect(saver.view().state).toBe("deleted");
    await saver.keepMine();
    expect((server.note as Note | null)?.body).toBe("ab");
  });
});

it("drop forgets the text, and knows if a save got through", async () => {
  const { server, saver, kept } = setup(null);
  let go = () => {};
  server.slow = new Promise((resolve) => (go = resolve));
  saver.type({ title: "Oops", body: "" });
  void saver.flush();
  const dropped = saver.drop();
  go();
  expect(await dropped).toBe(true);
  expect(kept.draft).toBeNull();
});
