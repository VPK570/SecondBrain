import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        // Obsidian Grove Palette
        background: "#131313",
        foreground: "#e4e2e1",
        surface: {
          DEFAULT: "#131313",
          dim: "#131313",
          bright: "#393939",
          "container-lowest": "#0e0e0e",
          "container-low": "#1b1c1c",
          container: "#1f2020",
          "container-high": "#2a2a2a",
          "container-highest": "#353535",
        },
        primary: {
          DEFAULT: "#bdce89",
          container: "#8a9a5b",
          foreground: "#283501",
          fixed: "#d9eaa3",
          "fixed-dim": "#bdce89",
        },
        secondary: {
          DEFAULT: "#c9c6c5",
          container: "#474646",
          foreground: "#313030",
        },
        outline: {
          DEFAULT: "#909284",
          variant: "#46483c",
        },
        destructive: {
          DEFAULT: "#ffb4ab",
          foreground: "#690005",
          container: "#93000a",
        },
        muted: {
          DEFAULT: "#1f2020",
          foreground: "#c6c8b8",
        },
        accent: {
          DEFAULT: "#474646",
          foreground: "#b7b4b4",
        },
      },
      borderRadius: {
        DEFAULT: "0.25rem",
        sm: "0.25rem",
        DEFAULT_: "0.5rem",
        lg: "0.5rem",
        xl: "0.75rem",
        "2xl": "1rem",
        "3xl": "1.5rem",
        full: "9999px",
      },
      spacing: {
        unit: "4px",
        xs: "4px",
        sm: "8px",
        md: "16px",
        lg: "24px",
        xl: "40px",
        gutter: "16px",
        "margin-mobile": "16px",
        "margin-desktop": "32px",
      },
      fontFamily: {
        sans: ["var(--font-geist)", "Geist", "system-ui", "sans-serif"],
        mono: ["var(--font-geist-mono)", "Geist Mono", "monospace"],
        display: ["var(--font-geist)", "Geist", "system-ui", "sans-serif"],
        body: ["var(--font-geist)", "Geist", "system-ui", "sans-serif"],
      },
      fontSize: {
        display: ["40px", { lineHeight: "48px", letterSpacing: "-0.02em", fontWeight: "600" }],
        "headline-lg": ["32px", { lineHeight: "40px", letterSpacing: "-0.02em", fontWeight: "600" }],
        "headline-md": ["20px", { lineHeight: "28px", letterSpacing: "-0.01em", fontWeight: "500" }],
        "body-lg": ["16px", { lineHeight: "26px", letterSpacing: "0em", fontWeight: "400" }],
        "body-md": ["14px", { lineHeight: "22px", letterSpacing: "0em", fontWeight: "400" }],
        "label-md": ["12px", { lineHeight: "16px", letterSpacing: "0.02em", fontWeight: "500" }],
        mono: ["13px", { lineHeight: "20px", letterSpacing: "0em", fontWeight: "400" }],
      },
      boxShadow: {
        cmdk: "0px 20px 40px rgba(0,0,0,0.6)",
        sheet: "-20px 0 40px rgba(0,0,0,0.6)",
      },
      animation: {
        "slide-in-right": "slide-in-right 0.3s ease-out",
        "slide-out-right": "slide-out-right 0.3s ease-in",
        "fade-in": "fade-in 0.2s ease-out",
        "fade-out": "fade-out 0.2s ease-in",
        "scale-in": "scale-in 0.2s ease-out",
      },
      keyframes: {
        "slide-in-right": {
          "0%": { transform: "translateX(100%)" },
          "100%": { transform: "translateX(0)" },
        },
        "slide-out-right": {
          "0%": { transform: "translateX(0)" },
          "100%": { transform: "translateX(100%)" },
        },
        "fade-in": {
          "0%": { opacity: "0" },
          "100%": { opacity: "1" },
        },
        "fade-out": {
          "0%": { opacity: "1" },
          "100%": { opacity: "0" },
        },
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
