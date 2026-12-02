// The thread header: one 44px row at the top of the thread sheet, with ONE
// capsule at its right end, and a top bar that no longer holds a window
// action. Static renders (no DOM in this suite): the header's first paint, and
// the `…` menu's content, which is a separate component so it can be rendered
// without the portal the open popover needs.

import { describe, it, expect, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
// @ts-expect-error — no @types/node in the frontend tsconfig; vitest's node
// runtime provides the real module (typeScale.test.ts's convention).
import { createRequire } from "node:module";
import { ThreadHeaderView, panelToggleLabel } from "./ThreadHeaderView";
import { ThreadHeaderMenu, ThreadHeaderMenuBody, menuKeyTarget } from "./ThreadHeaderMenu";
import { TopBar } from "./TabBar";

// To-dos reads the backlog store, which a static render cannot subscribe to;
// the top bar's own markup is what these tests are about.
vi.mock("./BacklogPanel", () => ({
  TodosButton: () => createElement("span", { id: "todos-slot" }, "To-dos"),
}));

const require = createRequire(import.meta.url);
const fs = require("fs") as { readFileSync: (p: string, enc: string) => string };
const path = require("path") as { join: (...p: string[]) => string };
const root = (globalThis as unknown as { process: { cwd(): string } }).process.cwd();
const read = (rel: string) => fs.readFileSync(path.join(root, rel), "utf8");

const visibleText = (html: string) => html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
const count = (html: string, needle: string) => html.split(needle).length - 1;

type HeaderProps = Parameters<typeof ThreadHeaderView>[0];

const header = (over: Partial<HeaderProps> = {}) =>
  renderToStaticMarkup(
    createElement(ThreadHeaderView, {
      back: createElement("span", { id: "back-slot" }, "‹"),
      dotColor: "#7ab8e8",
      pulse: false,
      statusLabel: "Idle",
      name: createElement("span", { id: "name-slot" }, "Creator intake"),
      lane: null,
      onOpenLane: () => {},
      chips: createElement("span", { id: "chips-slot" }, "frame localhost:5273"),
      menu: createElement(ThreadHeaderMenu, {
        repo: "chat-recall-mcp",
        workingDir: "C:/Users/ericm/projects/chat-recall-mcp",
        onFloat: () => {},
      }),
      panel: { open: true, side: "right", toggles: true, onToggle: () => {} },
      ...over,
    })
  );

describe("the thread header", () => {
  it("is one row: back, the status dot, the name, the chips, then the capsule", () => {
    const html = header();
    const at = (s: string) => html.indexOf(s);
    expect(at('id="back-slot"')).toBeGreaterThan(-1);
    expect(at('id="back-slot"')).toBeLessThan(at('title="Idle"'));
    expect(at('title="Idle"')).toBeLessThan(at('id="name-slot"'));
    expect(at('id="name-slot"')).toBeLessThan(at('id="chips-slot"'));
    expect(at('id="chips-slot"')).toBeLessThan(at('class="kgroup'));
    expect(html).toContain("height:44px");
  });

  it("has ONE capsule, and it holds the `…` menu and the panel chevron", () => {
    const html = header();
    expect(count(html, 'class="kgroup')).toBe(1);
    const capsule = html.slice(html.indexOf('class="kgroup'));
    expect(capsule).toContain('aria-label="Thread actions"');
    expect(capsule).toContain('aria-label="Hide the panel (Ctrl+Shift+P)"');
    // Two buttons, no third (no float, no side swap, no panel icon of its own).
    expect(count(capsule, "<button")).toBe(2);
    expect(capsule).not.toMatch(/float|⇄|left\/right|Window actions/i);
  });

  it("the chevron hides an open panel and shows a hidden one, pointing the other way", () => {
    expect(panelToggleLabel(true, true)).toBe("Hide the panel (Ctrl+Shift+P)");
    expect(panelToggleLabel(false, true)).toBe("Show the panel (Ctrl+Shift+P)");
    expect(panelToggleLabel(false, false)).toMatch(/^Open something in the panel/);
    const open = header();
    const hidden = header({ panel: { open: false, side: "right", toggles: true, onToggle: () => {} } });
    expect(open).toContain('aria-expanded="true"');
    expect(hidden).toContain('aria-expanded="false"');
    expect(hidden).toContain('aria-label="Show the panel (Ctrl+Shift+P)"');
    // Open on the right the chevron points right; hidden, left. A left panel flips both.
    const chevron = (html: string) => {
      const from = html.indexOf('aria-label="Hide the panel') >= 0 ? html.indexOf('aria-label="Hide the panel') : html.indexOf('aria-label="Show the panel');
      return /<path d="([^"]*)"/.exec(html.slice(from))?.[1];
    };
    expect(chevron(open)).toBeDefined();
    expect(chevron(open)).not.toBe(chevron(hidden));
    const leftOpen = header({ panel: { open: true, side: "left", toggles: true, onToggle: () => {} } });
    expect(chevron(leftOpen)).toBe(chevron(hidden));
  });

  it("draws no chevron when no tab has a panel to show", () => {
    const html = header({ panel: undefined });
    expect(html).not.toContain("the panel");
    expect(count(html, "<button")).toBe(1);
  });

  it("names the lane in a chip that opens the lane's page", () => {
    expect(header()).not.toContain("Open the lane");
    const html = header({ lane: { project: "chat-recall", name: "panel" } });
    expect(html).toContain('title="Open the lane panel (chat-recall)"');
    expect(visibleText(html)).toContain("panel");
  });

  it("lets the name shrink first: at most 45% of the row", () => {
    expect(header()).toContain("max-width:45%");
  });
});

describe("the thread header's `…` menu", () => {
  const body = (over: Partial<Parameters<typeof ThreadHeaderMenuBody>[0]> = {}) =>
    renderToStaticMarkup(
      createElement(ThreadHeaderMenuBody, {
        repo: "chat-recall-mcp",
        workingDir: "C:/Users/ericm/projects/chat-recall-mcp",
        onCopyPath: () => {},
        onFloat: () => {},
        ...over,
      })
    );

  it("holds the repo, the folder path and the float action", () => {
    const text = visibleText(body());
    expect(text).toContain("Repo");
    expect(text).toContain("chat-recall-mcp");
    expect(text).toContain("Folder");
    expect(text).toContain("C:/Users/ericm/projects/chat-recall-mcp");
    expect(text).toContain("Copy folder path");
    expect(text).toContain("Float the terminal");
    expect(body()).toContain("Ctrl+Shift+O");
  });

  it("offers no float when no session is focused", () => {
    expect(visibleText(body({ onFloat: undefined }))).not.toContain("Float the terminal");
  });

  it("makes its actions real menu items inside one menu", () => {
    const html = body();
    expect(count(html, 'role="menu"')).toBe(1);
    expect(count(html, 'role="menuitem"')).toBe(2);
    expect(count(body({ onFloat: undefined }), 'role="menuitem"')).toBe(1);
  });

  it("the arrow keys walk the items and wrap; Home and End go to the ends", () => {
    const items = ["copy", "float"];
    expect(menuKeyTarget("ArrowDown", items, "copy")).toBe("float");
    expect(menuKeyTarget("ArrowDown", items, "float")).toBe("copy");
    expect(menuKeyTarget("ArrowUp", items, "copy")).toBe("float");
    // Focus on the box itself: Down lands on the first, Up on the last.
    expect(menuKeyTarget("ArrowDown", items, "the box")).toBe("copy");
    expect(menuKeyTarget("ArrowUp", items, "the box")).toBe("float");
    expect(menuKeyTarget("Home", items, "float")).toBe("copy");
    expect(menuKeyTarget("End", items, "copy")).toBe("float");
    expect(menuKeyTarget("a", items, "copy")).toBeNull();
    expect(menuKeyTarget("ArrowDown", [], null)).toBeNull();
  });

  it("is closed until the `…` is pressed, and opens through a portal to document.body", () => {
    const html = header();
    expect(html).toContain('aria-haspopup="menu"');
    expect(html).not.toContain('role="menu"');
    const source = read("src/components/ThreadHeaderMenu.tsx");
    expect(source).toMatch(/createPortal\([\s\S]*document\.body\s*\)/);
  });
});

describe("the top bar", () => {
  it("keeps the crumb and To-dos only: float, the side swap and the panel button are not in it", () => {
    const source = read("src/components/TabBar.tsx");
    for (const gone of ["onFloat", "onTogglePanelSide", "onPanelButton", "Window actions", "⇄", ">float<", 'label="float"']) {
      expect(source, gone).not.toContain(gone);
    }
    expect(source).toContain("TodosButton");
    expect(source).toContain("<Breadcrumb");
    // And App does not hand it any of them.
    const app = read("src/App.tsx");
    const bar = app.slice(app.indexOf("<TopBar"), app.indexOf("/>", app.indexOf("<TopBar")));
    expect(bar).not.toMatch(/onFloat|onTogglePanelSide|onPanelButton|panelOpen|panelSide/);
  });

  it("renders with no capsule and nothing about the panel or the terminal", () => {
    const html = renderToStaticMarkup(
      createElement(TopBar, {
        route: { screen: "home" },
        activeSession: null,
        isThread: false,
        waitingCount: 0,
      })
    );
    expect(html).toContain("To-dos");
    expect(visibleText(html)).toContain("Home");
    expect(html).not.toContain("kgroup");
    expect(html).not.toMatch(/float|⇄|panel/i);
  });
});

describe("the header and the split panes", () => {
  it("a split pane keeps its compact header, and the thread header is the unsplit one", () => {
    expect(read("src/components/PaneContainer.tsx")).toContain("<SessionHeader session={session} compact />");
    const source = read("src/components/SessionHeader.tsx");
    expect(source).toContain("if (!compact) {");
    expect(source).toContain("<ThreadHeaderView");
  });

  it("the header keeps the dev-server offer and the prep chip", () => {
    const source = read("src/components/SessionHeader.tsx");
    const view = source.slice(source.indexOf("<ThreadHeaderView"), source.indexOf("panel={panel}"));
    expect(view).toContain("<DevServerOffer");
    expect(view).toContain("<PrepChip");
  });
});
