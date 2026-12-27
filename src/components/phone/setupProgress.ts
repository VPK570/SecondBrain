// How far the first-run guide got. Android may close the app while its settings are
// open, and the guide then goes on where it was.

export const SETUP_STEPS = ["notifications", "battery", "pause", "usage"] as const;
export type SetupStep = (typeof SETUP_STEPS)[number];

const KEY = "sb-phone-setup:v1";

export function setupStep(): SetupStep | "done" {
  try {
    const saved = window.localStorage.getItem(KEY);
    if (saved === "done") return "done";
    return SETUP_STEPS.find((step) => step === saved) ?? SETUP_STEPS[0];
  } catch {
    // It couldn't be remembered, so it would open on every start.
    return "done";
  }
}

export function saveSetupStep(step: SetupStep | "done") {
  try {
    window.localStorage.setItem(KEY, step);
  } catch {
    // Storage is blocked: setupStep() then says "done".
  }
}
