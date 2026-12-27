import { describe, expect, it } from "vitest";
import { launchMove } from "./launch";

describe("launchMove", () => {
  it("opens capture over any page", () => {
    expect(launchMove("/?capture=1", "/habits")).toEqual({ do: "capture" });
    expect(launchMove("/?capture=1", "/")).toEqual({ do: "capture" });
  });

  it("goes to another page", () => {
    expect(launchMove("/habits", "/")).toEqual({ do: "push", path: "/habits" });
    expect(launchMove("/?task=t1", "/notes")).toEqual({ do: "push", path: "/?task=t1" });
    expect(launchMove("/", "/more")).toEqual({ do: "push", path: "/" });
  });

  it("gives the open page something new to read", () => {
    expect(launchMove("/?task=t1", "/today")).toEqual({ do: "push", path: "/?task=t1" });
    expect(launchMove("/share?text=second", "/share")).toEqual({ do: "push", path: "/share?text=second" });
  });

  it("stays when the page is already open", () => {
    expect(launchMove("/", "/today")).toEqual({ do: "nothing" });
    expect(launchMove("/habits", "/habits")).toEqual({ do: "nothing" });
  });

  it("ignores anything that isn't one of our pages", () => {
    [undefined, "", "habits", "//evil.example", "/\\evil.example", "https://evil.example"].forEach((path) =>
      expect(launchMove(path, "/")).toEqual({ do: "nothing" })
    );
  });
});
