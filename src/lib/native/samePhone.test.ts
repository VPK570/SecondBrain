import { describe, expect, it } from "vitest";
import { maybeSamePhone } from "./samePhone";

const app =
  "Mozilla/5.0 (Linux; Android 16; SM-S921B Build/BP2A.250605.031; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/143.0.0.0 Mobile Safari/537.36";
const chrome =
  "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36";
const samsung = (model: string) =>
  `Mozilla/5.0 (Linux; Android 16; SAMSUNG ${model}) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/29.0 Chrome/136.0.0.0 Mobile Safari/537.36`;

describe("maybeSamePhone", () => {
  it("knows browsers on this phone", () => {
    expect(maybeSamePhone(chrome, app)).toBe(true);
    expect(maybeSamePhone(samsung("SM-S921B"), app)).toBe(true);
    expect(maybeSamePhone("Mozilla/5.0 (Android 16; Mobile; rv:146.0) Gecko/146.0 Firefox/146.0", app)).toBe(true);
  });

  it("leaves computers, tablets, iPhones and other phones alone", () => {
    [
      null,
      "",
      "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36",
      "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36",
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1",
      samsung("SM-G991B"),
    ].forEach((agent) => expect(maybeSamePhone(agent, app)).toBe(false));
  });
});
