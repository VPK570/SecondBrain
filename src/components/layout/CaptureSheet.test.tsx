import { Storage } from "happy-dom";
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AiItem } from "@/lib/ai/schema";
import { context } from "@/lib/smart/fixtures";
import type { Outcome } from "@/lib/smart/run";
import type { SmartPlan } from "@/lib/smart/types";

const fake = vi.hoisted(() => ({
  runSave: vi.fn(),
  runChange: vi.fn(),
  keepWords: vi.fn(),
  requestAssist: vi.fn(),
  undo: vi.fn(),
  native: false,
  speak: vi.fn(async () => undefined),
  hear: (() => {}) as (words: string, items?: unknown[]) => void,
  trouble: (() => {}) as (trouble: { message: string; settings: boolean }) => void,
}));
vi.mock("@/lib/session", () => ({ useUser: () => ({ id: "u" }) }));
vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({}) }));
vi.mock("@/lib/native", () => ({ isNative: () => fake.native, speak: fake.speak, openAppInfo: vi.fn() }));
vi.mock("@/lib/smart/run", () => ({ runSave: fake.runSave, runChange: fake.runChange, keepWords: fake.keepWords }));
vi.mock("@/lib/ai/client", async () => {
  const { AiUnavailable } = await vi.importActual<typeof import("@/lib/ai/client")>("@/lib/ai/client");
  return { AiUnavailable, requestAssist: fake.requestAssist };
});
vi.mock("@/components/shared/TaskDetailSheet", () => ({ TaskDetailSheet: ({ task }: { task: { title: string } | null }) => task && <p>details of {task.title}</p> }));
vi.mock("@/components/smart/useSmartRows", () => ({ useSmartRows: () => rows }));
vi.mock("@/components/smart/useVoice", () => ({
  useVoice: (options: { onHeard: typeof fake.hear; onTrouble: typeof fake.trouble }) => {
    fake.hear = options.onHeard;
    fake.trouble = options.onTrouble;
    return { phase: "off", start: vi.fn(), stop: vi.fn(), cancel: vi.fn(), seconds: 0, meterRef: { current: null } };
  },
}));

import { AiUnavailable } from "@/lib/ai/client";
import { CaptureSheet } from "./CaptureSheet";

const rows = context();
const outcome = (over: Partial<Outcome> = {}): Outcome => ({ ok: true, any: true, title: "Call mom", lines: ["Task, tomorrow 5:00 pm"], who: "task", undo: fake.undo, ...over });

let root: Root;
let setOpen: (open: boolean) => void;
function Page({ initialText }: { initialText?: string }) {
  const [open, set] = useState(true);
  setOpen = set;
  return <CaptureSheet open={open} onClose={() => set(false)} initialText={initialText} />;
}

const shown = () => document.body.textContent ?? "";
const box = () => document.querySelector("textarea")!;
const button = (name: string) =>
  Array.from(document.querySelectorAll("button")).filter((b) => b.textContent === name || b.getAttribute("aria-label") === name)[0];
const press = (name: string) => act(async () => button(name).click());
const type = (words: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(box(), words);
    box().dispatchEvent(new Event("input", { bubbles: true }));
  });
const enter = (keys: KeyboardEventInit = {}) =>
  act(async () => void box().dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true, ...keys })));
const say = async (words: string) => {
  await type(words);
  await enter();
};

beforeEach(async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("localStorage", new Storage());
  [fake.runSave, fake.runChange, fake.keepWords, fake.requestAssist, fake.undo, fake.speak].forEach((fn) => fn.mockReset());
  fake.runSave.mockResolvedValue(outcome());
  fake.runChange.mockResolvedValue(outcome({ title: "Gym", lines: ["Moved to Friday 6:00 pm"] }));
  fake.keepWords.mockResolvedValue({ ok: true, undo: fake.undo });
  fake.native = false;
  root = createRoot(document.body.appendChild(document.createElement("div")));
  await act(async () => root.render(<Page />));
});
afterEach(async () => {
  await act(async () => root.unmount());
  document.body.innerHTML = "";
});

describe("the smart box", () => {
  it("opens with the cursor in the box and says what it will do", async () => {
    expect(document.activeElement).toBe(box());
    await type("call mom tomorrow 5pm");
    expect(shown()).toContain("Task, tomorrow 5:00 pm");
    await press("Note instead");
    expect(button("Task instead")).toBeTruthy();
  });

  it("saves on Enter, not on Shift+Enter, and can undo", async () => {
    await type("call mom tomorrow 5pm");
    await enter({ shiftKey: true });
    expect(fake.runSave).not.toHaveBeenCalled();
    await enter();
    expect(fake.runSave).toHaveBeenCalledTimes(1);
    expect(box().value).toBe("");
    await press("Undo");
    expect(fake.undo).toHaveBeenCalledTimes(1);
    expect(shown()).toContain("Undone");
    expect(button("Undo")).toBeUndefined();
  });

  it("makes a clear single change at once", async () => {
    await say("move gym to friday");
    expect(fake.runChange).toHaveBeenCalledWith("u", expect.objectContaining({ kind: "change" }), rows);
  });

  it("never deletes without a yes", async () => {
    await say("delete gym");
    expect(shown()).toContain("Delete Gym?");
    expect(fake.runChange).not.toHaveBeenCalled();
    await press("Keep it");
    expect(shown()).toContain("Left as it was.");
    await say("delete gym");
    await press("Delete");
    expect(fake.runChange).toHaveBeenCalledTimes(1);
  });

  it("asks about a plan from the AI that deletes or changes several things", async () => {
    const item = { kind: "task", id: "gym", title: "Gym" } as const;
    fake.requestAssist.mockResolvedValueOnce({ kind: "change", changes: [{ action: "delete", item }] } satisfies SmartPlan);
    await say("should i start with physics or maths?");
    expect(fake.requestAssist).toHaveBeenCalledTimes(1);
    expect(shown()).toContain("Delete Gym?");
    expect(fake.runChange).not.toHaveBeenCalled();
  });

  it("offers the ones that match, and does what is tapped", async () => {
    await say("finish the physics");
    expect(fake.runChange).not.toHaveBeenCalled();
    expect(button("Physics lab report")).toBeTruthy();
    await press("Physics problem set");
    expect(fake.runChange.mock.calls[0][1]).toMatchObject({ changes: [{ action: "finish", item: { id: "set" } }] });
  });

  it("keeps the words when the AI can't help, and says why", async () => {
    fake.requestAssist.mockRejectedValue(new AiUnavailable("quota"));
    await say("should i start with physics or maths?");
    expect(fake.keepWords).toHaveBeenCalledWith("u", "should i start with physics or maths?", "typed");
    expect(shown()).toContain("Kept in your Inbox");
    expect(shown()).toContain("all the AI help for today");
  });

  it("puts the words back when nothing could be saved", async () => {
    fake.runSave.mockResolvedValue(outcome({ ok: false, any: false, title: "That wasn't saved", undo: undefined }));
    await say("call mom tomorrow 5pm");
    expect(box().value).toBe("call mom tomorrow 5pm");
  });

  it("opens the task an answer is about", async () => {
    await say("what should I do now?");
    await press("Open");
    expect(shown()).toContain("details of Renew library books");
  });

  it("keeps the draft and the conversation while it is closed", async () => {
    await say("what should I do now?");
    await type("half a tho");
    await act(async () => setOpen(false));
    await act(async () => new Promise((done) => setTimeout(done, 300)));
    expect(document.querySelector("textarea")).toBeNull();
    await act(async () => setOpen(true));
    expect(box().value).toBe("half a tho");
    expect(shown()).toContain("what should I do now?");
  });

  it("closes after Ctrl+Enter only when something was saved", async () => {
    await type("delete gym");
    await enter({ ctrlKey: true });
    await act(async () => new Promise((done) => setTimeout(done, 700)));
    expect(document.querySelector('[role="dialog"]')).toBeTruthy();
    await type("call mom tomorrow 5pm");
    await enter({ ctrlKey: true });
    await act(async () => new Promise((done) => setTimeout(done, 1000)));
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });
});

describe("talking", () => {
  const item = (over: Partial<AiItem>): AiItem => ({ type: "task", title: "Pay hostel fee", details: "", due_date: null, priority: null, project_id: null, confidence: 0.95, ...over });

  it("uses what the AI heard when it is sure", async () => {
    await act(async () => fake.hear("pay the hostel fee on friday", [item({})]));
    expect(fake.runSave).toHaveBeenCalledWith("u", { kind: "save", things: [item({})] }, rows);
  });

  it("shows the words first when it isn't", async () => {
    await act(async () => fake.hear("pay the hostile tea on friday", [item({ confidence: 0.5 })]));
    expect(fake.runSave).not.toHaveBeenCalled();
    expect(box().value).toBe("pay the hostile tea on friday");
    expect(shown()).toContain("Is this right?");
  });

  it("does what was said, not only saves it", async () => {
    await act(async () => fake.hear("move gym to friday", [item({ title: "Move gym to Friday" })]));
    expect(fake.runSave).not.toHaveBeenCalled();
    expect(fake.runChange).toHaveBeenCalledTimes(1);
  });

  it("adds to something half typed", async () => {
    await type("buy");
    await act(async () => fake.hear("milk and bread"));
    expect(box().value).toBe("buy milk and bread");
  });

  it("explains a refused microphone and offers the settings in the app", async () => {
    await act(async () => fake.trouble({ message: "Second Brain needs the microphone to hear you.", settings: true }));
    expect(document.querySelector('[role="alert"]')?.textContent).toContain("needs the microphone");
    expect(button("Open settings")).toBeTruthy();
  });

  it("reads answers aloud only when that is switched on, and remembers it", async () => {
    fake.native = true;
    await act(async () => root.render(<Page key="app" />));
    await say("what should I do now?");
    expect(fake.speak).not.toHaveBeenCalled();
    await press("Read aloud");
    expect(localStorage.getItem("sb-smart-aloud")).toBe("1");
    await say("what should I do now?");
    expect(fake.speak).toHaveBeenCalledWith(expect.stringContaining("Renew library books"));
  });
});
