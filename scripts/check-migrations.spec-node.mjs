import assert from "node:assert/strict";
import test from "node:test";
import { check } from "./check-migrations.mjs";

test("reports missing columns, denied reads and service failures separately in order", async () => {
  const log = [];
  const requests = [];
  const results = [
    Response.json({ code: "42703" }, { status: 400 }),
    new Response(null, { status: 403 }),
    Response.json({ code: "PGRST205" }, { status: 404 }),
    new Error("private-key"),
  ];
  const request = async (url, options) => {
    requests.push([url.pathname, url.searchParams.get("select"), url.searchParams.get("limit"), options.method]);
    const result = results.shift();
    if (result instanceof Error) throw result;
    return result;
  };
  const files = ["016_d.sql", "009_a.sql", "011_c.sql", "010_b.sql", "004_realtime.sql"];
  const code = await check(files, "https://example.org", "private-key", request, line => log.push(line));
  assert.equal(code, 1);
  assert.deepEqual(log, [
    "004_realtime.sql: check Realtime publication manually",
    "009_a.sql: missing", "010_b.sql: permission denied", "011_c.sql: missing", "016_d.sql: check failed",
  ]);
  assert.deepEqual(requests, [
    ["/rest/v1/tasks", "checklist", "0", "GET"],
    ["/rest/v1/user_secrets", "user_id", "0", "GET"],
    ["/rest/v1/tasks", "recurrence_rule", "0", "GET"],
    ["/rest/v1/tasks", "client_id", "0", "GET"],
  ]);
});

test("a present probe succeeds and an unknown migration fails", async () => {
  const args = ["https://example.org", "dummy", async () => Response.json([]), () => {}];
  assert.equal(await check(["013_calendar_read.sql"], ...args), 0);
  assert.equal(await check(["017_future.sql"], ...args), 1);
});
