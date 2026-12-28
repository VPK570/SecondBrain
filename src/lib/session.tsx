"use client";

import { createContext, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { clearUserCaches } from "@/components/shared/SwCleanup";
import { clearPhone } from "@/lib/native";
import { loadChanges, waitingChanges } from "@/lib/offline/outbox";
import { clearSavedRows, loadSavedRows } from "@/lib/savedRows";
import {
  CHECKING,
  initialState,
  nextState,
  readSessionResult,
  rememberedUser,
  rememberUser,
  toSessionUser,
  type SessionCheck,
  type SessionState,
  type SessionUser,
} from "@/lib/sessionState";
import { createClient } from "@/lib/supabase/client";

export type { SessionUser } from "@/lib/sessionState";

const LOGIN = "/login";
/** Signing out must work on a bad connection too, so the server gets this long to answer. */
const SIGN_OUT_WAIT_MS = 4000;

let state: SessionState | null = null;
let signingOut = false;
const listeners = new Set<() => void>();

function getState(): SessionState {
  if (!state) state = initialState(rememberedUser());
  return state;
}

// The server and the first browser render both show the blank shell, so they match.
const getServerState = () => CHECKING;

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function apply(check: SessionCheck) {
  if (signingOut) return;
  const before = getState();
  const after = nextState(before, check);
  if (after.status === "out" || (before.user && before.user.id !== after.user?.id)) void clearSavedRows();
  if (after.status === "out") rememberUser(null);
  else if (after.user) rememberUser(after.user);
  if (after === before) return;
  state = after;
  listeners.forEach((l) => l());
}

async function checkSession() {
  try {
    const { data, error } = await createClient().auth.getSession();
    apply(readSessionResult(data.session, error));
  } catch {
    apply({ kind: "unreachable" });
  }
}

function watchSession() {
  const { data } = createClient().auth.onAuthStateChange((event, session) => {
    if (session?.user) apply({ kind: "user", user: toSessionUser(session.user) });
    else if (event === "SIGNED_OUT") apply({ kind: "none" });
    // INITIAL_SESSION also arrives empty when the network is down. checkSession() can tell.
  });
  void checkSession();
  window.addEventListener("online", checkSession);
  return () => {
    data.subscription.unsubscribe();
    window.removeEventListener("online", checkSession);
  };
}

const UserContext = createContext<SessionUser | null>(null);

/**
 * Whether what is saved on the device is in memory: the user's lists, and the
 * changes that wait to be sent. Otherwise the first thing on screen is an empty list.
 */
function useSavedRowsLoaded(userId: string | undefined): boolean {
  const [loadedFor, setLoadedFor] = useState<string>();
  useEffect(() => {
    let isWanted = true;
    if (userId) void Promise.all([loadSavedRows(userId), loadChanges()]).then(() => isWanted && setLoadedFor(userId));
    return () => {
      isWanted = false;
    };
  }, [userId]);
  return userId !== undefined && loadedFor === userId;
}

/**
 * Shows the app to a signed-in user and sends everyone else to /login. A user
 * remembered on this device sees the app at once, while the session is checked.
 */
export function SessionGate({ children }: { children: ReactNode }) {
  const { status, user, unreachable } = useSyncExternalStore(subscribe, getState, getServerState);
  const isLoaded = useSavedRowsLoaded(user?.id);

  useEffect(watchSession, []);
  useEffect(() => {
    if (status === "out") window.location.assign(LOGIN);
  }, [status]);

  if (status === "in" && user && isLoaded) return <UserContext.Provider value={user}>{children}</UserContext.Provider>;

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-md bg-bg p-md text-center text-ink">
      {unreachable && (
        <>
          <p>You&apos;re offline, or the server can&apos;t be reached.</p>
          <button type="button" onClick={() => void checkSession()} className="min-h-[44px] px-md underline">
            Try again
          </button>
        </>
      )}
    </div>
  );
}

/** The signed-in user. Only works inside `<SessionGate>`. */
export function useUser(): SessionUser {
  const user = useContext(UserContext);
  if (!user) throw new Error("useUser() was called outside <SessionGate>");
  return user;
}

/** Supabase keeps its session when it can't refresh it offline, so remove the cookies ourselves. */
function dropAuthCookies() {
  document.cookie.split(";").forEach((cookie) => {
    const name = cookie.split("=")[0].trim();
    if (/^sb-.+-auth-token(\.\d+)?$/.test(name)) document.cookie = `${name}=; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Path=/`;
  });
}

/** Last chance for changes that still wait. What can't be sent stays on the device for the next time this user signs in. */
async function sendWhatWaits() {
  const userId = getState().user?.id;
  if (!userId || navigator.onLine === false || !waitingChanges().some((change) => change.userId === userId)) return;
  const sending = import("@/lib/offline/sendChanges").then(({ sendChanges }) => sendChanges(userId));
  await Promise.race([sending.catch(() => 0), new Promise((resolve) => setTimeout(resolve, SIGN_OUT_WAIT_MS))]);
}

/** Clears everything saved on this device for the user, then opens /login. */
export async function signOut(): Promise<void> {
  await sendWhatWaits();
  signingOut = true;
  try {
    await Promise.race([
      Promise.all([createClient().auth.signOut(), clearPhone()]),
      new Promise((resolve) => setTimeout(resolve, SIGN_OUT_WAIT_MS)),
    ]);
  } catch {
    // The device is cleared below either way.
  }
  dropAuthCookies();
  rememberUser(null);
  await clearSavedRows();
  await clearUserCaches();
  window.location.assign(LOGIN);
}
