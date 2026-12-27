import withPWAInit from "@ducanh2912/next-pwa";

// The functions in these rules are copied into sw.js as text, so they can't use
// anything from this file.

/** One saved copy per page, whatever comes after the "?". The pages are the same for every query. */
const byPath = async ({ request }) => {
  const url = new URL(request.url);
  return url.origin + url.pathname;
};

/** Never keep a redirect: /today leads to /login while nobody is signed in. */
const onlyRealPages = async ({ response }) => (response.status === 200 && !response.redirected ? response : null);

/** public/offline.html, which is saved when the service worker is installed. */
const offlinePage = async () =>
  (await caches.match("/offline.html", { ignoreSearch: true, ignoreVary: true })) ?? Response.error();

const withPWA = withPWAInit({
  dest: "public",
  register: true,
  // Pages are saved by src/worker instead, all of them at once.
  cacheStartUrl: false,
  dynamicStartUrl: false,
  // Coming back online must not reload the page while someone is typing.
  reloadOnOnline: false,
  // Saving pages, push and notification clicks (src/worker/index.ts).
  customWorkerSrc: "src/worker",
  disable: process.env.NODE_ENV === "development",
  // These two belong in workboxOptions. Next to it they are ignored without a
  // word, and default rules take over that keep answers of /api and Supabase.
  workboxOptions: {
    skipWaiting: true,
    // There is no rule for /api/* or Supabase on purpose: those answers belong
    // to one user and must never come from a cache.
    runtimeCaching: [
      // Pages: from the network, or the saved copy when that fails or takes too long.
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
          matchOptions: { ignoreVary: true },
          plugins: [{ cacheKeyWillBeUsed: byPath, cacheWillUpdate: onlyRealPages, handlerDidError: offlinePage }],
        },
      },
      // Signing in needs a connection. Say so instead of showing the browser's error.
      {
        urlPattern: ({ request, url }) =>
          request.mode === "navigate" && url.origin === self.location.origin && url.pathname === "/login",
        handler: "NetworkOnly",
        options: { plugins: [{ handlerDidError: offlinePage }] },
      },
      // What Next loads to move between pages without a reload. If it is missing
      // offline, Next opens the page itself, which is saved above.
      {
        urlPattern: ({ request, url }) =>
          request.headers.get("RSC") === "1" &&
          url.origin === self.location.origin &&
          !url.pathname.startsWith("/api/") &&
          url.pathname !== "/login",
        handler: "NetworkFirst",
        options: {
          cacheName: "pages-rsc",
          networkTimeoutSeconds: 4,
          matchOptions: { ignoreVary: true },
          plugins: [{ cacheKeyWillBeUsed: byPath, cacheWillUpdate: onlyRealPages }],
        },
      },
      // Their names change with their content, so a saved one is never old.
      {
        urlPattern: ({ url }) => url.origin === self.location.origin && url.pathname.startsWith("/_next/static/"),
        handler: "CacheFirst",
        options: {
          cacheName: "next-static",
          expiration: { maxEntries: 200, maxAgeSeconds: 60 * 24 * 60 * 60 },
        },
      },
    ],
  },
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
