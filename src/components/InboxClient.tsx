"use client";

import { useMemo, useState } from "react";
import { InboxCard, type InboxChoice } from "@/components/inbox/InboxCard";
import { Button, ButtonLink, Empty, LoadState, Page, PageTop, Section, Segmented } from "@/components/retro";
import { useCapture } from "@/components/layout/shell-context";
import { useRowLimit } from "@/components/tasks/useRowLimit";
import { dismissInboxItem, inboxToNote, inboxToTask, isAiSorted, sortWithAi } from "@/lib/inboxActions";
import { useInboxItems, type InboxItem } from "@/lib/queries";
import { useUser } from "@/lib/session";
import { toast } from "@/lib/toast";

type Filter = "all" | "task" | "note";

const FILTERS: { value: Filter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "task", label: "Tasks" },
  { value: "note", label: "Notes" },
];

const isKind = (item: InboxItem, filter: Filter) =>
  filter === "all" || (filter === "task" ? item.suggested_type === "task" : item.suggested_type === "note" || item.suggested_type === "idea");

const run: Record<InboxChoice, (userId: string, item: InboxItem) => Promise<boolean>> = {
  task: inboxToTask,
  note: inboxToNote,
  ai: sortWithAi,
  delete: dismissInboxItem,
};

/** Things saved to sort out later. */
export function InboxClient() {
  const { id: userId } = useUser();
  const capture = useCapture();
  const inbox = useInboxItems(userId);
  const [filter, setFilter] = useState<Filter>("all");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [sorting, setSorting] = useState<{ at: number; total: number } | null>(null);
  const { limit, endRef } = useRowLimit();

  const waiting = useMemo(() => inbox.items.filter((item) => item.state === "inbox"), [inbox.items]);
  const shown = waiting.filter((item) => isKind(item, filter));
  const forAi = waiting.filter((item) => !isAiSorted(item));

  async function choose(item: InboxItem, choice: InboxChoice) {
    setBusyId(item.id);
    await run[choice](userId, item);
    setBusyId(null);
  }

  async function sortAll() {
    let sorted = 0;
    // Stops at the first one that fails: the others would fail too, offline or over the daily limit.
    while (sorted < forAi.length) {
      setSorting({ at: sorted + 1, total: forAi.length });
      if (!(await sortWithAi(userId, forAi[sorted], true))) break;
      sorted++;
    }
    setSorting(null);
    if (sorted) toast.success(`Sorted ${sorted} of ${forAi.length}. Look in Today and Review.`);
  }

  return (
    <Page>
      <PageTop title="Inbox" back="/more" />
      <LoadState of={[inbox]}>
        {waiting.length === 0 ? (
          <Section>
            <Empty
              mon="scribb"
              action={
                <div className="flex flex-wrap gap-3">
                  <ButtonLink href="/today" variant="main">
                    Go to Today
                  </ButtonLink>
                  <Button icon="plus" onClick={() => capture.open()}>
                    Add something
                  </Button>
                </div>
              }
            >
              All sorted. Anything you save for later lands here.
            </Empty>
          </Section>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-3 px-[18px] pt-2">
              <Segmented label="Show" value={filter} options={FILTERS} onChange={setFilter} />
              {(forAi.length > 1 || sorting) && (
                <Button className="m-[3px]" busy={sorting !== null || busyId !== null} onClick={() => void sortAll()}>
                  {sorting ? `Sorting ${sorting.at} of ${sorting.total}` : "Sort all with AI"}
                </Button>
              )}
            </div>
            <Section title={shown.length ? `${shown.length} to sort` : undefined}>
              {shown.length === 0 && <Empty mon="scribb">Nothing of that kind here.</Empty>}
              <ul>
                {shown.slice(0, limit).map((item) => (
                  <InboxCard
                    key={item.id}
                    item={item}
                    canAskAi={!isAiSorted(item)}
                    busy={sorting !== null || busyId === item.id}
                    onChoose={(choice) => void choose(item, choice)}
                  />
                ))}
              </ul>
              {shown.length > limit && <div ref={endRef} />}
            </Section>
          </>
        )}
      </LoadState>
    </Page>
  );
}
