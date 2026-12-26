"use client";

import { useEffect, useState } from "react";
import useSWR from "swr";
import { ChevronDown, Loader2, RefreshCw, Sparkles } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { toast } from "@/lib/toast";
import type { BriefResult } from "@/lib/brief/server";

const COLLAPSED_KEY = "sb:brief-collapsed";

async function fetchBrief(day: string, regenerate = false): Promise<BriefResult> {
  const res = await apiFetch("/api/brief", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ day, tzOffsetMinutes: new Date().getTimezoneOffset(), regenerate }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? `Brief failed (${res.status})`);
  return body as BriefResult;
}

/** Collapsible daily brief at the top of Today. */
export function BriefCard({ day }: { day: string }) {
  const { data, error, isLoading, mutate } = useSWR(`brief:${day}`, () => fetchBrief(day), {
    revalidateOnFocus: false,
    shouldRetryOnError: false,
  });
  const [collapsed, setCollapsed] = useState(false);
  const [regenerating, setRegenerating] = useState(false);

  useEffect(() => {
    setCollapsed(localStorage.getItem(COLLAPSED_KEY) === "1");
  }, []);

  function toggle() {
    const next = !collapsed;
    setCollapsed(next);
    localStorage.setItem(COLLAPSED_KEY, next ? "1" : "0");
  }

  async function regenerate() {
    setRegenerating(true);
    try {
      const fresh = await fetchBrief(day, true);
      await mutate(fresh, { revalidate: false });
      if (fresh.reason === "quota") toast.info("Daily AI limit reached, showing a plain summary.");
      else if (fresh.reason === "ai_failed") toast.error("AI brief failed, showing a plain summary.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't refresh the brief.");
    } finally {
      setRegenerating(false);
    }
  }

  if (error && !data) return null;

  return (
    <section className="rounded-xl bg-surface-container p-md shadow-sm" aria-label="Daily brief">
      <div className="flex items-center justify-between gap-sm">
        <button
          type="button"
          onClick={toggle}
          aria-expanded={!collapsed}
          className="flex min-w-0 flex-1 items-center gap-2 text-left"
        >
          <Sparkles className="h-4 w-4 shrink-0 text-primary" />
          <h2 className="font-headline-sm text-headline-sm font-semibold text-on-surface">Daily brief</h2>
          <ChevronDown
            className={`h-4 w-4 text-on-surface-variant transition-transform ${collapsed ? "-rotate-90" : ""}`}
          />
        </button>
        {!collapsed && data && (
          <button
            type="button"
            onClick={regenerate}
            disabled={regenerating}
            aria-label="Regenerate brief"
            className="rounded-full p-1.5 text-on-surface-variant hover:bg-surface-container-high disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${regenerating ? "animate-spin" : ""}`} />
          </button>
        )}
      </div>

      {!collapsed && (
        <div className="mt-sm">
          {isLoading || !data ? (
            <div className="flex items-center gap-2 font-body-md text-body-md text-on-surface-variant">
              <Loader2 className="h-4 w-4 animate-spin" /> Putting your day together…
            </div>
          ) : (
            <>
              <ul className="flex flex-col gap-1 font-body-md text-body-md text-on-surface">
                {data.brief.lines.map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ul>
              {data.brief.top3.length > 0 && (
                <div className="mt-sm">
                  <p className="font-label-sm text-label-sm uppercase tracking-wider text-on-surface-variant">
                    Start with
                  </p>
                  <ol className="mt-1 list-decimal pl-5 font-body-md text-body-md text-on-surface">
                    {data.brief.top3.map((t) => (
                      <li key={t}>{t}</li>
                    ))}
                  </ol>
                </div>
              )}
              {data.source === "fallback" && (
                <p className="mt-sm font-label-sm text-label-sm text-on-surface-variant">
                  {data.reason === "quota" ? "Plain summary: daily AI limit reached." : "Plain summary (AI unavailable)."}
                </p>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}
