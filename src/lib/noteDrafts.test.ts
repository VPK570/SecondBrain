import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Note } from "./notes";

const db = vi.hoisted(() => ({ rows: [] as Record<string, unknown>[], error: null as { message: string } | null }));

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    from: () => {
      let where: [string, unknown][] = [];
      let work = () => db.rows.filter((r) => where.every(([k, v]) => r[k] === v));
      const chain = {
        select: () => chain,
        eq: (key: string, value: unknown) => (where = where.concat([[key, value]]), chain),
        upsert: (row: Record<string, unknown>) => {
          work = () => {
            if (db.rows.some((r) => r.id === row.id)) return [];
            db.rows.push({ ...row, pinned: false, updated_at: "v1" });
            return db.rows.slice(-1);
          };
          return chain;
        },
        update: (patch: Record<string, unknown>) => {
          const find = work;
          work = () => find().map((r) => Object.assign(r, patch, { updated_at: `${r.updated_at}+` }));
          return chain;
        },
        then: (resolve: (v: unknown) => unknown) =>
          Promise.resolve(db.error ? { data: null, error: db.error } : { data: work(), error: null }).then(resolve),
      };
      return chain;
    },
  }),
}));
vi.mock("@/lib/useTable", () => ({ useTable: vi.fn() }));
vi.mock("@/lib/sessionProblem", () => ({
  explainDbError: async (e: { message: string }) => ({ kind: "unknown", message: e.message }),
  sessionProblem: async () => null,
}));

import { closeNote, dropNote, keepDraft, openNewNote, openNote, readDrafts, resumeNotes } from "./noteDrafts";
import { clearSavedRows, savedRowsEpoch } from "./savedRows";

// Newer Node versions have an empty localStorage of their own that hides happy-dom's.
vi.stubGlobal("localStorage", new Storage());

const settle = () => new Promise((resolve) => setTimeout(resolve, 20));
const note: Note = { id: "n1", title: "Plan", body: "a", pinned: false, created_at: "v0", updated_at: "v0" };

beforeEach(async () => {
  localStorage.clear();
  db.rows = [{ ...note }];
  db.error = null;
  await dropNote("n1");
});

describe("drafts on the device", () => {
  it("are cleared when signing out, and not written back after it", () => {
    const epoch = savedRowsEpoch();
    keepDraft("u", "x", { id: "x", title: "T", body: "", base: null }, epoch);
    expect(readDrafts("u")).toHaveLength(1);
    expect(readDrafts("someone else")).toEqual([]);
    clearSavedRows();
    expect(readDrafts("u")).toEqual([]);
    keepDraft("u", "x", { id: "x", title: "T", body: "", base: null }, epoch);
    expect(readDrafts("u")).toEqual([]);
  });

  it("skip a damaged one", () => {
    localStorage.setItem("sb-data:v1:noteDraft:u:bad", "{oops");
    keepDraft("u", "x", { id: "x", title: "T", body: "", base: null });
    expect(readDrafts("u").map((d) => d.id)).toEqual(["x"]);
  });
});

describe("open notes", () => {
  it("keeps text that failed to save, shows it again when reopened, and saves it later", async () => {
    db.error = { message: "server is down" };
    const saver = openNote("u", note);
    saver.type({ title: "Plan", body: "ab" });
    closeNote(saver);
    await settle();
    expect(readDrafts("u")[0].body).toBe("ab");
    const again = openNote("u", note);
    expect(again.view()).toMatchObject({ body: "ab", state: "failed" });
    db.error = null;
    closeNote(again);
    await settle();
    expect(db.rows[0].body).toBe("ab");
    expect(readDrafts("u")).toEqual([]);
  });

  it("sends drafts from an earlier visit", async () => {
    keepDraft("u", "n2", { id: "n2", title: "From the train", body: "", base: null });
    resumeNotes("u");
    await settle();
    expect(db.rows.map((r) => r.title)).toEqual(["Plan", "From the train"]);
    expect(readDrafts("u")).toEqual([]);
  });

  it("leaves nothing behind for a new note that stayed empty", async () => {
    closeNote(openNewNote("u"));
    await settle();
    expect(db.rows).toHaveLength(1);
    expect(readDrafts("u")).toEqual([]);
  });

  it("knows if a dropped note still has to be deleted from the database", async () => {
    db.error = { message: "server is down" };
    const fresh = openNewNote("u", { title: "Never saved", body: "" });
    expect(await dropNote(fresh.id)).toBe(false);
    openNote("u", note);
    expect(await dropNote("n1")).toBe(true);
  });
});
