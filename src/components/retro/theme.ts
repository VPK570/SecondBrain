// Dark, light, or whatever the device uses. This file has no React in it, so the
// root layout can put themeScript in the page. In components, use useTheme().

export type Theme = "dark" | "light" | "auto";

export const THEME_KEY = "sb-theme";
export const THEME_EVENT = "sb-theme";

/** The browser's own bars. These match --bg in globals.css. */
export const THEME_COLORS = { dark: "#121212", light: "#eef2dc" } as const;

/**
 * Runs in <head> before the first paint: sets data-theme on <html> and colours
 * the browser's bars. It runs again when the setting or the device changes.
 */
export const themeScript = `(function(){var d=document,r=d.documentElement,q=matchMedia("(prefers-color-scheme: light)"),m=d.createElement("meta");m.name="theme-color";d.head.prepend(m);function a(){var t;try{t=localStorage.getItem("${THEME_KEY}")}catch(e){}if(t!=="dark"&&t!=="light")t=q.matches?"light":"dark";r.setAttribute("data-theme",t);m.content=t==="light"?"${THEME_COLORS.light}":"${THEME_COLORS.dark}"}a();q.addEventListener("change",a);addEventListener("storage",a);addEventListener("${THEME_EVENT}",a)})()`;

/** What the user picked. "auto" follows the device. */
export function getTheme(): Theme {
  try {
    const saved = window.localStorage.getItem(THEME_KEY);
    return saved === "dark" || saved === "light" ? saved : "auto";
  } catch {
    return "auto";
  }
}

export function setTheme(theme: Theme) {
  try {
    if (theme === "auto") window.localStorage.removeItem(THEME_KEY);
    else window.localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Storage is blocked: the theme can't be kept, so stay on the device's.
  }
  window.dispatchEvent(new Event(THEME_EVENT));
}
