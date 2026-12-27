"use client";

import { useState } from "react";
import { Icon } from "@/components/retro";
import type { StudySession } from "@/lib/queries";
import { durationText } from "@/lib/timeline";
import { dateText } from "./studyFacts";
import type { OpenEdit } from "./StudySheet";

const FIRST = 5;

interface SessionHistoryProps {
  /** Of one subject, newest first. */
  sessions: StudySession[];
  now: Date;
  onEdit: OpenEdit;
}

export function SessionHistory({ sessions, now, onEdit }: SessionHistoryProps) {
  const [all, setAll] = useState(false);
  if (!sessions.length) return null;
  return (
    <div className="mt-5">
      <h3 className="font-pixel text-pixel text-dim">Study time</h3>
      <ul>
        {(all ? sessions : sessions.slice(0, FIRST)).map((session) => (
          <li key={session.id}>
            <button
              type="button"
              onClick={() => onEdit({ kind: "time", row: session, subjectId: session.subject_id })}
              className="flex min-h-[48px] w-full items-center gap-3 py-1 text-left"
            >
              <span className="w-[92px] shrink-0 text-body-md text-dim">{dateText(session.date, now)}</span>
              <span className="shrink-0 font-pixel text-pixel">{durationText(session.duration_minutes)}</span>
              <span className="min-w-0 flex-1 truncate text-body-md text-dim">{session.notes}</span>
              <Icon name="edit" size={19} className="text-dim" />
              <span className="sr-only">Change</span>
            </button>
          </li>
        ))}
      </ul>
      {sessions.length > FIRST && (
        <button type="button" onClick={() => setAll(!all)} className="min-h-[44px] font-pixel text-pixel text-dim underline underline-offset-4">
          {all ? "Show fewer" : `Show all ${sessions.length}`}
        </button>
      )}
    </div>
  );
}
