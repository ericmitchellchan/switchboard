// The panel's page, drawn with react-dom/server (no DOM in this suite, so
// effects never run): these are the first-paint truths of the page.

import { describe, expect, it } from "vitest";
import { pageTitleFor } from "./PageView";
import type { Thread } from "../../types";

const thread = (over: Partial<Thread> = {}): Thread => ({
  id: "t1",
  title: "chat-recall improvements for the Ky jobs",
  workingDir: "C:/Users/ericm/projects/chat-recall-mcp",
  chatSessionId: "c1",
  chatStarted: true,
  sessionId: null,
  createdAt: Date.parse("2026-12-01T12:00:00Z"),
  lastActivityAt: Date.parse("2026-12-02T12:00:00Z"),
  ...over,
});

describe("the page's heading", () => {
  it("is the thread's own name, not the repo and the date", () => {
    expect(pageTitleFor(thread())).toBe("chat-recall improvements for the Ky jobs");
  });

  it("falls back to the repo and the creation day when the name is blank", () => {
    const title = pageTitleFor(thread({ title: "   " }));
    expect(title).toContain("chat-recall-mcp");
    expect(title).not.toBe("   ");
  });

  it("is null when the thread is gone", () => {
    expect(pageTitleFor(undefined)).toBeNull();
  });
});
