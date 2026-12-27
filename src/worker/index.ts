// Custom service-worker code. next-pwa bundles this into public/worker-*.js and
// imports it from the generated sw.js (production builds only).
//
// Typed loosely on purpose: the app's tsconfig uses the DOM lib, and mixing in
// the "webworker" lib would conflict with it.

import { PAGE_CACHE, savePages } from "../lib/offline/pages";

interface PushData {
  title?: string;
  body?: string;
  url?: string;
  tag?: string;
}

interface SwEvent {
  waitUntil(p: Promise<unknown>): void;
}
interface SwPushEvent extends SwEvent {
  data: { json(): unknown; text(): string } | null;
}
interface SwNotificationClickEvent extends SwEvent {
  notification: { close(): void; data?: { url?: string } };
}
interface SwClient {
  url: string;
  focus(): Promise<unknown>;
  navigate?(url: string): Promise<unknown>;
}
interface SwScope {
  location: Location;
  registration: { showNotification(title: string, options: Record<string, unknown>): Promise<void> };
  clients: {
    matchAll(o: { type: string; includeUncontrolled: boolean }): Promise<SwClient[]>;
    openWindow(url: string): Promise<unknown>;
  };
  addEventListener(type: "install" | "activate", fn: (e: SwEvent) => void): void;
  addEventListener(type: "push", fn: (e: SwPushEvent) => void): void;
  addEventListener(type: "notificationclick", fn: (e: SwNotificationClickEvent) => void): void;
}

const sw = self as unknown as SwScope;

/*
 * Every update of the site has new script files, and activating it removes the
 * old ones. A page saved before the update would then open without its scripts,
 * so the pages are saved again with each update and swapped at the same moment.
 */
const NEXT_PAGES = "pages-next";

async function swapPages() {
  await caches.delete(PAGE_CACHE);
  await caches.delete("pages-rsc");
  const [from, to] = await Promise.all([caches.open(NEXT_PAGES), caches.open(PAGE_CACHE)]);
  const saved = await from.keys();
  await Promise.all(
    saved.map(async (request) => {
      const response = await from.match(request, { ignoreVary: true });
      if (response) await to.put(request, response);
    })
  );
  await caches.delete(NEXT_PAGES);
}

sw.addEventListener("install", (event) => event.waitUntil(savePages(NEXT_PAGES).catch(() => undefined)));
sw.addEventListener("activate", (event) => event.waitUntil(swapPages().catch(() => undefined)));

function readPayload(event: SwPushEvent): PushData {
  if (!event.data) return {};
  try {
    return event.data.json() as PushData;
  } catch {
    return { body: event.data.text() };
  }
}

sw.addEventListener("push", (event) => {
  const data = readPayload(event);
  event.waitUntil(
    sw.registration.showNotification(data.title || "Second Brain", {
      body: data.body || "",
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      tag: data.tag,
      renotify: Boolean(data.tag),
      data: { url: data.url || "/today" },
    })
  );
});

sw.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || "/today", sw.location.origin).href;
  event.waitUntil(
    sw.clients.matchAll({ type: "window", includeUncontrolled: true }).then(async (clients) => {
      const open = clients.find((c) => new URL(c.url).origin === sw.location.origin);
      if (open) {
        await open.focus();
        if (open.navigate) await open.navigate(target);
        return;
      }
      await sw.clients.openWindow(target);
    })
  );
});
