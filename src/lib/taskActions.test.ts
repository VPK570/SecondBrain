import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({}) }));

import { normalizePatch, taskKeys } from "./taskActions";

describe("normalizePatch", () => {
  it("stamps completed_at when completing", () => {
    const p = normalizePatch({ status: "todo" }, { status: "done" });
    expect(p.completed_at).toEqual(expect.any(String));
  });

  it("clears completed_at when reopening", () => {
    expect(normalizePatch({ status: "done" }, { status: "todo" })).toEqual({ status: "todo", completed_at: null });
  });

  it("leaves unrelated patches alone", () => {
    expect(normalizePatch({ status: "todo" }, { title: "x" })).toEqual({ title: "x" });
  });

  it("does not override an explicit completed_at", () => {
    expect(normalizePatch({ status: "todo" }, { status: "done", completed_at: "2026-01-01" })).toEqual({
      status: "done",
      completed_at: "2026-01-01",
    });
  });
});

describe("taskKeys", () => {
  it("includes the project key when given", () => {
    expect(taskKeys("u", "p")).toEqual(["tasks:u", "projectTasks:u:p"]);
    expect(taskKeys("u")).toEqual(["tasks:u"]);
  });
});
