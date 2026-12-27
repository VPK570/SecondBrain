import { Button, IconButton, Mon } from "@/components/retro";
import type { Checkin } from "@/lib/checkin";

const text = {
  morning: { title: "Plan your day", sub: "One minute, up to three things.", button: "Plan", mon: "tikk" },
  evening: { title: "Wrap up your day", sub: "See what you did, move the rest.", button: "Wrap up", mon: "tock" },
} as const;

/** The morning plan or the evening wrap-up, offered once a day. */
export function CheckinCard({ kind, onOpen, onClose }: { kind: Checkin; onOpen: () => void; onClose: () => void }) {
  const { title, sub, button, mon } = text[kind];
  return (
    <section
      aria-label={title}
      className="mx-[18px] mt-4 flex items-center gap-2.5 border-3 border-line bg-panel py-2 pl-2.5 pr-1"
    >
      <Mon name={mon} size={42} />
      <div className="min-w-0 flex-1">
        <h2 className="text-row">{title}</h2>
        <p className="text-sub text-dim">{sub}</p>
      </div>
      <Button variant="main" className="shrink-0" onClick={onOpen}>
        {button}
      </Button>
      <IconButton icon="x" label="Not today" onClick={onClose} />
    </section>
  );
}
