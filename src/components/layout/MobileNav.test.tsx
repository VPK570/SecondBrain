import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { ReactNode } from "react";
import { MobileNav } from "./MobileNav";

const location = vi.hoisted(() => ({ pathname: "/today" }));

vi.mock("next/navigation", () => ({
  usePathname: () => location.pathname,
}));

vi.mock("next/link", () => ({
  default: function MockLink({
    href,
    children,
    ...props
  }: {
    href: string;
    children?: ReactNode;
    [key: string]: unknown;
  }) {
    return (
      <a href={href} {...props}>
        {children}
      </a>
    );
  },
}));

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: {
      getUser: async () => ({ data: { user: { id: "user-1" } } }),
      getSession: async () => ({ data: { session: { user: { id: "user-1" } } } }),
    },
  }),
}));

vi.mock("@/lib/queries", () => ({
  useInboxItems: () => ({ items: [] }),
  useProjects: () => ({ projects: [] }),
}));

let container: HTMLDivElement | null = null;
let root: Root | null = null;

function render(pathname: string) {
  location.pathname = pathname;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => {
    root?.render(<MobileNav />);
  });
}

function click(element: Element | null) {
  expect(element).not.toBeNull();
  act(() => {
    (element as HTMLElement).click();
  });
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
    true;
});

afterEach(() => {
  if (root) act(() => root?.unmount());
  container?.remove();
  root = null;
  container = null;
  document.body.innerHTML = "";
});

describe("MobileNav", () => {
  it("marks the active route and shows a non-color indicator", () => {
    render("/today");

    const today = container?.querySelector('a[href="/today"]');
    const inbox = container?.querySelector('a[href="/"]');

    expect(today?.getAttribute("aria-current")).toBe("page");
    expect(
      today?.querySelector('[data-testid="mobile-nav-active-indicator"]')
    ).not.toBeNull();
    expect(inbox?.getAttribute("aria-current")).toBeNull();
  });

  it("keeps Plans active on nested project routes", () => {
    render("/projects/abc");

    const plans = container?.querySelector('a[href="/projects"]');
    expect(plans?.getAttribute("aria-current")).toBe("page");
  });

  it("opens and closes the capture sheet", () => {
    render("/today");

    const capture = container?.querySelector('button[aria-label="Capture"]');
    expect(capture?.getAttribute("aria-haspopup")).toBe("dialog");

    click(capture);
    const dialog = document.querySelector('[role="dialog"]');
    expect(dialog).not.toBeNull();
    expect(dialog?.getAttribute("aria-labelledby")).toBeTruthy();
    expect(dialog?.textContent).toContain("Quick Capture");
    expect(dialog?.textContent).toContain("Save to Inbox");

    click(document.querySelector('button[aria-label="Close Quick Capture"]'));
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });

  it("links More to the full hub", () => {
    render("/today");

    const more = container?.querySelector('a[href="/more"]');
    expect(more?.textContent).toContain("More");
  });

  it("shows More as active while on a secondary route", () => {
    render("/habits");

    expect(
      container?.querySelector(
        'a[href="/more"] [data-testid="mobile-more-active-indicator"]'
      )
    ).not.toBeNull();
  });
});
