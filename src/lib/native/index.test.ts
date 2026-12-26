import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const phone = {
  syncReminders: vi.fn(),
  setNow: vi.fn(),
  setHabits: vi.fn(),
  takeActions: vi.fn(),
  takeLaunch: vi.fn(),
  takeSignIn: vi.fn(),
  signIn: vi.fn(),
  status: vi.fn(),
  listen: vi.fn(),
  addListener: vi.fn(),
};
const auth = { signInWithOAuth: vi.fn(), exchangeCodeForSession: vi.fn(), getSession: vi.fn() };
const listeners: Record<string, () => void> = {};
const removed = vi.fn();
const setBarsFor = vi.fn();

vi.mock("./plugin", () => ({ PhoneTools: phone, setBarsFor }));
vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({ auth }) }));

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
const setNative = (on: boolean) => {
  (window as { Capacitor?: unknown }).Capacitor = on ? { isNativePlatform: () => true } : undefined;
};

beforeEach(() => {
  vi.resetModules();
  Object.values(phone).forEach((fn) => fn.mockReset().mockResolvedValue({}));
  Object.values(auth).forEach((fn) => fn.mockReset());
  Object.keys(listeners).forEach((key) => delete listeners[key]);
  removed.mockReset();
  setBarsFor.mockReset().mockResolvedValue(undefined);
  phone.takeActions.mockResolvedValue({ actions: [] });
  phone.addListener.mockImplementation(async (event: string, run: () => void) => {
    listeners[event] = run;
    return { remove: removed };
  });
});
afterEach(() => {
  setNative(false);
  vi.restoreAllMocks();
});

describe("on the website", () => {
  it("does nothing and answers with harmless values", async () => {
    const native = await import("./index");
    const press = vi.fn();
    expect(native.isNative()).toBe(false);
    await native.syncReminders([{ id: "1", title: "A", at: 1, kind: "task" }]);
    await native.setNow(null);
    await native.clearPhone();
    await native.speak("hello");
    native.buzz();
    native.onAction(press)();
    expect(await native.takeActions()).toEqual([]);
    expect(await native.takeLaunchIntent()).toBeNull();
    expect(await native.getPhoneStatus()).toBeNull();
    expect(await native.askNotifications()).toBe(false);
    expect(await native.addWidget("now")).toBe(false);
    expect(await native.listApps()).toEqual([]);
    expect(await native.getUsage(0, 1)).toEqual([]);
    expect(await native.getPauseConfig()).toEqual(native.DEFAULT_PAUSE);
    expect(await native.listen()).toBe("");
    expect((await native.signInWithGoogleNative()).error).toBeTruthy();
    expect(phone.syncReminders).not.toHaveBeenCalled();
    expect(phone.addListener).not.toHaveBeenCalled();
  });
});

describe("in the Android app", () => {
  beforeEach(() => setNative(true));

  it("sends the line with what follows it", async () => {
    const { setNow } = await import("./index");
    await setNow({ title: "A" }, [{ title: "B" }]);
    expect(phone.setNow).toHaveBeenLastCalledWith({ blocks: [{ title: "A" }, { title: "B" }] });
    await setNow(null);
    expect(phone.setNow).toHaveBeenLastCalledWith({ blocks: [] });
  });

  it("syncPhone sends reminders, line and habits together", async () => {
    const { syncPhone } = await import("./index");
    const now = new Date(2026, 5, 10, 12, 1);
    const due_date = new Date(2026, 5, 10, 15, 7).toISOString();
    await syncPhone({ now, tasks: [{ id: "t1", title: "Gym", status: "todo", due_date }] });
    expect(phone.syncReminders.mock.calls[0][0].list).toHaveLength(1);
    expect(phone.setNow.mock.calls[0][0].blocks[0]).toMatchObject({ taskId: "t1", title: "Gym" });
    expect(phone.setHabits).toHaveBeenCalledWith({ done: 0, total: 0, names: [] });
  });

  it("does not throw when the phone can't do it", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    phone.status.mockRejectedValue(new Error("broken"));
    const { getPhoneStatus } = await import("./index");
    expect(await getPhoneStatus()).toBeNull();
  });

  it("lets listen() explain what went wrong", async () => {
    const { listen } = await import("./index");
    phone.listen.mockRejectedValueOnce(new Error("The microphone is in use by another app."));
    await expect(listen()).rejects.toThrow("The microphone is in use");
    phone.listen.mockResolvedValueOnce({ text: "buy milk" });
    expect(await listen()).toBe("buy milk");
  });

  it("onAction hands over waiting presses, then new ones, until it is switched off", async () => {
    const { onAction } = await import("./index");
    const done = { action: "done", id: "t1", kind: "task", at: 1 };
    const start = { action: "start", id: "t2", kind: "task", at: 2 };
    phone.takeActions.mockResolvedValueOnce({ actions: [done] });
    const press = vi.fn();
    const off = onAction(press);
    await vi.waitFor(() => expect(press).toHaveBeenCalledTimes(1));
    phone.takeActions.mockResolvedValueOnce({ actions: [start] });
    listeners.actions();
    await flush();
    expect(press.mock.calls.map((c) => c[0])).toEqual([done, start]);
    off();
    expect(removed).toHaveBeenCalled();
    listeners.actions();
    await flush();
    expect(press).toHaveBeenCalledTimes(2);
  });

  it("turns shared text into an address the share page understands", async () => {
    const { takeLaunchIntent } = await import("./index");
    phone.takeLaunch.mockResolvedValueOnce({ launch: { path: "/share", text: "a & b" } });
    expect(await takeLaunchIntent()).toEqual({ path: "/share?text=a%20%26%20b", text: "a & b" });
    phone.takeLaunch.mockResolvedValueOnce({ launch: { path: "/?capture=1" } });
    expect(await takeLaunchIntent()).toEqual({ path: "/?capture=1" });
    phone.takeLaunch.mockResolvedValueOnce({});
    expect(await takeLaunchIntent()).toBeNull();
  });

  it("matches Android's bars to the theme", async () => {
    document.documentElement.setAttribute("data-theme", "light");
    await import("./index");
    await vi.waitFor(() => expect(setBarsFor).toHaveBeenCalledWith("light"));
    document.documentElement.setAttribute("data-theme", "dark");
    await vi.waitFor(() => expect(setBarsFor).toHaveBeenLastCalledWith("dark"));
  });
});

describe("signing in with Google on the phone", () => {
  const back = (query: string) => `app.secondbrain.mobile://auth/callback${query}`;
  beforeEach(() => {
    setNative(true);
    auth.signInWithOAuth.mockResolvedValue({ data: { url: "https://example.supabase.co/authorize" }, error: null });
    auth.exchangeCodeForSession.mockResolvedValue({ error: null });
  });

  it("opens the browser and exchanges the code it comes back with", async () => {
    phone.signIn.mockResolvedValue({ url: back("?code=abc") });
    const { signInWithGoogleNative, nativeRedirectUrl } = await import("./index");
    expect(await signInWithGoogleNative()).toEqual({ error: null });
    expect(auth.signInWithOAuth).toHaveBeenCalledWith({
      provider: "google",
      options: { redirectTo: nativeRedirectUrl(), skipBrowserRedirect: true },
    });
    expect(auth.exchangeCodeForSession).toHaveBeenCalledWith("abc");
  });

  it("explains a cancelled sign-in and errors in the address", async () => {
    const { signInWithGoogleNative } = await import("./index");
    phone.signIn.mockResolvedValueOnce({});
    expect((await signInWithGoogleNative()).error).toMatch(/cancelled/);
    phone.signIn.mockResolvedValueOnce({ url: back("?error=access_denied&error_description=x") });
    expect((await signInWithGoogleNative()).error).toMatch(/cancelled/);
    phone.signIn.mockResolvedValueOnce({ url: back("#error=access_denied&error_code=otp_expired") });
    expect((await signInWithGoogleNative()).error).toMatch(/expired/);
    phone.signIn.mockRejectedValueOnce(new Error("There is no browser on this phone to sign in with."));
    expect((await signInWithGoogleNative()).error).toMatch(/no browser/);
    expect(auth.exchangeCodeForSession).not.toHaveBeenCalled();
  });

  it("uses a code only once when the browser hands it over twice", async () => {
    phone.signIn.mockResolvedValue({ url: back("?code=same") });
    const { signInWithGoogleNative } = await import("./index");
    expect(await signInWithGoogleNative()).toEqual({ error: null });
    expect(await signInWithGoogleNative()).toEqual({ error: null });
    expect(auth.exchangeCodeForSession).toHaveBeenCalledTimes(1);
  });

  it("finishes a sign-in that arrives when the app was closed", async () => {
    const replace = vi.spyOn(window.location, "replace").mockImplementation(() => {});
    phone.takeSignIn.mockResolvedValueOnce({ url: back("?code=cold") });
    await import("./index");
    await vi.waitFor(() => expect(replace).toHaveBeenCalledWith("/"));
  });

  it("reports a bad link on the login page, but leaves a signed-in user alone", async () => {
    const replace = vi.spyOn(window.location, "replace").mockImplementation(() => {});
    auth.exchangeCodeForSession.mockResolvedValue({ error: { name: "E", message: "code verifier not found" } });
    auth.getSession.mockResolvedValue({ data: { session: { user: {} } } });
    phone.takeSignIn.mockResolvedValueOnce({ url: back("?code=old1") });
    await import("./index");
    await vi.waitFor(() => expect(auth.getSession).toHaveBeenCalled());
    await flush();
    expect(replace).not.toHaveBeenCalled();

    auth.getSession.mockResolvedValue({ data: { session: null } });
    phone.takeSignIn.mockResolvedValueOnce({ url: back("?code=old2") });
    listeners.signIn();
    await vi.waitFor(() => expect(replace).toHaveBeenCalledWith(expect.stringMatching(/^\/login\?error=Open%20the%20link/)));
  });
});
