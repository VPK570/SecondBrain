"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/retro/Button";
import { Field } from "@/components/retro/Field";
import { isNative, nativeRedirectUrl, signInWithGoogleNative } from "@/lib/native";
import { safeNextPath } from "@/lib/safeNextPath";
import { createClient } from "@/lib/supabase/client";
import { OFFLINE, problemText, sendProblem } from "./problems";

/** Supabase sends one email a minute to the same person. */
const RESEND_AFTER_SECONDS = 60;

type Busy = "google" | "email" | null;

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [wait, setWait] = useState(0);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusyState] = useState<Busy>(null);
  // A second tap can come before the button is drawn as disabled.
  const running = useRef(false);
  const setBusy = (next: Busy) => {
    running.current = next !== null;
    setBusyState(next);
  };

  const nextPath = () => safeNextPath(params.get("next"), window.location.origin);
  const enter = () => {
    const next = nextPath();
    // Only the server knows its /api addresses, so those need a real page load.
    if (next === "/") router.replace("/");
    else window.location.replace(next);
  };

  useEffect(() => {
    const error = params.get("error");
    // The app writes its own message in the address. On the website anyone can, so there only the code counts.
    if (error) setProblem(isNative() ? error : problemText(error));

    // The same check SessionGate makes, so the two can't send you back and forth.
    createClient()
      .auth.getSession()
      .then(({ data }) => data.session && enter())
      .catch(() => {});

    // Coming back from Google with the Back button shows this page as it was left: busy.
    const onShow = (event: PageTransitionEvent) => event.persisted && setBusy(null);
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  /** Where the browser has to come back to. */
  function returnUrl() {
    if (isNative()) return nativeRedirectUrl();
    const next = nextPath();
    return `${window.location.origin}/auth/callback${next === "/" ? "" : `?next=${encodeURIComponent(next)}`}`;
  }

  function begin(what: Busy): boolean {
    if (running.current) return false;
    setProblem(navigator.onLine ? null : OFFLINE);
    if (!navigator.onLine) return false;
    setBusy(what);
    return true;
  }

  async function withGoogle() {
    if (!begin("google")) return;
    if (isNative()) {
      const { error } = await signInWithGoogleNative();
      if (!error) return enter();
      setProblem(error);
      setBusy(null);
      return;
    }
    const { error } = await createClient()
      .auth.signInWithOAuth({ provider: "google", options: { redirectTo: returnUrl() } })
      .catch((e: Error) => ({ error: e }));
    // Without an error the browser is on its way to Google.
    if (!error) return;
    setProblem(problemText("auth_failed"));
    setBusy(null);
  }

  async function sendLink(address: string) {
    if (!address || !begin("email")) return;
    const { error } = await createClient()
      .auth.signInWithOtp({ email: address, options: { emailRedirectTo: returnUrl() } })
      .catch((e: Error) => ({ error: e }));
    setBusy(null);
    if (error) {
      setProblem(sendProblem(error));
      return;
    }
    setSentTo(address);
    setWait(RESEND_AFTER_SECONDS);
  }

  const alert = problem && (
    <p role="alert" className="mb-5 border-3 border-line bg-panel px-3 py-2.5 text-body-md">
      {problem}
    </p>
  );

  if (sentTo) {
    return (
      <div>
        {alert}
        <h2 className="font-title text-section">Check your email</h2>
        <p role="status" className="mt-2 break-words text-body-lg">
          We sent a sign-in link to <strong>{sentTo}</strong>. Open it {isNative() ? "on this phone" : "in this browser"}. It
          can take a minute, and it may be in spam.
        </p>
        <div className="mx-[3px] mt-6 flex flex-wrap gap-3">
          <Button busy={busy === "email"} disabled={wait > 0} onClick={() => void sendLink(sentTo)}>
            {wait > 0 ? `Send again in ${wait}` : "Send again"}
          </Button>
          <Button
            onClick={() => {
              setSentTo(null);
              setProblem(null);
            }}
          >
            Go back
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div>
      {alert}
      <Button
        variant="main"
        className="mx-[3px] min-h-[54px] w-[calc(100%-6px)] text-pixel-lg"
        busy={busy === "google"}
        disabled={busy !== null}
        onClick={() => void withGoogle()}
      >
        {busy === "google" ? "Waiting for Google..." : "Continue with Google"}
      </Button>
      <p className="my-6 flex items-center gap-3 font-pixel text-pixel text-dim before:h-[3px] before:flex-1 before:bg-line after:h-[3px] after:flex-1 after:bg-line">
        or
      </p>
      <form
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          void sendLink(email.trim());
        }}
      >
        <Field
          type="email"
          name="email"
          label="Email"
          autoComplete="email"
          required
          placeholder="you@example.com"
          value={email}
          hint="No password. We send you a link that signs you in."
          onChange={(event) => setEmail(event.target.value)}
        />
        <Button type="submit" className="mx-[3px] mt-4 w-[calc(100%-6px)]" busy={busy === "email"} disabled={busy !== null || !email.trim()}>
          {busy === "email" ? "Sending..." : "Email me a link"}
        </Button>
      </form>
    </div>
  );
}
