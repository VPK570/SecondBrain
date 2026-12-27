import { ask, follow, insist } from "./bridge";
import { isNative } from "./platform";

/**
 * Google refuses to sign people in inside an app's own web view. So the user's
 * browser opens on top of the app, and comes back through this address, which
 * Android gives to our app (see AndroidManifest.xml).
 */
const REDIRECT = "app.secondbrain.mobile://auth/callback";

const FAILED = "Sign-in didn't work. Please try again.";

type Result = { error: string | null };

/** Where a sign-in link has to lead to open this app. Also for the emailed link. */
export function nativeRedirectUrl(): string {
  return REDIRECT;
}

/** The code or the error in the address the browser came back with. */
export function readCallback(url: string): { code: string | null; error: string | null } {
  const [beforeHash, hash = ""] = url.split("#");
  const query = new URLSearchParams(beforeHash.split("?")[1] ?? "");
  // Supabase puts errors after "?", after "#", or in both places.
  const extra = new URLSearchParams(hash);
  const get = (name: string) => query.get(name) ?? extra.get(name);

  const code = get("code");
  if (code) return { code, error: null };
  const reason = `${get("error_code") ?? ""} ${get("error") ?? ""} ${get("error_description") ?? ""}`;
  if (/otp_expired|expired/i.test(reason)) return { code: null, error: "That link has expired or was already used. Ask for a new one." };
  if (/access_denied/i.test(reason)) return { code: null, error: "Sign-in was cancelled." };
  return { code: null, error: FAILED };
}

const supabase = async () => (await import("@/lib/supabase/client")).createClient();

/** The browser can hand over the same address twice, but a code only works once. */
const exchanges: Record<string, Promise<Result>> = {};

function exchange(code: string): Promise<Result> {
  exchanges[code] ??= (async () => {
    try {
      const { error } = await (await supabase()).auth.exchangeCodeForSession(code);
      if (!error) return { error: null };
      if (/verifier/i.test(`${error.name} ${error.message}`)) {
        return { error: "Open the link on the phone where you asked for it, or ask for a new one." };
      }
      return { error: navigator.onLine ? FAILED : "You're offline. Connect and try again." };
    } catch {
      return { error: FAILED };
    }
  })();
  return exchanges[code];
}

async function finish(url: string): Promise<Result> {
  const { code, error } = readCallback(url);
  return code ? exchange(code) : { error };
}

export async function signInWithGoogleNative(): Promise<Result> {
  if (!isNative()) return { error: "This only works in the Android app." };
  try {
    const { data, error } = await (await supabase()).auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: REDIRECT, skipBrowserRedirect: true },
    });
    if (error || !data.url) return { error: error?.message ?? FAILED };
    const page = data.url;
    const { url } = await insist((phone) => phone.signIn({ url: page }));
    return url ? await finish(url) : { error: "Sign-in was cancelled." };
  } catch (e) {
    return { error: (e as Error)?.message || FAILED };
  }
}

/**
 * Finishes a sign-in nobody is waiting for: the link from an email, or Android
 * closed the app while the browser was open.
 */
export function followSignInLinks() {
  follow("signIn", async () => {
    const { url } = await ask<{ url?: string }>({}, (phone) => phone.takeSignIn());
    if (!url) return;
    const { error } = await finish(url);
    if (!error) {
      window.location.replace("/");
      return;
    }
    // An old link must not throw out someone who is already signed in.
    const { data } = await (await supabase()).auth.getSession();
    if (!data.session) window.location.replace(`/login?error=${encodeURIComponent(error)}`);
  });
}
