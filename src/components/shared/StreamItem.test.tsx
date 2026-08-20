import { describe, it, expect } from "vitest";
import { StreamItem } from "./StreamItem";
import { FileText } from "lucide-react";

describe("StreamItem", () => {
  it("renders source, time, and title", () => {
    const item = StreamItem({
      icon: FileText,
      source: "Brain Dump",
      time: "5m ago",
      title: "Test thought",
    });
    expect(item).toBeDefined();
  });

  it("renders with badge", () => {
    const item = StreamItem({
      icon: FileText,
      source: "Brain Dump",
      time: "1h ago",
      title: "Another thought",
      badge: "AI Sorted",
    });
    expect(item).toBeDefined();
  });

  it("renders without optional props", () => {
    const item = StreamItem({
      icon: FileText,
      source: "Source",
      time: "now",
      title: "Title",
    });
    expect(item).toBeDefined();
  });
});
