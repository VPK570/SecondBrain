"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useUser } from "@/lib/session";
import { createClient } from "@/lib/supabase/client";
import { toast } from "@/lib/toast";

interface CalendarOption {
  id: string;
  name: string;
  primary: boolean;
}

// The primary calendar is stored as Google's "primary" alias.
const storedId = (c: CalendarOption) => (c.primary ? "primary" : c.id);

/** Choose which Google calendars feed the Today schedule and the daily brief. */
export function CalendarPicker() {
  const user = useUser();
  const supabase = createClient();
  const [calendars, setCalendars] = useState<CalendarOption[] | null>(null);
  const [selected, setSelected] = useState<string[]>(["primary"]);
  const [problem, setProblem] = useState<"needs_reconnect" | "failed" | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const [res, { data: settings }] = await Promise.all([
        apiFetch("/api/google-calendar/calendars").catch(() => null),
        supabase.from("user_settings").select("calendar_ids").maybeSingle(),
      ]);
      if (cancelled) return;
      if (settings?.calendar_ids) setSelected(settings.calendar_ids as string[]);
      if (!res?.ok) {
        const body = res ? await res.json().catch(() => ({})) : {};
        setProblem(body.error === "needs_reconnect" ? "needs_reconnect" : "failed");
        return;
      }
      setCalendars(((await res.json()) as { calendars: CalendarOption[] }).calendars);
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [supabase]);

  async function toggle(c: CalendarOption) {
    const id = storedId(c);
    const next = selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id];
    if (next.length > 10) {
      toast.error("Pick at most 10 calendars.");
      return;
    }
    const previous = selected;
    setSelected(next);
    setSaving(true);
    const { data, error } = await supabase
      .from("user_settings")
      .update({ calendar_ids: next })
      .eq("user_id", user.id)
      .select("user_id");
    setSaving(false);
    if (error || !data?.length) {
      setSelected(previous);
      toast.error("Couldn't save calendar choice. Did you run migration 013?");
    }
  }

  if (problem === "needs_reconnect") {
    return (
      <p className="px-md pb-sm font-label-md text-label-md text-muted-foreground">
        To choose calendars,{" "}
        <a href="/api/google-calendar/auth" className="text-primary underline">
          reconnect Google Calendar
        </a>
        . Until then your main calendar is shown.
      </p>
    );
  }
  if (problem === "failed") {
    return (
      <p className="px-md pb-sm font-label-md text-label-md text-muted-foreground">
        Couldn&apos;t load your calendars.
      </p>
    );
  }
  if (!calendars) {
    return (
      <div className="px-md pb-sm">
        <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <fieldset className="flex flex-col gap-1 px-md pb-sm" disabled={saving}>
      <legend className="mb-1 font-label-md text-label-md text-muted-foreground">
        Show events from
      </legend>
      {calendars.map((c) => (
        <label key={c.id} className="flex items-center gap-sm font-body-md text-body-md text-foreground">
          <input
            type="checkbox"
            className="h-4 w-4 accent-primary"
            checked={selected.includes(storedId(c))}
            onChange={() => toggle(c)}
          />
          <span className="truncate">{c.name}</span>
          {c.primary && <span className="font-label-sm text-label-sm text-muted-foreground">main</span>}
        </label>
      ))}
    </fieldset>
  );
}
