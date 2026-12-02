// The panel's header, drawn with react-dom/server (no DOM here, so effects and
// the menu's portal never run): one row, the "Page" tab first with its count,
// documents as ktabs, and ONE capsule at the right.

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PanelHeader, tabKeyAction, type PanelTab } from "./PanelHeader";
import { scrollClosesMenu } from "./PanelMenu";

const tab = (over: Partial<PanelTab>): PanelTab => ({
  identity: "x",
  label: "x",
  title: "x",
  kind: "kb-doc",
  active: false,
  preview: false,
  dirty: false,
  ...over,
});

const TABS: PanelTab[] = [
  tab({ identity: "page:t1", label: "Page", title: "the page", kind: "page", active: true, waiting: 1 }),
  tab({ identity: "kb-doc:plan.md", label: "plan.md", title: "kb / plan.md" }),
  tab({ identity: "repo-file:a.ts", label: "a.ts", title: "app / a.ts", preview: true }),
];

const noop = () => {};
const render = (over: Partial<Parameters<typeof PanelHeader>[0]> = {}) =>
  renderToStaticMarkup(
    createElement(PanelHeader, {
      tabs: TABS,
      onActivate: noop,
      onPin: noop,
      onClose: noop,
      onAdd: noop,
      maximized: false,
      onToggleMaximized: noop,
      menu: [{ label: "Move to the left", onSelect: noop }],
      ...over,
    }),
  );
const count = (haystack: string, needle: string) => haystack.split(needle).length - 1;

describe("the panel header", () => {
  const html = render();

  it("is one row: one header element, and no crumb row under it", () => {
    expect(count(html, "<header")).toBe(1);
    expect(html).not.toContain("thread /");
    expect(html).not.toContain("✦");
  });

  it("draws one tab per open thing, the page first, each a ktab", () => {
    expect(count(html, 'role="tab"')).toBe(3);
    expect(count(html, 'class="ktab is-on"')).toBe(1);
    expect(html.indexOf(">Page<")).toBeLessThan(html.indexOf(">plan.md<"));
    expect(html.indexOf(">plan.md<")).toBeLessThan(html.indexOf(">a.ts<"));
  });

  it("prints the page tab's count of questions waiting, and gives the page no close", () => {
    expect(html).toContain("· 1");
    expect(html).toContain('title="1 question waiting on you"');
    expect(count(html, 'aria-label="Close ')).toBe(2);
    expect(html).not.toContain('aria-label="Close the page');
  });

  it("holds one capsule: add, full view and the menu, with fold only when asked for", () => {
    expect(count(html, 'class="kgroup')).toBe(1);
    expect(html).toContain('aria-label="Open another document"');
    expect(html).toContain('aria-label="Full view, Esc returns"');
    expect(html).toContain('aria-label="More panel actions"');
    expect(html).not.toContain("⧉");
    const folded = render({ fold: { count: 2, title: "fold", onFold: noop } });
    expect(folded).toContain("⧉ 2");
    expect(count(folded, 'class="kgroup')).toBe(1);
  });

  it("marks the preview tab italic and a maximized panel as restorable", () => {
    expect(html).toContain("font-style:italic");
    expect(render({ maximized: true })).toContain('aria-label="Restore the panel, or press Esc"');
  });

  it("offers back only when it is given one", () => {
    expect(html).not.toContain("Back to the document");
    expect(render({ onBack: noop })).toContain("Back to the document this preview replaced");
  });

  it("offers its own hide control only when the panel floats over the thread header", () => {
    expect(html).not.toContain("Hide the panel");
    const floating = render({ onHide: noop });
    expect(floating).toContain('aria-label="Hide the panel (Ctrl+Shift+P)"');
    expect(count(floating, 'class="kgroup')).toBe(1);
  });

  it("is a tablist with one tab stop: the active tab, the rest reached by arrow keys", () => {
    expect(html).toContain('role="tablist"');
    expect(count(html, 'role="tab" tabindex="0"')).toBe(1);
    expect(count(html, 'role="tab" tabindex="-1"')).toBe(2);
    const second = render({ tabs: TABS.map((t, i) => ({ ...t, active: i === 1 })) });
    // The stop followed the active tab: the second tab is the only one at 0.
    const tabs = second.split('role="tab"').slice(1);
    expect(tabs[0]).toContain('tabindex="-1"');
    expect(tabs[1]).toContain('tabindex="0"');
    expect(tabs[2]).toContain('tabindex="-1"');
  });

  it("keeps the menu closed until it is pressed: no menu markup in the first paint", () => {
    expect(html).not.toContain('role="menu"');
    expect(html).toContain('aria-haspopup="menu"');
    expect(html).toContain('aria-expanded="false"');
  });
});

describe("the keys on a focused tab", () => {
  const kinds = TABS.map((t) => ({ kind: t.kind }));

  it("arrows move to the next and previous tab and wrap at the ends", () => {
    expect(tabKeyAction("ArrowRight", 0, kinds)).toEqual({ type: "move", index: 1 });
    expect(tabKeyAction("ArrowRight", 2, kinds)).toEqual({ type: "move", index: 0 });
    expect(tabKeyAction("ArrowLeft", 0, kinds)).toEqual({ type: "move", index: 2 });
    expect(tabKeyAction("Home", 2, kinds)).toEqual({ type: "move", index: 0 });
    expect(tabKeyAction("End", 0, kinds)).toEqual({ type: "move", index: 2 });
  });

  it("Delete closes a document tab and never the page", () => {
    expect(tabKeyAction("Delete", 1, kinds)).toEqual({ type: "close", index: 1 });
    expect(tabKeyAction("Delete", 0, kinds)).toBeNull();
  });

  it("ignores every other key, and an empty strip", () => {
    expect(tabKeyAction("a", 1, kinds)).toBeNull();
    expect(tabKeyAction("ArrowRight", 0, [])).toBeNull();
  });
});

describe("what closes the panel menu on a scroll", () => {
  const inMenu = { contains: (n: unknown) => n === inside };
  const inside = { closest: () => null };

  it("closes for a scroll of the page", () => {
    expect(scrollClosesMenu({ closest: () => null }, inMenu as never)).toBe(true);
    expect(scrollClosesMenu({}, null)).toBe(true); // the document itself has no closest
  });

  it("stays open for a scroll inside the menu", () => {
    expect(scrollClosesMenu(inside, inMenu as never)).toBe(false);
  });

  it("stays open for a terminal's own scroll (an xterm viewport)", () => {
    const viewport = { closest: (selector: string) => (selector === ".xterm" ? {} : null) };
    expect(scrollClosesMenu(viewport, inMenu as never)).toBe(false);
  });
});
