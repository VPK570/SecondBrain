import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const phone = vi.hoisted(() => ({ native: false, session: null as { access_token: string } | null }));
vi.mock("@/lib/native", () => ({ isNative: () => phone.native }));
vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({ auth: { getSession: async () => ({ data: { session: phone.session } }) } }),
}));

import { apiFetch } from "./api";

const fetchMock = vi.fn<typeof fetch>(async () => new Response("{}"));

beforeEach(() => {
  phone.native = false;
  phone.session = { access_token: "tok" };
  fetchMock.mockClear();
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://brain.example/");
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("apiFetch", () => {
  it("is a plain fetch on the website", async () => {
    await apiFetch("/api/brief", { method: "POST" });
    expect(fetchMock).toHaveBeenCalledWith("/api/brief", { method: "POST" });
  });

  it("calls the website with the sign-in token from the phone app", async () => {
    phone.native = true;
    await apiFetch("/api/brief", { method: "POST", headers: { "Content-Type": "application/json" } });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://brain.example/api/brief");
    expect(init).toMatchObject({ method: "POST", credentials: "omit" });
    const headers = new Headers(init!.headers);
    expect(headers.get("authorization")).toBe("Bearer tok");
    expect(headers.get("content-type")).toBe("application/json");
  });

  it("sends no token when signed out, so the server answers 401", async () => {
    phone.native = true;
    phone.session = null;
    await apiFetch("/api/brief");
    expect(new Headers(fetchMock.mock.calls[0][1]!.headers).has("authorization")).toBe(false);
  });

  it("refuses anything that isn't our own API", async () => {
    phone.native = true;
    for (const path of ["https://evil.com/api/x", "//evil.com/api/x", "/login", "api/brief"]) {
      await expect(apiFetch(path)).rejects.toThrow("/api/");
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("says what is missing when the app was built without the website's address", async () => {
    phone.native = true;
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "");
    await expect(apiFetch("/api/brief")).rejects.toThrow("NEXT_PUBLIC_SITE_URL");
  });
});
