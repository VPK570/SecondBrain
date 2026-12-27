import { describe, expect, it } from "vitest";
import { callbackProblem, exchangeProblem, OFFLINE, problemText, sendProblem } from "./problems";

describe("callbackProblem", () => {
  const read = (query: string) => callbackProblem(new URLSearchParams(query));
  it("tells an expired link from someone who changed their mind", () => {
    expect(read("error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired")).toBe("link_expired");
    expect(read("error=access_denied")).toBe("cancelled");
    expect(read("error=server_error")).toBe("auth_failed");
    expect(read("")).toBe("auth_failed");
  });
});

describe("problemText", () => {
  it("never shows a text from the address", () => {
    const usual = problemText("auth_failed");
    ["Call this number", "constructor", ""].forEach((code) => expect(problemText(code)).toBe(usual));
    expect(problemText("link_expired")).not.toBe(usual);
  });
});

describe("the other problems", () => {
  it("knows a link opened in another browser", () => {
    expect(exchangeProblem({ message: "both auth code and code verifier should be non-empty" })).toBe("other_browser");
    expect(exchangeProblem({ message: "invalid" })).toBe("auth_failed");
  });

  it("explains why an email wasn't sent", () => {
    expect(sendProblem({ message: "Failed to fetch" })).toBe(OFFLINE);
    expect(sendProblem({ message: "x", status: 429 })).toMatch(/Wait a minute/);
    expect(sendProblem({ message: "Unable to validate email address: invalid format" })).toMatch(/look like an email/);
    expect(sendProblem({ message: "boom" })).toMatch(/try again/);
  });
});
