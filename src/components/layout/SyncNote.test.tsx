import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ waiting: 0 }));
vi.mock("@/lib/offline/usePendingCaptures", () => ({ usePendingCaptures: () => state.waiting }));

import { SyncNote } from "./SyncNote";

const online = vi.spyOn(navigator, "onLine", "get");
let container: HTMLDivElement;
let root: Root;
const text = () => container.querySelector('[role="status"]')!.textContent;

function show(isOnline: boolean, waiting: number) {
  online.mockReturnValue(isOnline);
  state.waiting = waiting;
  act(() => root.render(<SyncNote />));
  act(() => void window.dispatchEvent(new Event(isOnline ? "online" : "offline")));
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  root = createRoot(container);
});

afterEach(() => act(() => root.unmount()));

it("says nothing while all is well, and speaks up when the connection goes", () => {
  show(true, 0);
  expect(text()).toBe("");
  show(false, 0);
  expect(text()).toBe("Offline. You can keep going.");
});

it("counts what waits", () => {
  show(false, 1);
  expect(text()).toBe("Offline. 1 change will be sent later.");
  show(false, 3);
  expect(text()).toBe("Offline. 3 changes will be sent later.");
  show(true, 3);
  expect(text()).toBe("Sending 3 changes");
});
