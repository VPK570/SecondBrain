// The rules for who is signed in, without React or Supabase, so they can be tested.
// The React side is in session.tsx.

export interface SessionUser {
  id: string;
  name: string;
  email: string | null;
}

/**
 * What asking Supabase for the session told us. "unreachable" means there is a
 * session on this device that couldn't be refreshed because of the network.
 */
export type SessionCheck = { kind: "user"; user: SessionUser } | { kind: "none" } | { kind: "unreachable" };

export interface SessionState {
  /** "checking" shows a blank shell, "in" shows the app, "out" goes to /login. */
  status: "checking" | "in" | "out";
  user: SessionUser | null;
  /** Nobody is remembered on this device and the server can't be reached. */
  unreachable: boolean;
}

export const CHECKING: SessionState = { status: "checking", user: null, unreachable: false };
const OUT: SessionState = { status: "out", user: null, unreachable: false };

interface AuthUserLike {
  id: string;
  email?: string | null;
  user_metadata?: Record<string, unknown> | null;
}

export function toSessionUser(user: AuthUserLike): SessionUser {
  const meta = user.user_metadata ?? {};
  const name = [meta.full_name, meta.name, user.email?.split("@")[0]].find(
    (n): n is string => typeof n === "string" && n.trim().length > 0
  );
  return { id: user.id, name: name?.trim() ?? "there", email: user.email ?? null };
}

/**
 * Reads the answer of `supabase.auth.getSession()`. Supabase keeps the session
 * on the device when a refresh fails because of the network, and drops it when
 * the server says it is no longer valid. Only the second one is a sign-out.
 */
export function readSessionResult(
  session: { user?: AuthUserLike | null } | null | undefined,
  error: { name?: string; status?: number } | null | undefined
): SessionCheck {
  if (session?.user) return { kind: "user", user: toSessionUser(session.user) };
  if (!error) return { kind: "none" };
  // "Discarded" means another tab changed the session while we refreshed it.
  if (error.name === "AuthRetryableFetchError" || error.name === "AuthRefreshDiscardedError") {
    return { kind: "unreachable" };
  }
  if (error.name === "AuthSessionMissingError") return { kind: "none" };
  const refused = error.status !== undefined && error.status >= 400 && error.status < 500 && error.status !== 429;
  return refused ? { kind: "none" } : { kind: "unreachable" };
}

export function initialState(remembered: SessionUser | null): SessionState {
  return remembered ? { status: "in", user: remembered, unreachable: false } : CHECKING;
}

export function nextState(current: SessionState, check: SessionCheck): SessionState {
  if (check.kind === "none") return OUT;
  if (check.kind === "unreachable") {
    // Whoever was using the app keeps working with saved data.
    return current.user || current.unreachable ? current : { ...CHECKING, unreachable: true };
  }
  const { user } = check;
  const same =
    current.status === "in" &&
    current.user?.id === user.id &&
    current.user.name === user.name &&
    current.user.email === user.email;
  return same ? current : { status: "in", user, unreachable: false };
}

const USER_KEY = "sb-user:v1";

export function rememberedUser(): SessionUser | null {
  if (typeof window === "undefined") return null;
  try {
    const u = JSON.parse(window.localStorage.getItem(USER_KEY) ?? "null") as Partial<SessionUser> | null;
    if (!u || typeof u.id !== "string" || typeof u.name !== "string") return null;
    return { id: u.id, name: u.name, email: typeof u.email === "string" ? u.email : null };
  } catch {
    return null;
  }
}

export function rememberUser(user: SessionUser | null) {
  try {
    if (user) window.localStorage.setItem(USER_KEY, JSON.stringify(user));
    else window.localStorage.removeItem(USER_KEY);
  } catch {
    // Storage is blocked: the next visit waits for the session instead.
  }
}
