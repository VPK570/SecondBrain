// Talks to mobile/android/…/PhoneToolsPlugin.java. Only loaded inside the Android app.
import { registerPlugin, SystemBars, SystemBarsStyle, type PluginListenerHandle } from "@capacitor/core";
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

/** These say "there is something to fetch". The take… methods hand it over, once. */
export type PhoneEvent = "actions" | "launch" | "signIn";

export interface PhoneToolsPlugin {
  syncReminders(o: { list: Reminder[] }): Promise<void>;
  takeActions(): Promise<{ actions: PhoneAction[] }>;
  setNow(o: { blocks: NowInfo[] }): Promise<void>;
  setHabits(o: HabitsInfo): Promise<void>;
  clear(): Promise<void>;
  addWidget(o: { kind: WidgetKind }): Promise<{ asked: boolean }>;
  takeLaunch(): Promise<{ launch?: LaunchIntent }>;
  status(): Promise<PhoneStatus>;
  askNotifications(): Promise<{ granted: boolean }>;
  openAccessibility(): Promise<void>;
  openAppInfo(): Promise<void>;
  openUsageAccess(): Promise<void>;
  listApps(): Promise<{ apps: AppRef[] }>;
  getPauseConfig(): Promise<PauseConfig>;
  setPauseConfig(o: PauseConfig): Promise<void>;
  getUsage(o: { from: number; to: number }): Promise<{ apps: AppUsage[] }>;
  saveFile(o: { name: string; type: string; text: string }): Promise<{ saved: boolean }>;
  listen(): Promise<{ text: string }>;
  stopListening(): Promise<void>;
  speak(o: { text: string }): Promise<void>;
  buzz(): Promise<void>;
  signIn(o: { url: string }): Promise<{ url?: string }>;
  takeSignIn(): Promise<{ url?: string }>;
  addListener(event: PhoneEvent, run: () => void): Promise<PluginListenerHandle>;
}

// Never return this from an async function: it answers to any name, so a promise would call its "then".
export const PhoneTools = registerPlugin<PhoneToolsPlugin>("PhoneTools");

/** Dark or light icons in Android's own bars, to suit the page behind them. */
export function setBarsFor(theme: "dark" | "light") {
  return SystemBars.setStyle({ style: theme === "light" ? SystemBarsStyle.Light : SystemBarsStyle.Dark });
}
