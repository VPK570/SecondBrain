"use client";

import { useState, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { isNative, nativeRedirectUrl, signInWithGoogleNative } from "@/lib/native";
import { createClient } from "@/lib/supabase/client";

export default function LoginForm() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const router = useRouter();
  const searchParams = useSearchParams();
  const supabase = createClient();

  useEffect(() => {
    const err = searchParams.get("error");
    // The phone app puts its own message in the address. On the website anyone
    // can write that address, so its text is never shown.
    if (err) setError(isNative() ? err : "Authentication failed. Please try again.");

    // The same check SessionGate makes, so the two can't send you back and forth.
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) router.replace("/");
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleGoogleLogin() {
    setLoading(true);
    setError("");
    if (isNative()) {
      const { error } = await signInWithGoogleNative();
      setLoading(false);
      if (error) setError(error);
      else router.replace("/");
      return;
    }
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
      },
    });
    if (error) {
      setError(error.message);
      setLoading(false);
    }
  }

  async function handleMagicLink(e: React.FormEvent) {
    e.preventDefault();
    if (!email) return;
    setLoading(true);
    setError("");
    setMessage("");

    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: {
        emailRedirectTo: isNative() ? nativeRedirectUrl() : `${window.location.origin}/auth/callback`,
      },
    });

    if (error) {
      setError(error.message);
    } else {
      setMessage("Check your email for the login link.");
    }
    setLoading(false);
  }

  return (
    <div className="flex flex-col gap-md">
      <button
        onClick={handleGoogleLogin}
        disabled={loading}
        className="w-full py-sm px-md rounded bg-primary-container text-on-primary-container font-medium hover:brightness-110 transition-all active:scale-[0.98] disabled:opacity-50"
      >
        {loading ? "Redirecting..." : "Continue with Google"}
      </button>
      <div className="relative">
        <div className="absolute inset-0 flex items-center">
          <div className="w-full border-t border-outline-variant" />
        </div>
        <div className="relative flex justify-center text-[11px]">
          <span className="bg-surface-container px-sm text-muted-foreground font-label-md">
            or
          </span>
        </div>
      </div>
      <form onSubmit={handleMagicLink} className="flex flex-col gap-sm">
        <input
          type="email"
          placeholder="Email address"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          className="w-full bg-surface border border-outline-variant rounded px-sm py-sm font-body-md text-body-md text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary transition-colors"
        />
        <button
          type="submit"
          disabled={loading || !email}
          className="w-full py-sm px-md rounded border border-outline-variant text-foreground font-medium hover:bg-surface-container-high transition-colors active:scale-[0.98] disabled:opacity-50"
        >
          {loading ? "Sending..." : "Send Magic Link"}
        </button>
      </form>

      {message && (
        <p className="font-label-md text-label-md text-primary text-center">
          {message}
        </p>
      )}
      {error && (
        <p className="font-label-md text-label-md text-red-400 text-center">
          {error}
        </p>
      )}
    </div>
  );
}
