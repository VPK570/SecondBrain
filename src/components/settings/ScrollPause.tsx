"use client";

import { useState } from "react";
import useSWR from "swr";
import { usePhoneStatus } from "@/components/phone/usePhoneStatus";
import { Button, ButtonLink, Chip, Field, Section, Sheet } from "@/components/retro";
import { DEFAULT_PAUSE, getPauseConfig, listApps, setPauseConfig, type AppRef, type PauseConfig } from "@/lib/native";
import { CheckRow, numberOptions } from "./parts";

const minutes = (n: number) => (n === 1 ? "1 minute" : `${n} minutes`);

/** Which apps get a pause before they open, and how it behaves. Kept on this phone. */
export function ScrollPause() {
  const status = usePhoneStatus();
  const { data, mutate } = useSWR<PauseConfig>("pauseConfig", getPauseConfig);
  const [picking, setPicking] = useState(false);
  const config = data ?? DEFAULT_PAUSE;

  const save = (patch: Partial<PauseConfig>) => {
    const next = { ...config, ...patch };
    void mutate(next, { revalidate: false });
    void setPauseConfig(next);
  };
  const setApp = (app: AppRef, on: boolean) =>
    save({ apps: config.apps.filter((other) => other.pkg !== app.pkg).concat(on ? app : []) });

  return (
    <Section title="Scroll pause">
      <p className="text-body-md text-dim">Opening one of these apps first shows a short pause with what&apos;s next.</p>
      {status && !status.pauseService && (
        <div className="my-3 border-3 border-line bg-panel p-3">
          <p className="text-body-md">The pause is off. Android needs one switch from you first.</p>
          <ButtonLink variant="main" href="/settings/phone?step=pause" className="mb-[3px] ml-[3px] mt-3">
            Set it up
          </ButtonLink>
        </div>
      )}
      {data && (
        <>
          <div className="flex flex-wrap gap-3 p-[3px] pt-4">
            {config.apps.map((app) => (
              <Chip key={app.pkg} icon="x" aria-label={`Remove ${app.label}`} className="max-w-full" onClick={() => setApp(app, false)}>
                <span className="truncate">{app.label}</span>
              </Chip>
            ))}
            <Chip icon="plus" onClick={() => setPicking(true)}>
              {config.apps.length ? "Add apps" : "Pick apps"}
            </Chip>
          </div>
          <div className="grid gap-4 pt-4 sm:grid-cols-3">
            <Field as="select" label="Pause for" value={config.seconds} onChange={(e) => save({ seconds: Number(e.target.value) })}>
              {numberOptions([3, 5, 10, 20, 30], config.seconds, (n) => `${n} seconds`)}
            </Field>
            <Field as="select" label="Then leave me for" value={config.allowMinutes} onChange={(e) => save({ allowMinutes: Number(e.target.value) })}>
              {numberOptions([1, 5, 10, 15, 30, 60], config.allowMinutes, minutes)}
            </Field>
            <Field as="select" label="Tell me the time after" value={config.nudgeMinutes} onChange={(e) => save({ nudgeMinutes: Number(e.target.value) })}>
              {numberOptions([0, 10, 15, 20, 30, 45, 60], config.nudgeMinutes, (n) => (n === 0 ? "Never" : minutes(n)))}
            </Field>
          </div>
        </>
      )}
      <Sheet open={picking} onClose={() => setPicking(false)} title="Pick apps" full>
        <AppList chosen={config.apps} onChange={setApp} />
        <div className="sticky bottom-0 bg-bg px-[3px] pb-[3px] pt-3">
          <Button variant="main" className="w-full" onClick={() => setPicking(false)}>
            Done
          </Button>
        </div>
      </Sheet>
    </Section>
  );
}

function AppList({ chosen, onChange }: { chosen: AppRef[]; onChange: (app: AppRef, on: boolean) => void }) {
  const { data: apps } = useSWR<AppRef[]>("phoneApps", listApps, { revalidateOnFocus: false });
  const [query, setQuery] = useState("");
  // The order from when it opened, so an app doesn't jump away when it is tapped.
  const [first] = useState(() => chosen.map((app) => app.pkg));

  if (!apps) return <p role="status" className="text-dim">Looking for your apps...</p>;
  if (!apps.length) return <p className="text-dim">Your apps couldn&apos;t be listed. Close this and try again.</p>;

  const wanted = query.trim().toLowerCase();
  const rank = (app: AppRef) => (first.indexOf(app.pkg) >= 0 ? 0 : 1);
  const found = apps
    .map((app, index) => ({ app, index }))
    .filter(({ app }) => app.label.toLowerCase().indexOf(wanted) >= 0)
    .sort((a, b) => rank(a.app) - rank(b.app) || a.index - b.index);
  return (
    <>
      <Field type="search" label="Find an app" value={query} onChange={(event) => setQuery(event.target.value)} />
      <div className="mt-3">
        {found.map(({ app }) => (
          <CheckRow
            key={app.pkg}
            label={app.label}
            checked={chosen.some((other) => other.pkg === app.pkg)}
            onChange={(on) => onChange(app, on)}
          />
        ))}
        {!found.length && <p className="py-4 text-dim">No app with that name.</p>}
      </div>
    </>
  );
}
