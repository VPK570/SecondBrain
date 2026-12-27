"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { Button, ButtonLink, Icon, Mon, Page, PageTop, Pill, Section, type MonName } from "@/components/retro";
import { askNotifications, openAccessibility, openAppInfo, openUsageAccess, type PhoneStatus } from "@/lib/native";
import { saveSetupStep, SETUP_STEPS, setupStep, type SetupStep } from "./setupProgress";
import { useNative } from "./useNative";
import { checkPhoneStatus, usePhoneStatus } from "./usePhoneStatus";

interface Step {
  title: string;
  mon: MonName;
  why: string;
  /** What the switch lets the app do, and what it doesn't. */
  allows: string;
  isOn: (status: PhoneStatus) => boolean;
  button: string;
  open: () => Promise<unknown>;
  help?: (status: PhoneStatus | null) => ReactNode;
}

const STEPS: Record<SetupStep, Step> = {
  notifications: {
    title: "Notifications",
    mon: "tock",
    why: "So your tasks, events and habits can ring on time, even when the app is closed.",
    allows: "The app may show and ring reminders. They are made on this phone, and your list of reminders stays on it.",
    isOn: (status) => status.notifications,
    button: "Turn on",
    open: askNotifications,
  },
  battery: {
    title: "Stay awake",
    mon: "potto1",
    why: "To save battery, Android puts apps to sleep, and an app that sleeps can ring late or not at all.",
    allows: "Android may wake the app for reminders and widgets. The app sees nothing new about you.",
    isOn: (status) => status.batteryUnrestricted,
    button: "Open app info",
    open: openAppInfo,
    help: (status) => <BatteryHelp samsung={/samsung/i.test(status?.manufacturer ?? "")} />,
  },
  pause: {
    title: "Scroll pause",
    mon: "tikk",
    why: "Opening Instagram or YouTube first shows a short pause with what's next on your list.",
    allows:
      "Android calls this accessibility and warns about it for every app. Ours only learns that an app you picked was opened. It can't read your screen or what you type, and nothing leaves the phone.",
    isOn: (status) => status.pauseService,
    button: "Open accessibility",
    open: openAccessibility,
    help: () => <PauseHelp />,
  },
  usage: {
    title: "Screen time",
    mon: "scribb",
    why: "So the Done page can show how long you spent in each app, and the scroll pause can count it right.",
    allows: "The app sees how long each app was open, not what you did in it. The numbers stay on this phone.",
    isOn: (status) => status.usageAccess,
    button: "Open the setting",
    open: openUsageAccess,
    help: () => <List items={["Find Second Brain in the list.", "Switch it on, then come back here."]} />,
  },
};

/** One permission at a time, with the reason for it. Opens by itself the first time, and from Settings. */
export function PhoneSetup() {
  const native = useNative();
  const asked = useSearchParams().get("step");
  if (!native) {
    return (
      <Page>
        <PageTop title="Phone setup" back="/settings" />
        <Section>
          <p className="text-body-lg text-dim">This page is for our Android app. There is nothing to set up in a browser.</p>
        </Section>
      </Page>
    );
  }
  const only = SETUP_STEPS.find((step) => step === asked);
  return <Guide key={only ?? "all"} only={only} />;
}

/** `only`: Settings asked for one step, so there is no next one. */
function Guide({ only }: { only?: SetupStep }) {
  const status = usePhoneStatus();
  // Where the first run stopped, or null when it was finished before.
  const [resume] = useState(() => {
    const saved = setupStep();
    return saved === "done" ? null : saved;
  });
  const [index, setIndex] = useState(() => SETUP_STEPS.indexOf(only ?? resume ?? SETUP_STEPS[0]));
  const id = SETUP_STEPS[index] as SetupStep | undefined;
  const top = useRef<HTMLHeadingElement>(null);

  const firstRun = resume !== null && !only;
  useEffect(() => {
    if (firstRun) saveSetupStep(id ?? "done");
  }, [firstRun, id]);
  // Walking away counts as finished. If Android closes the app instead, this doesn't run and the guide goes on.
  useEffect(() => {
    if (!firstRun) return;
    return () => saveSetupStep("done");
  }, [firstRun]);

  const go = (to: number) => {
    setIndex(to);
    top.current?.closest("main")?.scrollTo(0, 0);
    top.current?.focus({ preventScroll: true });
  };

  if (!id) return <Summary status={status} />;
  const step = STEPS[id];
  const on = status ? step.isOn(status) : null;

  return (
    <Page>
      <PageTop title="Phone setup" back="/settings" />
      <Section>
        <div className="flex items-center justify-between gap-3">
          <p className="font-pixel text-pixel text-dim">{only ? "Right now" : `Step ${index + 1} of ${SETUP_STEPS.length}`}</p>
          <div role="status">
            {on !== null && <Pill kind={on ? "habit" : undefined}>{on ? "On" : "Off"}</Pill>}
          </div>
        </div>
        <div className="mt-4 flex items-center gap-4">
          <Mon name={step.mon} size={72} />
          <h2 ref={top} tabIndex={-1} className="min-w-0 break-words font-title text-page outline-none">
            {step.title}
          </h2>
        </div>
        <p className="mt-4 text-[18px] font-semibold leading-snug">{step.why}</p>
        <p className="mt-3 text-body-md text-dim">{step.allows}</p>
        {!on && step.help && <div className="mt-5 border-3 border-line bg-panel p-3.5">{step.help(status)}</div>}
        <div className="mx-[3px] mt-6 flex flex-wrap gap-3">
          {!on && (
            <Button variant="main" className="flex-1" onClick={() => void step.open().then(checkPhoneStatus)}>
              {step.button}
            </Button>
          )}
          {only ? (
            <ButtonLink href="/settings" variant={on ? "main" : "plain"} className={on ? "flex-1" : undefined}>
              {on ? "Done" : "Not now"}
            </ButtonLink>
          ) : (
            <Button variant={on ? "main" : "plain"} className={on ? "flex-1" : undefined} onClick={() => go(index + 1)}>
              {on ? "Next" : "Skip"}
            </Button>
          )}
        </div>
        {!only && index > 0 && (
          <button type="button" onClick={() => go(index - 1)} className="mt-4 flex min-h-[44px] items-center gap-1.5 font-pixel text-pixel text-dim">
            <Icon name="left" size={19} />
            Back
          </button>
        )}
      </Section>
    </Page>
  );
}

function Summary({ status }: { status: PhoneStatus | null }) {
  const all = status ? SETUP_STEPS.every((id) => STEPS[id].isOn(status)) : false;
  return (
    <Page>
      <PageTop title={all ? "All set" : "Ready to go"} back="/settings" />
      <Section>
        <ul>
          {SETUP_STEPS.map((id) => {
            const on = status ? STEPS[id].isOn(status) : null;
            return (
              <li key={id} className="flex min-h-[56px] items-center justify-between gap-3 border-b-3 border-line">
                <span className="text-row">{STEPS[id].title}</span>
                {on !== null && <Pill kind={on ? "habit" : undefined}>{on ? "On" : "Off"}</Pill>}
              </li>
            );
          })}
        </ul>
        <p className="mt-4 text-body-md text-dim">You can change these any time in Settings, under This phone.</p>
        <ButtonLink href="/today" variant="main" className="mx-[3px] mt-6 w-[calc(100%-6px)]">
          Go to Today
        </ButtonLink>
      </Section>
    </Page>
  );
}

function List({ items }: { items: ReactNode[] }) {
  return (
    <ol className="space-y-2.5">
      {items.map((item, i) => (
        <li key={i} className="grid grid-cols-[22px_minmax(0,1fr)] text-body-md">
          <span className="font-pixel text-pixel leading-[1.1] text-task-ink">{i + 1}</span>
          <span>{item}</span>
        </li>
      ))}
    </ol>
  );
}

function BatteryHelp({ samsung }: { samsung: boolean }) {
  return (
    <>
      <List items={["Tap the button below, then Battery.", "Choose Unrestricted, then come back here."]} />
      {samsung && (
        <>
          <p className="mb-2.5 mt-5 text-row">Samsung has a second list</p>
          <List
            items={[
              "Open your phone's Settings, then Battery.",
              "Tap Background usage limits, then Never sleeping apps. On some phones it is called Never auto sleeping apps.",
              "Tap +, pick Second Brain, then tap Add.",
            ]}
          />
          <p className="mt-3 text-sub text-dim">We can&apos;t see that second list, so the label above only shows the first one.</p>
        </>
      )}
    </>
  );
}

function PauseHelp() {
  return (
    <>
      <List
        items={[
          "Tap the button below, then Installed apps. Some phones say Downloaded apps.",
          "Tap Second Brain scroll pause and switch it on.",
        ]}
      />
      <details className="mt-4">
        <summary className="flex min-h-[44px] cursor-pointer items-center text-row underline decoration-2 underline-offset-4">
          Is the switch grey, or does it say restricted?
        </summary>
        <p className="mb-3 mt-1 text-body-md text-dim">
          Android does that with apps that aren&apos;t from the Play Store. You can allow it once:
        </p>
        <List
          items={[
            "Tap the grey switch first. Android only offers the next step after that.",
            "Open app info here, and tap the three dots at the top right.",
            "Tap Allow restricted settings, then try the switch again.",
          ]}
        />
        <Button className="mx-[3px] mb-[3px] mt-4" onClick={() => void openAppInfo()}>
          Open app info
        </Button>
      </details>
    </>
  );
}
