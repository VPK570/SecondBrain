import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { ReactNode } from "react";
import { MobileNav } from "./MobileNav";
import { CaptureContext } from "./shell-context";

const state = vi.hoisted(() => ({ pathname: "/today", waiting: 0 }));

vi.mock("next/navigation", () => ({
  usePathname: () => state.pathname,
}));

vi.mock("next/link", () => ({
  default: function MockLink({
    href,
    children,
    prefetch,
    ...props
  }: {
    href: string;
    children?: ReactNode;
    prefetch?: boolean;
    [key: string]: unknown;
  }) {
    return (
      <a href={href} data-prefetch={String(prefetch)} {...props}>
        {children}
      </a>
    );
  },
}));

vi.mock("@/lib/offline/usePendingCaptures", () => ({
  usePendingCaptures: () => state.waiting,
}));

const openCapture = vi.fn();
let container: HTMLDivElement;
let root: Root;

function render(pathname: string, waiting = 0) {
  state.pathname = pathname;
  state.waiting = waiting;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => {
    root.render(
      <CaptureContext.Provider value={{ open: openCapture }}>
        <MobileNav />
      </CaptureContext.Provider>
    );
  });
}

const link = (href: string) => container.querySelector(`a[href="${href}"]`);
const current = () =>
  Array.from(container.querySelectorAll("[aria-current]")).map((el) => [el.getAttribute("href"), el.getAttribute("aria-current")]);

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  openCapture.mockClear();
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("MobileNav", () => {
  it("has Today, Calendar, add, Notes and More, in that order", () => {
    render("/today");
    const names = Array.from(container.querySelectorAll("nav a, nav button")).map(
      (el) => el.getAttribute("aria-label") ?? el.textContent
    );
    expect(names).toEqual(["Today", "Calendar", "Add", "Notes", "More"]);
  });

  it("marks only the current page", () => {
    render("/calendar");
    expect(current()).toEqual([["/calendar", "page"]]);
  });

  it("counts / as Today", () => {
    render("/");
    expect(current()).toEqual([["/today", "page"]]);
  });

  it("lights up More on the pages listed there", () => {
    render("/habits");
    expect(current()).toEqual([["/more", "true"]]);
  });

  it("prefetches every tab", () => {
    render("/today");
    ["/today", "/calendar", "/notes", "/more"].forEach((href) =>
      expect(link(href)?.getAttribute("data-prefetch")).toBe("true")
    );
  });

  it("opens the capture sheet empty from the + button", () => {
    render("/today");
    const add = container.querySelector<HTMLElement>('button[aria-label="Add"]');
    expect(add?.getAttribute("aria-haspopup")).toBe("dialog");
    act(() => add?.click());
    expect(openCapture).toHaveBeenCalledWith();
  });

  it("says how many captures are waiting to sync", () => {
    render("/today", 2);
    expect(container.querySelector('button[aria-label="Add. 2 waiting to sync"]')?.textContent).toBe("2");
  });
});
