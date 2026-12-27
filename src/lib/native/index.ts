// What the web screens can ask of the phone. On the website every function here
// is a harmless no-op, and a missing phone feature never throws. The other half
// is Java, in mobile/android/app/src/main/java/app/secondbrain/mobile/.

import { followSignInLinks } from "./auth";
import { ask, follow, followTheme, insist } from "./bridge";
import { planHabits, planLine, planReminders, type PlanInput } from "./plan";
import { isNative } from "./platform";
import type {
  AppRef,
  AppUsage,
  HabitsInfo,
  LaunchIntent,
  NowInfo,
  PauseConfig,
  PhoneAction,
  PhoneStatus,
  Reminder,
  WidgetKind,
} from "./types";

export { nativeRedirectUrl, signInWithGoogleNative } from "./auth";
export { isNative } from "./platform";
export * from "./types";

/**
 * Replaces all reminders on the phone. Keep an unfinished item in the list
 * after its time has passed: that is how the phone knows that its notification,
 * its repeats and its snooze are still wanted. planReminders() does this.
 */
export async function syncReminders(list: Reminder[]): Promise<void> {
  await ask(undefined, (phone) => phone.syncReminders({ list }));
}

/**
 * The "Now / Next" line in the notifications and on the widget. With `later`,
 * the line moves on to those by itself while the app is closed.
 */
export async function setNow(now: NowInfo | null, later: NowInfo[] = []): Promise<void> {
  await ask(undefined, (phone) => phone.setNow({ blocks: now ? [now].concat(later) : later }));
}

/** Today's habits, for the widget. */
export async function setHabits(habits: HabitsInfo): Promise<void> {
  await ask(undefined, (phone) => phone.setHabits(habits));
}

/** Set when signing out, so a change on its way to the phone can't bring the reminders back. */
let cleared = false;

/**
 * Works out the reminders, the Now line and the habits, and sends all three to
 * the phone. Only call it with lists that have loaded: with an empty list the
 * phone forgets every reminder.
 */
export async function syncPhone(input: PlanInput): Promise<void> {
  if (!isNative() || cleared) return;
  const [now = null, ...later] = planLine(input);
  await Promise.all([syncReminders(planReminders(input)), setNow(now, later), setHabits(planHabits(input))]);
}

/**
 * Forgets the reminders, the Now line, the habits and unread button presses.
 * Call it when signing out: syncPhone() then does nothing until the next page load.
 */
export async function clearPhone(): Promise<void> {
  cleared = true;
  await ask(undefined, (phone) => phone.clear());
}

/** Buttons pressed in notifications since the last call. Each one is handed over once. */
export async function takeActions(): Promise<PhoneAction[]> {
  return ask([], async (phone) => (await phone.takeActions()).actions);
}

/** Calls `onPress` for the presses that are waiting and for every new one. Returns the "off" switch. */
export function onAction(onPress: (action: PhoneAction) => void): () => void {
  return follow("actions", async () => (await takeActions()).forEach(onPress));
}

/** What the app was opened for: a widget, a notification, or text shared from another app. Handed over once. */
export async function takeLaunchIntent(): Promise<LaunchIntent | null> {
  const launch = await ask<LaunchIntent | undefined>(undefined, async (phone) => (await phone.takeLaunch()).launch);
  if (!launch) return null;
  // The share page reads the text from its address, on the website too.
  if (launch.text) return { ...launch, path: `${launch.path}?text=${encodeURIComponent(launch.text)}` };
  return launch;
}

/** Calls `open` for what the app was opened with, and again when that happens while it is running. */
export function onLaunchIntent(open: (launch: LaunchIntent) => void): () => void {
  return follow("launch", async () => {
    const launch = await takeLaunchIntent();
    if (launch) open(launch);
  });
}

export async function getPhoneStatus(): Promise<PhoneStatus | null> {
  return ask<PhoneStatus | null>(null, (phone) => phone.status());
}

/** Shows Android's question, or opens the setting if Android won't ask any more. True if they are on now. */
export async function askNotifications(): Promise<boolean> {
  return ask(false, async (phone) => (await phone.askNotifications()).granted);
}

export async function openAccessibility(): Promise<void> {
  await ask(undefined, (phone) => phone.openAccessibility());
}

export async function openAppInfo(): Promise<void> {
  await ask(undefined, (phone) => phone.openAppInfo());
}

export async function openUsageAccess(): Promise<void> {
  await ask(undefined, (phone) => phone.openUsageAccess());
}

/** Asks Android to put a widget on the home screen. False if this home screen can't do that. */
export async function addWidget(kind: WidgetKind): Promise<boolean> {
  return ask(false, async (phone) => (await phone.addWidget({ kind })).asked);
}

/** Every app with an icon, by name. */
export async function listApps(): Promise<AppRef[]> {
  return ask([], async (phone) => (await phone.listApps()).apps);
}

export const DEFAULT_PAUSE: PauseConfig = {
  apps: [
    { pkg: "com.instagram.android", label: "Instagram" },
    { pkg: "com.google.android.youtube", label: "YouTube" },
  ],
  seconds: 5,
  allowMinutes: 5,
  nudgeMinutes: 15,
};

export async function getPauseConfig(): Promise<PauseConfig> {
  return ask(DEFAULT_PAUSE, (phone) => phone.getPauseConfig());
}

export async function setPauseConfig(config: PauseConfig): Promise<void> {
  await ask(undefined, (phone) => phone.setPauseConfig(config));
}

/** Screen time per app between two moments, most used first. Empty without usage access. */
export async function getUsage(fromMs: number, toMs: number): Promise<AppUsage[]> {
  return ask([], async (phone) => (await phone.getUsage({ from: fromMs, to: toMs })).apps);
}

/**
 * Asks where to save a text file, and saves it. False if the user changed their
 * mind. In the app it throws an Error whose message can be shown to the user.
 */
export async function saveFile(name: string, type: string, text: string): Promise<boolean> {
  if (!isNative()) return false;
  return (await insist((phone) => phone.saveFile({ name, type, text }))).saved;
}

/**
 * Speech to text. Resolves with what was said, or "" if it was stopped. In the
 * app it throws an Error whose message can be shown to the user, for example
 * when the microphone was refused. PhoneStatus.speech says if the phone has it.
 */
export async function listen(): Promise<string> {
  if (!isNative()) return "";
  return (await insist((phone) => phone.listen())).text;
}

/** Ends listen() early, with what was said so far. */
export async function stopListening(): Promise<void> {
  await ask(undefined, (phone) => phone.stopListening());
}

/** Reads the text aloud and resolves when it is finished. An empty text stops it. */
export async function speak(text: string): Promise<void> {
  await ask(undefined, (phone) => phone.speak({ text }));
}

/** A short tick you can feel. */
export function buzz(): void {
  void ask(undefined, (phone) => phone.buzz());
}

if (isNative()) {
  followSignInLinks();
  followTheme();
}
