import { readdirSync, readFileSync } from "fs";
import path from "path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PAGE_CACHE, PAGES, saveMissingPages, savePages } from "./pages";

const root = path.resolve(__dirname, "../../..");

/** The addresses of all page.tsx files behind the sign-in. */
function pagesIn(folder: string, address = ""): string[] {
  return readdirSync(folder, { withFileTypes: true }).reduce<string[]>((found, entry) => {
    if (entry.isDirectory()) return found.concat(pagesIn(path.join(folder, entry.name), `${address}/${entry.name}`));
    return entry.name === "page.tsx" ? found.concat(address || "/") : found;
  }, []);
}

let saved: Record<string, Map<string, Response>>;
const fetchPage = vi.fn();

beforeEach(() => {
  saved = {};
  const openCache = async (name: string) => {
    const cache = (saved[name] ??= new Map());
    return {
      match: async (key: string) => cache.get(key),
      put: async (key: string, response: Response) => void cache.set(key, response),
    };
  };
  vi.stubGlobal("caches", { open: openCache });
  vi.stubGlobal("fetch", fetchPage);
  fetchPage.mockReset().mockImplementation(async () => new Response("page"));
});

describe("pages kept for offline", () => {
  it("are all the pages there are", () => {
    expect(PAGES.slice().sort()).toEqual(pagesIn(path.join(root, "src/app/(dashboard)")).sort());
  });

  it("are in the cache that sw.js answers from", () => {
    expect(readFileSync(path.join(root, "next.config.mjs"), "utf8")).toContain(`cacheName: "${PAGE_CACHE}"`);
  });

  it("leave out failures and pages that lead to /login", async () => {
    const redirected = new Response("sign in");
    Object.defineProperty(redirected, "redirected", { value: true });
    fetchPage.mockImplementation(async (page: string) => {
      if (page === "/today") return redirected;
      if (page === "/notes") throw new TypeError("Failed to fetch");
      return new Response("page", { status: page === "/tasks" ? 500 : 200 });
    });
    await savePages("test", ["/today", "/notes", "/tasks", "/habits"]);
    expect(Array.from(saved.test.keys())).toEqual(["/habits"]);
  });

  it("are only fetched when they are missing", async () => {
    await savePages(PAGE_CACHE, PAGES.slice(2));
    fetchPage.mockClear();
    await saveMissingPages();
    expect(fetchPage.mock.calls.map(([page]) => page)).toEqual(PAGES.slice(0, 2));
    fetchPage.mockClear();
    await saveMissingPages();
    expect(fetchPage).not.toHaveBeenCalled();
  });
});
