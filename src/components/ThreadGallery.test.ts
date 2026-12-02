// The thread preview screen draws every piece it promises, from made-up data,
// without the desktop shell. Static markup, as in ButtonGallery.test.ts.

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ThreadGallery } from "./ThreadGallery";

// The panel module reaches the terminal's xterm addons, which need a browser
// window, and To-dos reads the backlog store; neither is what is drawn here.
vi.mock("../lib/terminal", () => ({ terminalCellWidth: () => 0 }));
vi.mock("./BacklogPanel", () => ({
  TodosButton: () => createElement("span", null, "To-dos"),
}));

const out = renderToStaticMarkup(createElement(ThreadGallery, {}));
const withNotes = renderToStaticMarkup(createElement(ThreadGallery, { notesOpen: true, tasksOpen: true }));

describe("ThreadGallery", () => {
  it("lays the window out on the wash, as sheets", () => {
    expect(out).toContain("var(--wash)");
    expect(out).toContain('class="ksheet ksheet-glass"');
    expect(out).toContain('class="panel-divider"');
  });

  it("draws the side menu: about fourteen thread rows, one open, three with reply, one dead", () => {
    expect((out.match(/class="srow/g) ?? []).length).toBeGreaterThanOrEqual(14);
    expect(out).toContain('class="srow is-on"');
    expect((out.match(/>reply</g) ?? []).length).toBe(3);
    expect(out).toContain("Birthday trip ideas for the whole family in the spring");
  });

  it("draws the top bar, the thread header, the chat bar and its switch", () => {
    expect(out).toContain("To-dos");
    expect(out).toContain('class="thread-header"');
    expect(out).toContain('aria-label="View"');
    expect(out).toContain(">Terminal<");
    expect(out).toContain(">Hide<");
  });

  it("draws the panel: the Page tab with its count, two document tabs, and the page's blocks", () => {
    expect(out).toContain("Page");
    expect(out).toContain("· 2");
    expect(out).toContain("watering-plan.md");
    expect(out).toContain("bed-layout");
    for (const needle of ["Waiting on you:", "Last: ", "Do</h2>", "Decide</h2>", "Recommended", "Send Answer", "Artifacts", "Notes and History"]) {
      expect(out).toContain(needle);
    }
  });

  it("keeps Notes and History closed until asked, and opens it with brief, findings and turns", () => {
    expect(out).not.toContain("Where things stand");
    expect(withNotes).toContain("Where things stand");
    expect(withNotes).toContain("Findings");
    expect(withNotes).toContain("History");
  });

  it("draws the task list sheet only when asked", () => {
    expect(out).not.toContain("Order the new valve");
    expect(withNotes).toContain("Order the new valve");
  });

  it("uses made-up names only", () => {
    expect(out).not.toMatch(/ericm|Eric|switchboard|chat-recall|Kyde|Cadence/);
  });
});
