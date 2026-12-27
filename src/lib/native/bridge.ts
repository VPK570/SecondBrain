import { isNative } from "./platform";
import type { PhoneEvent, PhoneToolsPlugin } from "./plugin";

/** Loaded once and only when it is needed, so the website never downloads it. */
let plugin: Promise<typeof import("./plugin")> | undefined;
const load = () => (plugin ??= import("./plugin"));

/** Asks the phone for something. On the website, or if it can't be done, the answer is `fallback`. */
export async function ask<T>(fallback: T, call: (phone: PhoneToolsPlugin) => Promise<T>): Promise<T> {
  if (!isNative()) return fallback;
  try {
    return await call((await load()).PhoneTools);
  } catch (error) {
    console.warn("Phone feature failed:", error);
    return fallback;
  }
}

/** Like ask(), but errors reach the caller. Only for the Android app. */
export async function insist<T>(call: (phone: PhoneToolsPlugin) => Promise<T>): Promise<T> {
  return call((await load()).PhoneTools);
}

/** Runs `fetchAll` now, and again whenever the phone says there is something new. Returns the "off" switch. */
export function follow(event: PhoneEvent, fetchAll: () => void): () => void {
  if (!isNative()) return () => {};
  let off = false;
  let remove = () => {};
  load()
    .then(({ PhoneTools }) => PhoneTools.addListener(event, () => !off && fetchAll()))
    .then((handle) => {
      remove = () => void handle.remove();
      if (off) remove();
      else fetchAll();
    })
    .catch((error) => console.warn("Phone events failed:", error));
  return () => {
    off = true;
    remove();
  };
}

/** Keeps Android's status and navigation bars readable when the theme changes. */
export function followTheme() {
  const root = document.documentElement;
  const apply = () => {
    load()
      .then(({ setBarsFor }) => setBarsFor(root.getAttribute("data-theme") === "light" ? "light" : "dark"))
      .catch(() => {});
  };
  apply();
  new MutationObserver(apply).observe(root, { attributes: true, attributeFilter: ["data-theme"] });
}
