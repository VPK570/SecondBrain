import { beforeEach, describe, expect, it, vi } from "vitest";

const runTick = vi.fn();
vi.mock("@/lib/push/tick", () => ({ runTick: (...a: unknown[]) => runTick(...a) }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({}) }));
vi.mock("@/lib/push/send", () => ({ pushConfigured: () => true }));

import { POST } from "./route";

const req = (auth?: string) =>
  new Request("http://localhost/api/push/tick", {
    method: "POST",
    headers: auth ? { Authorization: auth } : {},
  }) as unknown as Parameters<typeof POST>[0];

beforeEach(() => {
  process.env.CRON_SECRET = "s3cret";
  runTick.mockReset();
  runTick.mockResolvedValue({ users: 1, reminders: 0, briefs: 0, habits: 0 });
});

describe("POST /api/push/tick", () => {
  it("rejects missing or wrong secrets", async () => {
    expect((await POST(req())).status).toBe(401);
    expect((await POST(req("Bearer nope"))).status).toBe(401);
    expect(runTick).not.toHaveBeenCalled();
  });
  it("refuses everything when no secret is configured", async () => {
    delete process.env.CRON_SECRET;
    expect((await POST(req("Bearer "))).status).toBe(401);
  });
  it("runs the tick with the right secret", async () => {
    const res = await POST(req("Bearer s3cret"));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ users: 1 });
  });
});
