import { describe, expect, it } from "vitest";
import { activeTab } from "./navConfig";

describe("activeTab", () => {
  it.each([
    ["/", "/today"],
    ["/today", "/today"],
    ["/calendar", "/calendar"],
    ["/notes", "/notes"],
    ["/more", "/more"],
    ["/habits", "/more"],
    ["/projects", "/more"],
    ["/project", "/more"],
    ["/settings/calendar", "/more"],
    ["/todayish", null],
    ["/login", null],
  ])("%s lights up %s", (path, tab) => {
    expect(activeTab(path)).toBe(tab);
  });
});
