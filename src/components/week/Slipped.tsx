import { Button, Chip, Empty, Row, Section } from "@/components/retro";
import { dayInText } from "@/lib/taskWhen";
import { lateSince, type TaskItem } from "@/lib/timeline";

interface SlippedProps {
  items: TaskItem[];
  days: { label: string; day: string }[];
  now: Date;
  onFinish: (item: TaskItem) => void;
  onOpen: (item: TaskItem) => void;
  onMove: (items: TaskItem[], day: string) => void;
  onDrop: (item: TaskItem) => void;
}

/** What didn't happen on its day, and what to do with it. */
export function Slipped({ items, days, now, onFinish, onOpen, onMove, onDrop }: SlippedProps) {
  return (
    <Section title="Slipped" tone={items.length ? "late" : undefined}>
      {items.length === 0 && <Empty>Nothing slipped. Everything is done or still ahead.</Empty>}
      <ul>
        {items.map((item) => (
          <li key={item.key} className="border-b-3 border-line py-2">
            <Row
              kind="task"
              title={item.title}
              sub={`Was for ${dayInText(lateSince(item.task), now)}`}
              onToggle={() => onFinish(item)}
              onOpen={() => onOpen(item)}
            />
            <div role="group" aria-label={`What to do with ${item.title}`} className="flex flex-wrap gap-3 p-[3px] pb-1.5">
              {days.map(({ label, day }) => (
                <Chip key={day} onClick={() => onMove([item], day)}>
                  {label}
                </Chip>
              ))}
              <Chip onClick={() => onDrop(item)}>Drop</Chip>
            </div>
          </li>
        ))}
      </ul>
      {items.length > 0 && <p className="mt-3 text-body-md text-dim">Dropped tasks lose their day and stay in Tasks.</p>}
      {items.length > 1 && (
        <Button variant="main" className="ml-[3px] mt-4" onClick={() => onMove(items, days[0].day)}>
          Move all {items.length} to tomorrow
        </Button>
      )}
    </Section>
  );
}
