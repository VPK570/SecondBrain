import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useNow } from "./useNow";

let root: Root;
let shown: string[] = [];
let hidden = false;

function Clock() {
  shown.push(useNow().toISOString().slice(11, 19));
  return null;
}
const last = () => shown[shown.length - 1];
const pass = (seconds: number) => act(() => vi.advanceTimersByTime(seconds * 1000));
function setHidden(value: boolean) {
  hidden = value;
  act(() => void document.dispatchEvent(new Event("visibilitychange")));
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers({ now: new Date("2026-06-10T10:00:20Z") });
  Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden });
  shown = [];
  root = createRoot(document.createElement("div"));
  act(() => root.render(<Clock />));
});

afterEach(() => {
  act(() => root.unmount());
  hidden = false;
  vi.useRealTimers();
});

describe("useNow", () => {
  it("renders on the full minute and not in between", () => {
    pass(39);
    expect(shown).toEqual(["10:00:20"]);
    pass(1);
    expect(last()).toBe("10:01:00");
    pass(60);
    expect(shown).toHaveLength(3);
  });

  it("rests while the page is hidden and catches up after", () => {
    setHidden(true);
    pass(600);
    expect(shown).toEqual(["10:00:20"]);
    setHidden(false);
    expect(last()).toBe("10:10:20");
    pass(40);
    expect(last()).toBe("10:11:00");
  });
});
