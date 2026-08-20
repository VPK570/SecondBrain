import { describe, it, expect } from "vitest";
import { StatCard } from "./StatCard";
import { Inbox } from "lucide-react";

describe("StatCard", () => {
  it("renders with value and label", () => {
    const card = StatCard({ icon: Inbox, value: "42", label: "Tasks" });
    expect(card).toBeDefined();
  });

  it("renders with badge", () => {
    const card = StatCard({ icon: Inbox, value: "5", label: "Pending", badge: "Urgent" });
    expect(card).toBeDefined();
  });

  it("renders with showSync", () => {
    const card = StatCard({ icon: Inbox, value: "100%", label: "Sync", showSync: true });
    expect(card).toBeDefined();
  });

  it("renders without optional props", () => {
    const card = StatCard({ icon: Inbox, value: "0", label: "Empty" });
    expect(card).toBeDefined();
  });
});
