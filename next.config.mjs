import withPWAInit from "@ducanh2912/next-pwa";

const withPWA = withPWAInit({
  dest: "public",
  register: true,
  skipWaiting: true,
  // Push + notificationclick handlers (src/worker/index.ts).
  customWorkerSrc: "src/worker",
  disable: process.env.NODE_ENV === "development",
  runtimeCaching: [
    {
      urlPattern: /^https:\/\/fonts\.(?:gstatic)\.com\/.*/i,
      handler: "CacheFirst",
      options: {
        cacheName: "google-fonts-webfonts",
        expiration: { maxEntries: 4, maxAgeSeconds: 365 * 24 * 60 * 60 },
      },
    },
    // No runtime caching for /api/*: responses are per-user and must never
    // be served stale or across sign-ins.
    // Pages: network first, cached copy only when offline, so the app still
    // opens without a connection. Cleared on sign-out (see clearUserCaches).
    {
      urlPattern: ({ request, url }) =>
        request.mode === "navigate" &&
        url.origin === self.location.origin &&
        !url.pathname.startsWith("/api/") &&
        !url.pathname.startsWith("/auth") &&
        url.pathname !== "/login",
      handler: "NetworkFirst",
      options: {
        cacheName: "pages",
        networkTimeoutSeconds: 4,
        expiration: { maxEntries: 24, maxAgeSeconds: 7 * 24 * 60 * 60 },
      },
    },
    {
      urlPattern: /\/_next\/static\/.*/i,
      handler: "CacheFirst",
      options: {
        cacheName: "next-static",
        expiration: { maxEntries: 64, maxAgeSeconds: 30 * 24 * 60 * 60 },
      },
    },
  ],
});

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // No page uses next/image, so the server that resizes pictures stays off.
  images: { unoptimized: true },
  // In development its badge covers the Today tab.
  devIndicators: false,
};

/**
 * The screens as plain files, for the Android app. Set by mobile/build-web.mjs,
 * which also leaves out the server parts.
 *
 * trailingSlash stays false. The page /tasks becomes tasks.html, and the data
 * Next loads when you move between pages becomes tasks.txt. With true they would
 * be tasks/index.html and tasks/index.txt, and usePathname() would answer
 * "/tasks/" in the app but "/tasks" on the website, so menus could not tell which
 * page is open. Capacitor's own server can't find a page from an address in
 * either case: MainActivity.java adds the ".html".
 *
 * @type {import('next').NextConfig}
 */
const phoneConfig = {
  ...nextConfig,
  output: "export",
  trailingSlash: false,
  // CI checks these on the whole project. The phone build is only a part of it.
  eslint: { ignoreDuringBuilds: true },
  typescript: { ignoreBuildErrors: true },
};

// The app's files are already on the phone, so it needs no service worker.
export default process.env.BUILD_FOR_PHONE === "1" ? phoneConfig : withPWA(nextConfig);
