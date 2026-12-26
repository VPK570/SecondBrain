import { expect, it } from "vitest";
import { getProjectName } from "./getProjectName";

const project = { id: "a", title: "Biology" };

it("accepts a joined project or the first project in a list", () => {
  expect(getProjectName({ projects: project })).toBe("Biology");
  expect(getProjectName({ projects: [project, { id: "b", title: "Math" }] })).toBe("Biology");
});

it("respects default, custom and null fallbacks", () => {
  expect(getProjectName({})).toBe("No project");
  expect(getProjectName({ projects: [] }, "Inbox")).toBe("Inbox");
  expect(getProjectName({ projects: null }, null)).toBeNull();
});
