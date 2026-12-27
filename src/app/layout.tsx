import type { Metadata, Viewport } from "next";
import { Anton, Jersey_20, Space_Grotesk } from "next/font/google";
import "./globals.css";
import { SwCleanup } from "@/components/shared/SwCleanup";
import { THEME_COLORS, themeScript } from "@/components/retro/theme";

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: THEME_COLORS.dark },
    { media: "(prefers-color-scheme: light)", color: THEME_COLORS.light },
  ],
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  // Keeps sheets and their buttons above the on-screen keyboard.
  interactiveWidget: "resizes-content",
};

const title = Anton({ weight: "400", subsets: ["latin"], variable: "--font-title", display: "swap" });

const pixel = Jersey_20({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-pixel",
  display: "swap",
  // Next has no size data for this font and would warn on every build.
  adjustFontFallback: false,
});

const body = Space_Grotesk({ subsets: ["latin"], variable: "--font-body", display: "swap" });

export const metadata: Metadata = {
  title: "Second Brain",
  description: "Your personal task manager and second brain",
  manifest: "/manifest.json",
  applicationName: "Second Brain",
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon.svg", type: "image/svg+xml" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
  other: { "mobile-web-app-capable": "yes" },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Second Brain",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    // The script below sets data-theme before React starts, so the attribute differs from the server's.
    <html lang="en" className={`${title.variable} ${pixel.variable} ${body.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-screen">
        {children}
        <SwCleanup />
      </body>
    </html>
  );
}
