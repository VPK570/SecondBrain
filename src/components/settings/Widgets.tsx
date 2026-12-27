"use client";

import { Button, Section } from "@/components/retro";
import { addWidget, type WidgetKind } from "@/lib/native";
import { toast } from "@/lib/toast";
import { SettingRow } from "./parts";

const WIDGETS: { kind: WidgetKind; title: string; sub: string }[] = [
  { kind: "now", title: "Now and next", sub: "What is on, the time left and what follows" },
  { kind: "habits", title: "Habits today", sub: "How many are done and which are left" },
  { kind: "add", title: "Quick add", sub: "Opens the box to write something down" },
];

export function Widgets() {
  async function add(kind: WidgetKind) {
    if (await addWidget(kind)) return;
    toast.info("Hold an empty spot on your home screen, tap Widgets, then Second Brain.");
  }
  return (
    <Section title="Home screen widgets">
      {WIDGETS.map(({ kind, title, sub }) => (
        <SettingRow key={kind} title={title} sub={sub}>
          <Button aria-label={`Add ${title}`} onClick={() => void add(kind)}>
            Add
          </Button>
        </SettingRow>
      ))}
    </Section>
  );
}
