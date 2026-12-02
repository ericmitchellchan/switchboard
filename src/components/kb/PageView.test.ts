// The panel's page, drawn with react-dom/server (no DOM in this suite, so
// effects never run): these are the first-paint truths of the page.

import { createElement } from "react";
import type { ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { NoPanelYet, PageSheet, pageTitleFor } from "./PageView";
import { EMPTY_PAGE, mergePage, setDecideNote } from "../../lib/pageStore";
import type { PageFile } from "../../lib/pageStore";
import { groupEvidence } from "../../lib/evidenceModel";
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

// ── The sheet ────────────────────────────────────────────────────────────────

const FULL: Partial<PageFile> = {
  theme: "make the panel read like Ky's",
  turns: [
    { at: "2026-12-02T09:00:00Z", lines: ["NEWEST-TURN-LINE", "a second line"] },
    { at: "2026-12-01T09:00:00Z", lines: ["EARLIER-TURN-LINE"] },
  ],
  evidence: [{ address: "specs/plan.md", label: "THE-PLAN-ARTIFACT", status: null, updatedAt: "2026-12-02T08:00:00Z" }],
  questions: [
    {
      id: "q1",
      text: "How should growth be filled in?",
      options: ["Build a slow daily refresh", "No build"],
      askedAt: "2026-12-01T10:00:00Z",
      kind: "decision",
      defaultOption: "Build a slow daily refresh",
      why: "covers all 151 in two weeks",
      resolved: null,
    },
  ],
  items: [
    { id: "i1", title: "DO-ITEM give Charlotte edit access", owner: "user", state: "todo", note: null, closedAt: null },
    { id: "i2", title: "AGENT-ITEM build the thing", owner: "agent", state: "in_progress", note: null, closedAt: null },
    { id: "i3", title: "DONE-ITEM shipped it", owner: "agent", state: "done", note: null, closedAt: "2026-12-01T12:00:00Z" },
  ],
  brief: {
    goal: "BRIEF-GOAL make the panel readable",
    established: ["BRIEF-ESTABLISHED a fact"],
    dead: [],
    lead: [],
    waiting: ["You: the commands"],
    updatedAt: "2026-12-02T07:00:00Z",
  },
  findings: [{ id: "f1", claim: "FINDING-CLAIM Ky keeps four sections", verdict: "fact", n: null, report: null, updatedAt: "2026-12-02T06:00:00Z" }],
};

const sheet = (file: Partial<PageFile>, over: Partial<ComponentProps<typeof PageSheet>> = {}) => {
  const page = mergePage({ ...EMPTY_PAGE, ...file }, {}, []);
  const evidence = page.evidence;
  const groups = groupEvidence(evidence);
  return renderToStaticMarkup(
    createElement(PageSheet, {
      threadId: "t1",
      title: "chat-recall improvements for the Ky jobs",
      page,
      seenAt: null,
      notesSeenAt: null,
      evidence,
      groups,
      activeGroup: groups[0] ?? null,
      onSelectGroup: () => {},
      retracting: null,
      onRetract: () => {},
      onRemoveUserFinding: () => {},
      onDismissQuestion: async () => {},
      renderAddress: (address) => createElement("span", null, address),
      itemLink: () => null,
      itemOpener: () => null,
      batchTarget: { sessionId: "s1", reason: null },
      notesOpen: false,
      onToggleNotes: () => {},
      menu: [],
      ...over,
    }),
  );
};

const at = (html: string, needle: string | RegExp) => {
  const i = typeof needle === "string" ? html.indexOf(needle) : html.search(needle);
  expect(i, String(needle)).toBeGreaterThanOrEqual(0);
  return i;
};
const count = (html: string, needle: string) => html.split(needle).length - 1;

describe("the page in Ky's shape", () => {
  it("opens on the thread's name as its one h1", () => {
    const html = sheet(FULL);
    expect(count(html, "<h1")).toBe(1);
    expect(html).toMatch(/<h1[^>]*>chat-recall improvements for the Ky jobs<\/h1>/);
    expect(html).not.toContain("chat-recall-mcp · ");
  });

  it("orders its sections Do, Decide, Artifacts, then Notes and History", () => {
    const html = sheet(FULL);
    const order = [at(html, /<h2[^>]*>Do<\/h2>/), at(html, /<h2[^>]*>Decide<\/h2>/), at(html, /<h2[^>]*>Artifacts<\/h2>/), at(html, "Notes and History")];
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(new Set(order).size).toBe(4);
  });

  it("puts the one status line, with a dot, between the name and the first section", () => {
    const html = sheet(FULL);
    // one thing to do and one brief line wait on the reader, plus one answer
    expect(html).toContain("Waiting on you: 2 things to do and 1 answer");
    expect(count(html, "Waiting on you:")).toBe(1);
    expect(at(html, "<h1")).toBeLessThan(at(html, "Waiting on you:"));
    expect(at(html, "Waiting on you:")).toBeLessThan(at(html, /<h2[^>]*>Do<\/h2>/));
    expect(html).toContain('class="kdot"');
  });

  it("puts the newest turn's first line under the status line", () => {
    const html = sheet(FULL);
    expect(html).toContain("Last: NEWEST-TURN-LINE");
    expect(at(html, "Waiting on you:")).toBeLessThan(at(html, "Last: NEWEST-TURN-LINE"));
  });

  it("shows only the reader's own items in Do, and the agent's work stays out of the open page", () => {
    const html = sheet(FULL);
    expect(html).toContain("DO-ITEM give Charlotte edit access");
    expect(html).not.toContain("AGENT-ITEM");
    expect(html).not.toContain("DONE-ITEM");
  });

  it("lists the decision's question and its options under Decide", () => {
    const html = sheet(FULL);
    expect(at(html, /<h2[^>]*>Decide<\/h2>/)).toBeLessThan(at(html, "How should growth be filled in?"));
    expect(html).toContain("Build a slow daily refresh");
    expect(html).toContain('data-page-block="decisions"');
  });

  it("draws a Do item as a card: its words, whose it is, and an Open button only when it names something to open", () => {
    const plain = sheet(FULL);
    expect(plain).toMatch(/class="kcard"[^>]*><div[^>]*><span[^>]*>DO-ITEM give Charlotte edit access<\/span><span[^>]*>you<\/span>/);
    expect(plain).not.toContain(">Open<");
    const linked = sheet(FULL, { itemOpener: () => () => {} });
    expect(linked).toContain(">Open<");
    expect(count(linked, ">Open<")).toBe(1);
  });

  it("gives a Do card no Done button: the app does not write an item's state", () => {
    const html = sheet(FULL, { itemOpener: () => () => {} });
    expect(html).not.toMatch(/>Done</);
    const doSection = html.slice(at(html, /<h2[^>]*>Do<\/h2>/), at(html, /<h2[^>]*>Decide<\/h2>/));
    expect(doSection).not.toContain("Done");
  });

  it("keeps the Recommended line when the recommendation names no listed option", () => {
    const q = FULL.questions![0];
    const html = sheet({ ...FULL, questions: [{ ...q, defaultOption: "Something nobody listed" }] });
    // No card to sit on, so the line above the cards carries it, with its reason.
    expect(count(html, "Recommended.")).toBe(0);
    expect(html).toContain("Recommended: Something nobody listed");
    expect(html).toContain("covers all 151 in two weeks");
  });

  it("draws Decide in Ky's card shape: cards for the options, the recommended one with its reason, another answer, a note box and Send", () => {
    const html = sheet(FULL);
    expect(count(html, 'role="option"')).toBe(2);
    // the recommended option carries its reason; the other does not
    expect(count(html, "Recommended.")).toBe(1);
    expect(html).toContain("Recommended. covers all 151 in two weeks");
    expect(at(html, "Build a slow daily refresh")).toBeLessThan(at(html, "Recommended."));
    expect(at(html, "Recommended.")).toBeLessThan(at(html, "No build"));
    expect(html).toContain('placeholder="Type another answer"');
    expect(html).toContain('placeholder="Add anything else. It goes in the same message."');
    expect(html).toContain("kbtn kbtn-main");
    expect(html).toContain("Send Answer");
    expect(html).toContain("Pick an option to send.");
    // the batch's own controls stay
    expect(html).toContain("data-dismiss=");
    expect(html).toContain("what the agent gets");
  });

  it("sends the decisions message unchanged without a note, and with one trailing Note line when the reader wrote one", () => {
    const wire = (html: string) => {
      const start = html.indexOf("Decisions:");
      expect(start).toBeGreaterThanOrEqual(0);
      return html.slice(start, html.indexOf("</div>", start)).replace(/&#x27;/g, "'");
    };
    setDecideNote("t1", "");
    const plain = wire(sheet(FULL));
    expect(plain).toBe("Decisions:\n1. How should growth be filled in?\n   → still open");
    expect(sheet(FULL)).not.toContain("Note:");

    setDecideNote("t1", "Hold the email.");
    try {
      const html = sheet(FULL);
      expect(wire(html)).toBe(`${plain}\n\nNote: Hold the email.`);
      expect(html).toContain("Hold the email.</textarea>");
    } finally {
      setDecideNote("t1", "");
    }
  });

  it("keeps Notes and History closed by default: the brief, findings, history and the agent's work are not drawn", () => {
    const html = sheet(FULL);
    expect(html).toContain('aria-expanded="false"');
    for (const hidden of ["BRIEF-GOAL", "BRIEF-ESTABLISHED", "FINDING-CLAIM", "AGENT-ITEM", "DONE-ITEM", "EARLIER-TURN-LINE", "second line"]) {
      expect(html, hidden).not.toContain(hidden);
    }
    for (const heading of ["Where things stand", "What I&#x27;m doing", "Findings", "History", "Done", "Dropped"]) {
      expect(html, heading).not.toMatch(new RegExp(`<h2[^>]*>${heading}</h2>`));
    }
    // the newest turn is under the status line, and only there
    expect(count(html, "NEWEST-TURN-LINE")).toBe(1);
  });

  it("holds the brief, what the agent is doing, findings, decisions, history, done and dropped once opened", () => {
    const html = sheet(FULL, { notesOpen: true });
    expect(html).toContain('aria-expanded="true"');
    const notes = at(html, "Notes and History");
    const headings = ["Where things stand", "What I&#x27;m doing", "Findings", "Decided", "History", "Done", "Dropped"].map((h) =>
      at(html, new RegExp(`<h2[^>]*>${h}</h2>`)),
    );
    expect(headings).toEqual([...headings].sort((a, b) => a - b));
    expect(headings[0]).toBeGreaterThan(notes);
    expect(at(html, "Artifacts")).toBeLessThan(notes);
    for (const shown of ["BRIEF-GOAL", "BRIEF-ESTABLISHED", "AGENT-ITEM", "FINDING-CLAIM", "DONE-ITEM"]) {
      expect(html, shown).toContain(shown);
    }
    // History carries the newest turn's lines (the earlier ones sit behind a fold)
    expect(count(html, "NEWEST-TURN-LINE")).toBe(2);
    expect(html).toContain("a second line");
    expect(html).toContain("1 earlier · show");
  });

  it("puts one dot on the closed heading when anything inside is new, judged by the notes' own stamp", () => {
    const before = Date.parse("2026-12-01T00:00:00Z");
    const after = Date.parse("2026-12-03T00:00:00Z");
    const dot = "Something in here is new since you last looked";
    // Never visited: a first visit marks nothing new.
    expect(sheet(FULL)).not.toContain(dot);
    // Seen before the brief, findings and history were written: one dot.
    const html = sheet(FULL, { notesSeenAt: before });
    expect(count(html, dot)).toBe(1);
    // The page's own stamp does not clear it: the section was never open.
    expect(count(sheet(FULL, { seenAt: after, notesSeenAt: before }), dot)).toBe(1);
    // Seen after everything inside: no dot.
    expect(sheet(FULL, { notesSeenAt: after })).not.toContain(dot);
    // Open, the section's own rows carry the dots and the heading carries none.
    const open = sheet(FULL, { notesOpen: true, notesSeenAt: before });
    expect(open).not.toContain(dot);
    expect(open).toContain("New since you last looked");
  });

  it("says Nothing yet. in an empty section, never a blank", () => {
    const html = sheet({ theme: "just started" });
    // Do, Decide and Artifacts
    expect(count(html, "Nothing yet.")).toBe(3);
    const opened = sheet({ theme: "just started" }, { notesOpen: true });
    // plus Where things stand, What I'm doing, Findings, Decided, History, Done and Dropped
    expect(count(opened, "Nothing yet.")).toBe(10);
  });

  it("calls the right-hand area the panel on screen, and keeps the Page tab's name", () => {
    expect(renderToStaticMarkup(createElement(NoPanelYet))).toContain("No panel yet.");
    const html = sheet(FULL);
    expect(html).toContain('title="Take this row off the panel"');
    expect(html).toContain('aria-label="Take specs/plan.md off the panel"');
    expect(html).toContain("Take this question off the panel");
    for (const old of ["off the page", "No page yet", "on the page", "✦ page"]) {
      expect(html, old).not.toContain(old);
    }
  });

  it("draws the artifacts as rows, and the menu closed", () => {
    const html = sheet(FULL);
    expect(html).toContain("THE-PLAN-ARTIFACT");
    expect(html).toContain('aria-label="More page actions"');
    expect(html).not.toContain('role="menu"');
  });
});
