import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { LoadState, Mon, pottoFor, Segmented, Sheet, SwipeRow, type Loadable } from ".";

let container: HTMLDivElement;
let root: Root;

const render = (node: ReactNode) => act(() => root.render(node));

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("Mon", () => {
  it("draws every creature on a 16 by 16 grid", () => {
    render(
      <>
        {(["tikk", "tikkRest", "tock", "potto0", "potto1", "potto2", "scribb", "fire1", "fire2", "fire3"] as const).map((name) => (
          <Mon key={name} name={name} />
        ))}
      </>
    );
    const creatures = Array.from(container.querySelectorAll("svg"));
    expect(creatures).toHaveLength(10);
    creatures.forEach((svg) => {
      const bars = Array.from(svg.querySelectorAll("rect"));
      expect(bars.length).toBeGreaterThan(20);
      bars.forEach((bar) =>
        expect(Number(bar.getAttribute("x")) + Number(bar.getAttribute("width"))).toBeLessThanOrEqual(16)
      );
    });
  });

  it("grows Potto at 4 and 21 days", () => {
    expect([0, 3, 4, 20, 21].map(pottoFor)).toEqual(["potto0", "potto0", "potto1", "potto1", "potto2"]);
  });
});

describe("Segmented", () => {
  it("reports the chosen value", () => {
    const onChange = vi.fn();
    render(
      <Segmented
        label="View"
        value="day"
        options={[
          { value: "day", label: "Day" },
          { value: "month", label: "Month" },
        ]}
        onChange={onChange}
      />
    );
    const [day, month] = Array.from(container.querySelectorAll("button"));
    expect(day.getAttribute("aria-pressed")).toBe("true");
    act(() => month.click());
    expect(onChange).toHaveBeenCalledWith("month");
  });
});

describe("SwipeRow", () => {
  const onToggle = vi.fn();
  const onSnooze = vi.fn();
  const onOpen = vi.fn();

  beforeEach(() => {
    [onToggle, onSnooze, onOpen].forEach((fn) => fn.mockClear());
    render(<SwipeRow kind="task" title="Call mom" onToggle={onToggle} onSnooze={onSnooze} onOpen={onOpen} />);
  });

  function swipe(dx: number, dy = 0, end = "pointerup") {
    const title = Array.from(container.querySelectorAll("button")).find((b) => b.textContent === "Call mom")!;
    const fire = (type: string, x: number, y: number) =>
      act(() => {
        title.dispatchEvent(
          new PointerEvent(type, { bubbles: true, button: 0, isPrimary: true, pointerId: 1, clientX: x, clientY: y })
        );
      });
    fire("pointerdown", 200, 200);
    fire("pointermove", 200 + dx / 2, 200 + dy / 2);
    fire("pointermove", 200 + dx, 200 + dy);
    fire(end, 200 + dx, 200 + dy);
    act(() => title.click());
  }

  it("finishes on a right swipe, without opening the row", () => {
    swipe(120);
    expect(onToggle).toHaveBeenCalledTimes(1);
    expect(onSnooze).not.toHaveBeenCalled();
    expect(onOpen).not.toHaveBeenCalled();
  });

  it("snoozes on a left swipe", () => {
    swipe(-120);
    expect(onSnooze).toHaveBeenCalledTimes(1);
    expect(onToggle).not.toHaveBeenCalled();
  });

  it("does nothing when the swipe is short or the browser takes over", () => {
    swipe(50);
    swipe(150, 0, "pointercancel");
    expect(onToggle).not.toHaveBeenCalled();
  });

  it("leaves vertical movement to scrolling", () => {
    swipe(110, 200);
    expect(onToggle).not.toHaveBeenCalled();
  });

  it("has real buttons for both actions", () => {
    act(() => container.querySelector<HTMLElement>('button[aria-label="Finish Call mom"]')?.click());
    act(() => container.querySelector<HTMLElement>('button[aria-label="Tomorrow: Call mom"]')?.click());
    expect(onToggle).toHaveBeenCalledTimes(1);
    expect(onSnooze).toHaveBeenCalledTimes(1);
  });
});

describe("Sheet", () => {
  const dialog = () => document.querySelector<HTMLElement>('[role="dialog"]');
  const press = (key: string, shiftKey = false) =>
    act(() => {
      (document.activeElement ?? document.body).dispatchEvent(
        new KeyboardEvent("keydown", { key, shiftKey, bubbles: true, cancelable: true })
      );
    });

  it("is a named dialog that takes focus and gives it back", () => {
    const opener = document.createElement("button");
    document.body.appendChild(opener);
    opener.focus();
    const sheet = (open: boolean) => (
      <Sheet open={open} onClose={() => {}} title="Task">
        <input aria-label="Name" />
      </Sheet>
    );
    render(sheet(true));
    expect(document.getElementById(dialog()?.getAttribute("aria-labelledby") ?? "")?.textContent).toBe("Task");
    expect(document.activeElement).toBe(dialog());
    render(sheet(false));
    expect(dialog()).toBeNull();
    expect(document.activeElement).toBe(opener);
    opener.remove();
  });

  it("keeps Tab inside", () => {
    render(
      <Sheet open onClose={() => {}} title="Task">
        <button type="button">Save</button>
      </Sheet>
    );
    const close = dialog()!.querySelector<HTMLElement>('[aria-label="Close"]')!;
    const save = Array.from(dialog()!.querySelectorAll("button")).find((b) => b.textContent === "Save")!;
    save.focus();
    press("Tab");
    expect(document.activeElement).toBe(close);
    press("Tab", true);
    expect(document.activeElement).toBe(save);
  });

  it("closes on Escape, only the one on top", () => {
    const outer = vi.fn();
    const inner = vi.fn();
    render(
      <>
        <Sheet open onClose={outer} title="Task">
          a
        </Sheet>
        <Sheet open onClose={inner} title="Delete this?">
          b
        </Sheet>
      </>
    );
    press("Escape");
    expect(inner).toHaveBeenCalledTimes(1);
    expect(outer).not.toHaveBeenCalled();
  });
});

describe("LoadState", () => {
  const ok: Loadable = { status: "ready", stale: false, error: null, retry: () => {} };

  it("shows an error, never the children, when a list failed", () => {
    const retry = vi.fn();
    const error = { kind: "needs-migration" as const, message: "Run this file first.", migration: "011_x.sql" };
    render(<LoadState of={[ok, { ...ok, status: "error", error, retry }]}>No tasks</LoadState>);
    expect(container.textContent).not.toContain("No tasks");
    expect(container.textContent).toContain("011_x.sql");
    act(() => container.querySelector("button")?.click());
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it("waits until every list is there", () => {
    render(<LoadState of={[ok, { ...ok, status: "loading" }]}>Tasks</LoadState>);
    expect(container.textContent).toBe("Loading");
  });

  it("says when the children are saved data", () => {
    const error = { kind: "offline" as const, message: "" };
    render(<LoadState of={[{ ...ok, stale: true, error }]}>Tasks</LoadState>);
    expect(container.textContent).toContain("You are offline. Showing saved data.");
    expect(container.textContent).toContain("Tasks");
  });
});
