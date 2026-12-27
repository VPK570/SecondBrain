import { expect, test as base, type Page } from "@playwright/test";
import { FakeServer } from "./fake/server";
import { NOW } from "./fake/sample";

interface Options {
  /** Keeps the service worker. It only exists in the finished build. */
  withWorker: boolean;
}

interface Fixtures {
  server: FakeServer;
  /** Errors the page threw or wrote to the console. A test fails if there are any. */
  problems: string[];
}

/** A signed-in browser on a pretend server, with the clock standing still. */
export const test = base.extend<Fixtures & Options>({
  withWorker: [false, { option: true }],
  problems: async ({}, provide) => {
    await provide([]);
  },
  server: [
    async ({ context, page, baseURL, problems, withWorker }, provide) => {
      const server = new FakeServer();
      await server.attach(context, baseURL!);
      await server.signIn(context, baseURL!);
      // Requests of a service worker would get around the pretend server. Playwright only
      // blocks half of it, which breaks the script that starts it, so act like a browser without.
      if (!withWorker) {
        await context.addInitScript(() => {
          delete (Navigator.prototype as { serviceWorker?: unknown }).serviceWorker;
        });
      }
      await page.clock.setFixedTime(new Date(NOW));
      page.on("pageerror", (error) => problems.push(`${error.name}: ${error.message}`));
      page.on("console", (message) => {
        if (message.type() === "error") problems.push(message.text());
      });
      await provide(server);
      expect(server.unknown, "requests to something that isn't there").toEqual([]);
      expect(problems, "errors in the browser").toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

/** Opens a page and waits until its lists are there. */
export async function open(page: Page, path: string) {
  await page.goto(path);
  await expect(page.locator("main")).toBeVisible();
  await expect(page.getByText("Loading", { exact: true })).toHaveCount(0);
}

export async function goOffline(page: Page, server: FakeServer) {
  server.isOffline = true;
  await page.context().setOffline(true);
}

export async function goOnline(page: Page, server: FakeServer) {
  server.isOffline = false;
  await page.context().setOffline(false);
}

/** The browser reports every request that fails. That is expected offline, other errors are not. Empties the list. */
export const otherProblems = (problems: string[]) =>
  problems.splice(0).filter((text) => !/ERR_INTERNET_DISCONNECTED|ERR_FAILED|Failed to fetch|WebSocket/i.test(text));
