// The page in Ky's shape (pure parts): the Do / rest split, the one status
// line and its dot, Notes and History's per-thread memory, and the optional
// note on the decisions message.

import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  EMPTY_PAGE,
  briefWaitingCount,
  decisionsMessage,
  getDecideNote,
  loadNotesOpen,
  loadNotesSeen,
  loadPageSeen,
  markPageSeen,
  markPageSeenDwell,
  notesHaveNew,
  mergePage,
  pageStatusLine,
  pageStatusTone,
  saveNotesOpen,
  setDecideNote,
  splitOpenItems,
} from "./pageStore";
import type { PageAnswer, PageBrief, PageFile, PageItem, PageQuestion } from "./pageStore";

const item = (over: Partial<PageItem>): PageItem => ({
  id: "i",
  title: "an item",
  owner: "agent",
  state: "todo",
  note: null,
  closedAt: null,
  ...over,
});

const question = (id: string, over: Partial<PageQuestion> = {}): PageQuestion => ({
  id,
  text: `Question ${id}?`,
  options: [],
  askedAt: "2026-12-01T10:00:00Z",
  kind: "decision",
  defaultOption: null,
  why: null,
  resolved: null,
  ...over,
});

const brief = (waiting: string[]): PageBrief => ({
  goal: "the goal",
  established: [],
  dead: [],
  lead: [],
  waiting,
  updatedAt: "2026-12-01T10:00:00Z",
});

const pageOf = (over: Partial<PageFile>, answers: Record<string, PageAnswer> = {}) =>
  mergePage({ ...EMPTY_PAGE, ...over }, answers, []);

describe("the Do / rest split", () => {
  it("Do is what only the reader can do; the rest is the agent's and the team's own work", () => {
    const items = [
      item({ id: "a", owner: "user" }),
      item({ id: "b", owner: "agent", state: "in_progress" }),
      item({ id: "c", owner: "team" }),
      item({ id: "d", owner: "user", state: "waiting" }),
    ];
    const { doItems, rest } = splitOpenItems(items);
    expect(doItems.map((i) => i.id)).toEqual(["a", "d"]);
    expect(rest.map((i) => i.id)).toEqual(["b", "c"]);
  });

  it("keeps the merge's order inside each half, and loses nothing", () => {
    const items = [item({ id: "1", owner: "agent" }), item({ id: "2", owner: "user" }), item({ id: "3", owner: "agent" })];
    const { doItems, rest } = splitOpenItems(items);
    expect(rest.map((i) => i.id)).toEqual(["1", "3"]);
    expect(doItems.length + rest.length).toBe(items.length);
  });

  it("never offers a finished or dropped item in Do (the merge keeps those out of openItems)", () => {
    const page = pageOf({
      items: [item({ id: "x", owner: "user", state: "done" }), item({ id: "y", owner: "user", state: "dropped" }), item({ id: "z", owner: "user" })],
    });
    expect(splitOpenItems(page.openItems).doItems.map((i) => i.id)).toEqual(["z"]);
  });
});

describe("pageStatusLine: whose move it is, in plain words", () => {
  it("counts things to do and answers, in Ky's words", () => {
    const page = pageOf({ items: [item({ owner: "user" })], questions: [question("q1")] });
    expect(pageStatusLine(page)).toBe("Waiting on you: 1 thing to do and 1 answer");
  });

  it("pluralises both counts", () => {
    const page = pageOf({
      items: [item({ id: "a", owner: "user" }), item({ id: "b", owner: "user" })],
      questions: [question("q1"), question("q2"), question("q3")],
    });
    expect(pageStatusLine(page)).toBe("Waiting on you: 2 things to do and 3 answers");
  });

  it("names only what there is: answers alone, things to do alone", () => {
    expect(pageStatusLine(pageOf({ questions: [question("q1")] }))).toBe("Waiting on 1 answer from you");
    expect(pageStatusLine(pageOf({ questions: [question("q1"), question("q2")] }))).toBe("Waiting on 2 answers from you");
    expect(pageStatusLine(pageOf({ items: [item({ owner: "user" })] }))).toBe("Waiting on you: 1 thing to do");
  });

  it("counts the brief's waiting-on-you lines with the things to do", () => {
    expect(briefWaitingCount(null)).toBe(0);
    expect(briefWaitingCount(brief(["You: a", "You: b"]))).toBe(2);
    const page = pageOf({ brief: brief(["You: the commands", "You: which is right?"]), questions: [question("q1")] });
    expect(pageStatusLine(page)).toBe("Waiting on you: 2 things to do and 1 answer");
    expect(pageStatusLine(pageOf({ brief: brief(["You: one"]) }))).toBe("Waiting on you: 1 thing to do");
  });

  it("counts a decided-but-unsent answer as still waiting, and a sent one as done", () => {
    const q = question("q1");
    const unsent = pageOf({ questions: [q] }, { q1: { text: "yes", at: "2026-12-01T11:00:00Z" } });
    expect(pageStatusLine(unsent)).toBe("Waiting on 1 answer from you");
    const sent = pageOf({ questions: [q] }, { q1: { text: "yes", at: "2026-12-01T11:00:00Z", sentAt: "2026-12-01T11:05:00Z" } });
    expect(pageStatusLine(sent)).toBeNull();
  });

  it("says Working while the agent has an item in progress and nothing waits on the reader", () => {
    expect(pageStatusLine(pageOf({ items: [item({ owner: "agent", state: "in_progress" })] }))).toBe("Working");
  });

  it("says Finished when every item is done or dropped, and nothing when there is nothing to say", () => {
    expect(pageStatusLine(pageOf({ items: [item({ id: "a", state: "done" }), item({ id: "b", state: "dropped" })] }))).toBe("Finished");
    expect(pageStatusLine(pageOf({ items: [item({ owner: "agent", state: "todo" })] }))).toBeNull();
    expect(pageStatusLine(pageOf({}))).toBeNull();
  });

  it("puts the reader first: waiting wins over working", () => {
    const page = pageOf({ items: [item({ id: "a", owner: "agent", state: "in_progress" }), item({ id: "b", owner: "user" })] });
    expect(pageStatusLine(page)).toBe("Waiting on you: 1 thing to do");
  });

  it("gives the dot its colour from the words", () => {
    expect(pageStatusTone("Waiting on you: 1 thing to do")).toBe("waiting");
    expect(pageStatusTone("Waiting on 2 answers from you")).toBe("waiting");
    expect(pageStatusTone("Working")).toBe("working");
    expect(pageStatusTone("Finished")).toBe("finished");
  });
});

describe("Notes and History is remembered per thread", () => {
  const store = new Map<string, string>();
  const g = globalThis as unknown as { localStorage?: unknown };
  const had = g.localStorage;
  const install = () => {
    g.localStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    };
  };
  afterEach(() => {
    store.clear();
    g.localStorage = had;
  });

  it("is closed until someone opens it, and without any storage at all", () => {
    expect(loadNotesOpen("t1")).toBe(false);
    install();
    expect(loadNotesOpen("t1")).toBe(false);
  });

  it("remembers open per thread and forgets it again on close", () => {
    install();
    saveNotesOpen("t1", true);
    expect(loadNotesOpen("t1")).toBe(true);
    expect(loadNotesOpen("t2")).toBe(false);
    saveNotesOpen("t1", false);
    expect(loadNotesOpen("t1")).toBe(false);
  });

  it("never throws when the storage does", () => {
    g.localStorage = {
      getItem: () => {
        throw new Error("denied");
      },
      setItem: () => {
        throw new Error("denied");
      },
      removeItem: () => {
        throw new Error("denied");
      },
    };
    expect(() => saveNotesOpen("t1", true)).not.toThrow();
    expect(loadNotesOpen("t1")).toBe(false);
  });
});

describe("Notes and History keeps its own seen stamp", () => {
  const store = new Map<string, string>();
  const g = globalThis as unknown as { localStorage?: unknown };
  const had = g.localStorage;
  beforeEach(() => {
    g.localStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    };
  });
  afterEach(() => {
    store.clear();
    g.localStorage = had;
  });

  it("a visit with the section closed advances the page's stamp and leaves the section's where it was", () => {
    markPageSeen("t1", 100);
    markPageSeenDwell("t1", false, 200);
    expect(loadPageSeen("t1")).toBe(200);
    expect(loadNotesSeen("t1")).toBe(100); // what arrived after 100 is still new in there
    markPageSeenDwell("t1", false, 300);
    expect(loadPageSeen("t1")).toBe(300);
    expect(loadNotesSeen("t1")).toBe(100);
  });

  it("a visit with the section open stamps it too", () => {
    markPageSeen("t1", 100);
    markPageSeenDwell("t1", false, 200);
    markPageSeenDwell("t1", true, 300);
    expect(loadNotesSeen("t1")).toBe(300);
  });

  it("a first visit marks nothing new anywhere", () => {
    expect(loadNotesSeen("t1")).toBeNull();
    markPageSeenDwell("t1", false, 200);
    expect(loadPageSeen("t1")).toBe(200);
    expect(loadNotesSeen("t1")).toBe(200);
  });

  it("without a stamp of its own the section follows the page's", () => {
    markPageSeen("t1", 150);
    expect(loadNotesSeen("t1")).toBe(150);
  });

  it("notesHaveNew looks at the brief, the requests, the findings and the history", () => {
    const base = mergePage({ ...EMPTY_PAGE }, {}, []);
    expect(notesHaveNew(base, 100)).toBe(false);
    const stamp = Date.parse("2026-12-01T00:00:00Z");
    const withFinding = mergePage(
      { ...EMPTY_PAGE, findings: [{ id: "f", claim: "c", verdict: "fact", n: null, report: null, updatedAt: "2026-12-02T00:00:00Z" }] },
      {},
      []
    );
    expect(notesHaveNew(withFinding, stamp)).toBe(true);
    expect(notesHaveNew(withFinding, Date.parse("2026-12-03T00:00:00Z"))).toBe(false);
    expect(notesHaveNew(withFinding, null)).toBe(false);
    const withTurn = mergePage({ ...EMPTY_PAGE, turns: [{ at: "2026-12-02T00:00:00Z", lines: ["x"] }] }, {}, []);
    expect(notesHaveNew(withTurn, stamp)).toBe(true);
  });
});

describe("the note under the decisions", () => {
  const qs = [
    { id: "q1", text: "Build it?" },
    { id: "q2", text: "Ship it?" },
  ];
  const answers = { q1: "yes" };
  const plain = "Decisions:\n1. Build it?\n   → yes\n2. Ship it?\n   → still open";

  it("leaves the message exactly as it was without a note", () => {
    expect(decisionsMessage(qs, answers)).toBe(plain);
    expect(decisionsMessage(qs, answers, undefined)).toBe(plain);
    expect(decisionsMessage(qs, answers, "")).toBe(plain);
    expect(decisionsMessage(qs, answers, "  \n ")).toBe(plain);
  });

  it("adds one trailing Note line with a note, and nothing else changes", () => {
    const withNote = decisionsMessage(qs, answers, "Hold the email.");
    expect(withNote).toBe(`${plain}\n\nNote: Hold the email.`);
    expect(withNote.startsWith(plain)).toBe(true);
    expect(withNote.split("\n").filter((l) => l.startsWith("Note:"))).toHaveLength(1);
  });

  it("folds a multi-line note to one line, so the message stays one paste", () => {
    expect(decisionsMessage(qs, answers, "  First.\n\nSecond.  ")).toBe(`${plain}\n\nNote: First. Second.`);
  });

  it("keeps a draft per thread for the life of the app, and drops it when emptied", () => {
    expect(getDecideNote("t9")).toBe("");
    setDecideNote("t9", "a draft");
    expect(getDecideNote("t9")).toBe("a draft");
    expect(getDecideNote("t8")).toBe("");
    setDecideNote("t9", "");
    expect(getDecideNote("t9")).toBe("");
  });
});
