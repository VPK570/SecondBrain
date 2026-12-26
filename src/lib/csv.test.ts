import { expect, it } from "vitest";
import { tasksCsv } from "./csv";

const task = {
  title: 'Read "intro",\nthen revise', status: "todo", priority: "high",
  due_date: null, scheduled_for: "2026-04-10", project_id: "p",
  created_at: "2026-04-01", completed_at: null,
};

it("quotes fields, resolves the project and leaves absent dates empty", () => {
  expect(tasksCsv([task], [{ id: "p", title: "Math" }])).toBe(
    tasksCsv([], []) + '"Read ""intro"",\nthen revise","todo","high","","2026-04-10","Math","2026-04-01",""\r\n'
  );
});

it.each(["=1", "+1", "-1", "@sum", "  =1"])("escapes formula prefix %s in either title", title => {
  const csv = tasksCsv([{ ...task, title }], [{ id: "p", title }]);
  expect(csv.split(`"'${title}"`)).toHaveLength(3);
});
