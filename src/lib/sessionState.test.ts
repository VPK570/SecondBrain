import { Storage } from "happy-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  CHECKING,
  initialState,
  nextState,
  readSessionResult,
  rememberedUser,
  rememberUser,
  toSessionUser,
  type SessionUser,
} from "./sessionState";

// Newer Node versions have an empty localStorage of their own that hides happy-dom's.
vi.stubGlobal("localStorage", new Storage());

const ann: SessionUser = { id: "a", name: "Ann Lee", email: "ann@example.com" };
const bob: SessionUser = { id: "b", name: "Bob", email: null };

beforeEach(() => localStorage.clear());

describe("toSessionUser", () => {
  it("prefers the full name, then the name, then the start of the email", () => {
    const email = "ann@example.com";
    expect(toSessionUser({ id: "a", email, user_metadata: { full_name: "Ann Lee", name: "Ann" } }).name).toBe("Ann Lee");
    expect(toSessionUser({ id: "a", email, user_metadata: { full_name: " ", name: "Ann" } }).name).toBe("Ann");
    expect(toSessionUser({ id: "a", email }).name).toBe("ann");
    expect(toSessionUser({ id: "a" })).toEqual({ id: "a", name: "there", email: null });
  });
});

describe("readSessionResult", () => {
  it("trusts a session", () => {
    expect(readSessionResult({ user: { id: "a", email: "ann@example.com" } }, null)).toEqual({
      kind: "user",
      user: { id: "a", name: "ann", email: "ann@example.com" },
    });
  });

  it("is signed out when there is no session, or the server refused to renew it", () => {
    expect(readSessionResult(null, null).kind).toBe("none");
    expect(readSessionResult(null, { name: "AuthSessionMissingError", status: 400 }).kind).toBe("none");
    expect(readSessionResult(null, { name: "AuthApiError", status: 400 }).kind).toBe("none");
  });

  it("is not signed out when the server couldn't be asked", () => {
    expect(readSessionResult(null, { name: "AuthRetryableFetchError", status: 0 }).kind).toBe("unreachable");
    expect(readSessionResult(null, { name: "AuthRefreshDiscardedError", status: 409 }).kind).toBe("unreachable");
    expect(readSessionResult(null, { name: "AuthApiError", status: 500 }).kind).toBe("unreachable");
    expect(readSessionResult(null, { name: "AuthApiError", status: 429 }).kind).toBe("unreachable");
  });
});

describe("nextState", () => {
  it("shows a remembered user at once and keeps them while the network is down", () => {
    const start = initialState(ann);
    expect(start).toMatchObject({ status: "in", user: ann });
    expect(nextState(start, { kind: "unreachable" })).toBe(start);
  });

  it("waits when nobody is remembered and the network is down", () => {
    const start = initialState(null);
    expect(start).toBe(CHECKING);
    expect(nextState(start, { kind: "unreachable" })).toEqual({ status: "checking", user: null, unreachable: true });
  });

  it("signs a remembered user out when there really is no session", () => {
    expect(nextState(initialState(ann), { kind: "none" })).toMatchObject({ status: "out", user: null });
  });

  it("changes nothing when the session confirms the same user", () => {
    const start = initialState(ann);
    expect(nextState(start, { kind: "user", user: { ...ann } })).toBe(start);
  });

  it("switches when someone else is signed in", () => {
    expect(nextState(initialState(ann), { kind: "user", user: bob })).toMatchObject({ status: "in", user: bob });
  });
});

describe("remembered user", () => {
  it("is saved, read back and forgotten", () => {
    rememberUser(ann);
    expect(rememberedUser()).toEqual(ann);
    rememberUser(null);
    expect(rememberedUser()).toBeNull();
  });

  it("ignores damaged data", () => {
    localStorage.setItem("sb-user:v1", "{oops");
    expect(rememberedUser()).toBeNull();
    localStorage.setItem("sb-user:v1", '{"name":"no id"}');
    expect(rememberedUser()).toBeNull();
  });
});
