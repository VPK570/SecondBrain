import { Storage } from "happy-dom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({
  getSession: vi.fn(),
  signOut: vi.fn(),
  emit: (() => {}) as (event: string, session: unknown) => void,
}));
const clearPhone = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("@/lib/native", () => ({ clearPhone }));
vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: {
      getSession: auth.getSession,
      signOut: auth.signOut,
      onAuthStateChange: (listener: typeof auth.emit) => {
        auth.emit = listener;
        return { data: { subscription: { unsubscribe: () => {} } } };
      },
    },
  }),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const USER = "sb-user:v1";
const ann = { id: "a", name: "ann", email: "ann@example.com" };
const session = (email: string) => ({ data: { session: { user: { id: email[0], email } } }, error: null });
const signedOut = { data: { session: null }, error: null };
const unreachable = { data: { session: null }, error: { name: "AuthRetryableFetchError", status: 0 } };

let root: Root;
let box: HTMLElement;
const goTo = vi.fn();

/** A fresh page load: the module keeps the session outside React. */
async function open() {
  vi.resetModules();
  const mod = await import("./session");
  const Name = () => <p>Hello {mod.useUser().name}</p>;
  const app = (
    <mod.SessionGate>
      <Name />
    </mod.SessionGate>
  );
  box = document.createElement("div");
  root = createRoot(box);
  await act(async () => root.render(app));
  return { ...mod, app };
}

beforeEach(() => {
  vi.stubGlobal("localStorage", new Storage());
  vi.spyOn(window.location, "assign").mockImplementation(goTo);
  goTo.mockReset();
  auth.getSession.mockReset();
  auth.signOut.mockReset().mockResolvedValue({ error: null });
  clearPhone.mockClear();
});
afterEach(async () => {
  await act(async () => root.unmount());
  vi.restoreAllMocks();
});

describe("SessionGate", () => {
  it("shows the app to a remembered user before the session has been checked", async () => {
    localStorage.setItem(USER, JSON.stringify(ann));
    auth.getSession.mockReturnValue(new Promise(() => {}));
    const { app } = await open();
    expect(box.textContent).toBe("Hello ann");
    // The page built ahead of time knows nobody, so hydration has nothing to disagree on.
    expect(renderToString(app)).not.toContain("Hello");
  });

  it("keeps a remembered user, and their saved rows, when the network is down", async () => {
    localStorage.setItem(USER, JSON.stringify(ann));
    localStorage.setItem("sb-data:v1:tasks:a", "[]");
    auth.getSession.mockResolvedValue(unreachable);
    await open();
    await act(async () => auth.emit("INITIAL_SESSION", null));
    expect(box.textContent).toBe("Hello ann");
    expect(goTo).not.toHaveBeenCalled();
    expect(localStorage.getItem("sb-data:v1:tasks:a")).toBe("[]");
  });

  it("sends a signed-out visitor to /login and forgets their data", async () => {
    localStorage.setItem(USER, JSON.stringify(ann));
    localStorage.setItem("sb-data:v1:tasks:a", "[]");
    auth.getSession.mockResolvedValue(signedOut);
    await open();
    expect(goTo).toHaveBeenCalledWith("/login");
    expect(box.textContent).toBe("");
    expect(localStorage.length).toBe(0);
  });

  it("says so when nobody is remembered and the network is down, and recovers", async () => {
    auth.getSession.mockResolvedValueOnce(unreachable).mockResolvedValue(session("ann@example.com"));
    await open();
    expect(box.textContent).toContain("Try again");
    expect(goTo).not.toHaveBeenCalled();
    await act(async () => box.querySelector("button")!.click());
    expect(box.textContent).toBe("Hello ann");
    expect(JSON.parse(localStorage.getItem(USER)!)).toEqual(ann);
  });

  it("drops the saved rows when somebody else signs in", async () => {
    localStorage.setItem(USER, JSON.stringify(ann));
    localStorage.setItem("sb-data:v1:tasks:a", "[]");
    auth.getSession.mockResolvedValue(session("bob@example.com"));
    await open();
    expect(box.textContent).toBe("Hello bob");
    expect(localStorage.getItem("sb-data:v1:tasks:a")).toBeNull();
  });
});

describe("signOut", () => {
  it("clears this device and opens /login, even when the server can't be reached", async () => {
    localStorage.setItem(USER, JSON.stringify(ann));
    localStorage.setItem("sb-data:v1:tasks:a", "[]");
    document.cookie = "sb-abcd-auth-token.0=x; Path=/";
    auth.getSession.mockResolvedValue(session("ann@example.com"));
    auth.signOut.mockRejectedValue(new TypeError("Failed to fetch"));
    const { signOut } = await open();
    await act(async () => signOut());
    expect(localStorage.length).toBe(0);
    expect(document.cookie).not.toContain("auth-token");
    expect(clearPhone).toHaveBeenCalled();
    expect(goTo).toHaveBeenCalledWith("/login");
  });
});
