import type { Config } from "tailwindcss";

/** A theme colour from globals.css. Works with opacity: `bg-task/20`. */
const c = (name: string) => `rgb(var(--${name}) / <alpha-value>)`;

/**
 * Text that is already dim. It ignores opacity (`text-muted-foreground/50`),
 * because fading it further would make it too faint to read.
 */
const solid = (name: string) => (() => `rgb(var(--${name}))`) as unknown as string;

// Names with a digit need their own quotes, or the whole rule is dropped.
const title = ["var(--font-title)", "Anton", "Impact", "sans-serif"];
const pixel = ["var(--font-pixel)", '"Jersey 20"', "ui-monospace", "monospace"];
const body = ["var(--font-body)", "Space Grotesk", "system-ui", "sans-serif"];

/** Coloured text and lines. On the light theme these are darker than the fills. */
const inks = {
  primary: { DEFAULT: c("task-ink"), container: c("task-ink") },
  secondary: { DEFAULT: c("habit-ink"), container: c("habit-ink") },
  tertiary: { DEFAULT: c("event-ink"), container: c("event-ink") },
};

const config: Config = {
  darkMode: ["selector", '[data-theme="dark"]'],
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        // ── Use these in new code ──────────────────────────────────────────
        bg: c("bg"),
        panel: { DEFAULT: c("panel"), low: c("panel-low"), high: c("panel-high") },
        ink: c("ink"),
        dim: c("dim"),
        line: c("line"),
        rule: c("rule"),
        edge: c("edge"),
        task: { DEFAULT: c("task"), ink: c("task-ink") },
        event: { DEFAULT: c("event"), ink: c("event-ink") },
        habit: { DEFAULT: c("habit"), ink: c("habit-ink") },
        note: { DEFAULT: c("note"), ink: c("note-ink") },
        // The colour of whichever k-task / k-event / k-habit / k-note class is around it.
        kind: { DEFAULT: c("c"), ink: c("ct") },
        late: { DEFAULT: c("late"), fg: c("on-late") },
        coral: c("coral"),
        "on-fill": c("on-fill"),

        // ── Older names, still used by screens that were not restyled ──────
        background: c("bg"),
        foreground: c("ink"),
        "on-background": c("ink"),
        surface: {
          DEFAULT: c("bg"),
          dim: c("bg"),
          bright: c("panel-top"),
          variant: c("panel-high"),
          tint: c("task"),
          "container-lowest": c("panel-lowest"),
          "container-low": c("panel-low"),
          container: c("panel"),
          "container-high": c("panel-high"),
          "container-highest": c("panel-top"),
        },
        "on-surface": c("ink"),
        "on-surface-variant": c("dim"),
        "inverse-surface": c("ink"),
        "inverse-on-surface": c("bg"),
        "inverse-primary": c("bg"),
        primary: {
          DEFAULT: c("task"),
          container: c("task"),
          foreground: c("on-fill"),
          fixed: c("task"),
          "fixed-dim": c("task"),
        },
        "on-primary": c("on-fill"),
        "on-primary-container": c("on-fill"),
        "on-primary-fixed": c("on-fill"),
        "on-primary-fixed-variant": c("on-fill"),
        secondary: {
          DEFAULT: c("habit"),
          container: c("habit"),
          foreground: c("on-fill"),
          fixed: c("habit"),
          "fixed-dim": c("habit"),
        },
        "on-secondary": c("on-fill"),
        "on-secondary-container": c("on-fill"),
        "on-secondary-fixed": c("on-fill"),
        "on-secondary-fixed-variant": c("on-fill"),
        tertiary: {
          DEFAULT: c("event"),
          container: c("event"),
          foreground: c("on-fill"),
          fixed: c("event"),
          "fixed-dim": c("event"),
        },
        "on-tertiary": c("on-fill"),
        "on-tertiary-container": c("on-fill"),
        "on-tertiary-fixed": c("on-fill"),
        "on-tertiary-fixed-variant": c("on-fill"),
        outline: { DEFAULT: c("outline"), variant: c("line") },
        error: { DEFAULT: c("late"), container: c("late-panel") },
        "on-error": c("on-late"),
        "on-error-container": c("on-late-panel"),
        destructive: { DEFAULT: c("late"), foreground: c("on-late"), container: c("late-panel") },
        "on-destructive": c("on-late"),
        muted: { DEFAULT: c("panel"), foreground: c("dim") },
        accent: { DEFAULT: c("panel-high"), foreground: c("ink") },
      },
      textColor: {
        ...inks,
        dim: solid("dim"),
        muted: { foreground: solid("dim") },
        "on-surface-variant": solid("dim"),
        outline: { DEFAULT: solid("outline"), variant: solid("outline") },
        // Stock Tailwind colours used by older screens, too pale on the light theme.
        yellow: { 500: c("task-ink") },
        orange: { 400: c("late") },
        red: { 400: c("late") },
        blue: { 400: c("event-ink") },
        purple: { 400: c("note-ink") },
      },
      borderColor: inks,
      ringColor: inks,
      borderWidth: { DEFAULT: "2px", 3: "3px" },
      // Everything has square corners. rounded-circle is for the rare real circle.
      borderRadius: {
        DEFAULT: "0",
        sm: "0",
        md: "0",
        lg: "0",
        xl: "0",
        "2xl": "0",
        "3xl": "0",
        full: "0",
        circle: "9999px",
      },
      spacing: {
        unit: "4px",
        xs: "4px",
        sm: "8px",
        md: "16px",
        lg: "24px",
        xl: "40px",
        gutter: "16px",
        "gutter-md": "24px",
        "margin-mobile": "16px",
        "margin-desktop": "32px",
        "space-xs": "4px",
        "space-sm": "8px",
        "space-md": "16px",
        "space-lg": "24px",
        "space-xl": "36px",
      },
      fontFamily: {
        // New code: font-title (Anton, capitals), font-pixel (Jersey 20), font-body (Space Grotesk).
        title,
        pixel,
        body,
        sans: body,
        display: title,
        headline: title,
        mono: pixel,
        label: pixel,
        "body-lg": body,
        "body-md": body,
        "body-sm": body,
        "display-mobile": title,
        "headline-lg": title,
        "headline-lg-mobile": title,
        "headline-md": title,
        "headline-sm": body,
        "label-lg": pixel,
        "label-md": pixel,
        "label-sm": pixel,
      },
      fontSize: {
        // New code.
        page: ["38px", { lineHeight: "1.05", letterSpacing: "0.01em", fontWeight: "400" }],
        sheet: ["26px", { lineHeight: "1.1", fontWeight: "400" }],
        section: ["23px", { lineHeight: "1.15", letterSpacing: "0.015em", fontWeight: "400" }],
        card: ["21px", { lineHeight: "1.12", fontWeight: "400" }],
        row: ["17px", { lineHeight: "1.22", fontWeight: "600" }],
        sub: ["14px", { lineHeight: "1.4", fontWeight: "500" }],
        "pixel-lg": ["22px", { lineHeight: "1.2" }],
        pixel: ["20px", { lineHeight: "1.2" }],
        "pixel-sm": ["17px", { lineHeight: "1.2" }],
        // Older names.
        display: ["38px", { lineHeight: "1.05", letterSpacing: "0.01em", fontWeight: "400" }],
        "display-mobile": ["34px", { lineHeight: "1.06", letterSpacing: "0.01em", fontWeight: "400" }],
        "headline-lg": ["34px", { lineHeight: "1.08", letterSpacing: "0.01em", fontWeight: "400" }],
        "headline-lg-mobile": ["30px", { lineHeight: "1.08", letterSpacing: "0.01em", fontWeight: "400" }],
        "headline-md": ["23px", { lineHeight: "1.15", letterSpacing: "0.015em", fontWeight: "400" }],
        "headline-sm": ["17px", { lineHeight: "1.3", fontWeight: "600" }],
        "title-lg": ["21px", { lineHeight: "1.2", fontWeight: "600" }],
        "body-lg": ["17px", { lineHeight: "1.45", fontWeight: "500" }],
        "body-md": ["15px", { lineHeight: "1.45", fontWeight: "500" }],
        "body-sm": ["14px", { lineHeight: "1.4", fontWeight: "500" }],
        "label-lg": ["19px", { lineHeight: "1.2", fontWeight: "400" }],
        "label-md": ["17px", { lineHeight: "1.2", fontWeight: "400" }],
        "label-sm": ["16px", { lineHeight: "1.15", fontWeight: "400" }],
        mono: ["17px", { lineHeight: "1.2", fontWeight: "400" }],
      },
      boxShadow: {
        sm: "none",
        DEFAULT: "none",
        md: "none",
        lg: "6px 6px 0 rgb(0 0 0 / 0.4)",
        "2xl": "6px 6px 0 rgb(0 0 0 / 0.4)",
        inner: "none",
        cmdk: "6px 6px 0 rgb(0 0 0 / 0.4)",
        sheet: "6px 6px 0 rgb(0 0 0 / 0.4)",
        nav: "none",
        fab: "none",
      },
      animation: {
        // Creatures bob in two steps, and hop once when something good happens.
        bob: "bob 1.1s steps(2) infinite",
        hop: "hop 0.6s ease-out, bob 1.1s steps(2) 0.6s infinite",
        "hop-once": "hop 0.6s ease-out",
        "mic-pulse": "mic-pulse 0.8s steps(2) infinite",
        "pixel-in": "pixel-in 0.2s steps(4)",
        "slide-in-right": "slide-in-right 0.3s ease-out",
        "slide-out-right": "slide-out-right 0.3s ease-in",
        "fade-in": "fade-in 0.2s ease-out",
        "fade-out": "fade-out 0.2s ease-in",
        "scale-in": "scale-in 0.2s ease-out",
      },
      keyframes: {
        bob: { "50%": { transform: "translateY(-4px)" } },
        hop: {
          "0%, 100%": { transform: "none" },
          "30%": { transform: "translateY(-22px) scale(1.06, 0.96)" },
          "55%": { transform: "none" },
          "75%": { transform: "translateY(-9px)" },
        },
        "mic-pulse": { "50%": { transform: "scale(0.88)" } },
        "pixel-in": { from: { opacity: "0.2", transform: "translateY(12px)" } },
        "sheet-up": { from: { transform: "translateY(105%)" } },
        "slide-in-right": {
          "0%": { transform: "translateX(100%)" },
          "100%": { transform: "translateX(0)" },
        },
        "slide-out-right": {
          "0%": { transform: "translateX(0)" },
          "100%": { transform: "translateX(100%)" },
        },
        "fade-in": { "0%": { opacity: "0" }, "100%": { opacity: "1" } },
        "fade-out": { "0%": { opacity: "1" }, "100%": { opacity: "0" } },
        "scale-in": {
          "0%": { transform: "scale(0.95)", opacity: "0" },
          "100%": { transform: "scale(1)", opacity: "1" },
        },
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
};

export default config;
