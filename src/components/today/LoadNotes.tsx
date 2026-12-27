import type { Loadable } from "@/components/retro";

export interface LoadPart {
  /** As it reads in a sentence: "your calendar". */
  name: string;
  state: Loadable;
}

const list = (names: string[]) =>
  names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;

/** Says which smaller parts of the day are missing or old, while the rest works as usual. */
export function LoadNotes({ parts }: { parts: LoadPart[] }) {
  const failed = parts.filter((part) => part.state.status === "error");
  const stale = parts.filter((part) => part.state.stale);
  const shown = failed.length ? failed : stale;
  if (!shown.length) return null;
  // Study lists come from several tables, but are one thing to the reader.
  const names = shown.map((part) => part.name).filter((name, i, all) => all.indexOf(name) === i);
  const advice = shown.map((part) => part.state.error).find((error) => error?.kind === "needs-migration")?.message;
  return (
    <div role="status" className="mx-[18px] mt-4 flex items-center gap-3 border-3 border-line bg-panel py-1 pl-3 text-body-md">
      <p className="min-w-0 flex-1 break-words py-1.5">
        {failed.length ? `Couldn't load ${list(names)}.` : `Couldn't refresh ${list(names)}, so this may be out of date.`} {advice}
      </p>
      <button
        type="button"
        onClick={() => shown.forEach((part) => part.state.retry())}
        className="min-h-[44px] shrink-0 px-3 font-pixel text-pixel text-task-ink"
      >
        Try again
      </button>
    </div>
  );
}
