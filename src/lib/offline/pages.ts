// The pages the website keeps on the device, so each of them opens without a
// connection. They are empty shells without anyone's data. The service worker
// (src/worker) and the app both use this file, so it must not import anything.

/** Every page behind the sign-in. pages.test.ts compares this with the folders in src/app. */
export const PAGES = [
  "/",
  "/today",
  "/calendar",
  "/done",
  "/habits",
  "/inbox",
  "/more",
  "/notes",
  "/project",
  "/projects",
  "/review",
  "/settings",
  "/settings/phone",
  "/share",
  "/study",
  "/tasks",
  "/week",
];

/** The name is also in next.config.mjs, which answers from it, and in clearUserCaches(). */
export const PAGE_CACHE = "pages";

/** Fetches pages into a cache. Skips those that fail, and those that lead to /login because nobody is signed in. */
export async function savePages(cacheName: string, paths: string[] = PAGES): Promise<void> {
  const cache = await caches.open(cacheName);
  await Promise.all(
    paths.map(async (path) => {
      try {
        const response = await fetch(path, { credentials: "same-origin", cache: "no-cache" });
        if (response.ok && !response.redirected) await cache.put(path, response);
      } catch {
        // No connection right now. The next start of the app tries again.
      }
    })
  );
}

/** Saves the pages that aren't there yet, such as all of them after signing in. */
export async function saveMissingPages(): Promise<void> {
  const cache = await caches.open(PAGE_CACHE);
  const isSaved = await Promise.all(PAGES.map((path) => cache.match(path, { ignoreVary: true })));
  const missing = PAGES.filter((_, i) => !isSaved[i]);
  if (missing.length) await savePages(PAGE_CACHE, missing);
}
