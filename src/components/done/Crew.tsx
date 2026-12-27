import { kinds, Mon, Section, type Kind, type MonName } from "@/components/retro";
import { levelFor, LEVEL_STEPS } from "@/lib/done";

interface CrewProps {
  /** Totals behind the levels. Null while a list isn't loaded. */
  totals: Record<Kind, number | null>;
  /** Potto as it looks for the longest streak. */
  potto: MonName;
}

const crew: { kind: Kind; grows: string }[] = [
  { kind: "task", grows: "Grows when you finish tasks" },
  { kind: "habit", grows: "Grows when you keep a habit" },
  { kind: "event", grows: "Grows with every hour of focus or study" },
  { kind: "note", grows: "Grows with every note" },
];

/** The four creatures and how far they have come. */
export function Crew({ totals, potto }: CrewProps) {
  return (
    <Section title="Your crew">
      <ul>
        {crew.map(({ kind, grows }) => {
          const total = totals[kind];
          const level = total === null ? null : levelFor(total, LEVEL_STEPS[kind]);
          return (
            <li
              key={kind}
              className={`${kinds[kind].className} grid grid-cols-[64px_minmax(0,1fr)] items-center gap-3.5 border-b-3 border-line py-3`}
            >
              <Mon name={kind === "habit" ? potto : kinds[kind].mon} size={64} />
              <div>
                <div className="flex items-baseline justify-between gap-3">
                  <h3 className="font-title text-card">{kinds[kind].monName}</h3>
                  {level && <span className="font-pixel text-[19px] text-kind-ink">Level {level.level}</span>}
                </div>
                <p className="text-body-md text-dim">{grows}</p>
                {level && (
                  <span
                    role="img"
                    aria-label={`${level.have} of ${level.need} to level ${level.level + 1}`}
                    className="mt-[7px] block h-3 bg-[repeating-linear-gradient(90deg,rgb(var(--panel))_0_10px,transparent_10px_13px)]"
                  >
                    <span
                      className="block h-full bg-[repeating-linear-gradient(90deg,rgb(var(--c))_0_10px,transparent_10px_13px)]"
                      style={{ width: `${(level.have / level.need) * 100}%` }}
                    />
                  </span>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}
