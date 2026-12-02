// The side menu's thread row, rendered with react-dom/server (no DOM in this
// suite, so effects and hover do not run): the first-paint truths of Ky's row.
// The pill, the 13px type and the name's width are CSS, so those are read from
// global.css.

import { describe, it, expect } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
// @ts-expect-error — no @types/node in the frontend tsconfig; vitest's node
// runtime provides the real module (typeScale.test.ts's convention).
import { createRequire } from "node:module";
import { ThreadRowView, threadRowTooltip } from "./ThreadRowView";
import { DestRow } from "./SideMenu";
import { SIDE_MENU_WIDTH } from "./SideMenu";
import { threadWaitsOnPerson } from "../lib/threadStore";

const require = createRequire(import.meta.url);
const fs = require("fs") as { readFileSync: (p: string, enc: string) => string };
const path = require("path") as { join: (...p: string[]) => string };
const root = (globalThis as unknown as { process: { cwd(): string } }).process.cwd();
const css = fs.readFileSync(path.join(root, "src/styles/global.css"), "utf8");

const TITLE = "why does the sync drop my tabs when I reopen the window";

const render = (over: Partial<Parameters<typeof ThreadRowView>[0]> = {}) =>
  renderToStaticMarkup(
    createElement(ThreadRowView, {
      title: TITLE,
      repo: "chat-recall-mcp",
      active: false,
      dotColor: "#7ab8e8",
      pulse: false,
      reply: null,
      unread: 0,
      booting: false,
      menu: createElement("span", { id: "menu-slot" }, "…"),
      menuOpen: false,
      onClick: () => {},
      onDoubleClick: () => {},
      ...over,
    })
  );

/** The text a person reads on the row: the markup without tags and without
 *  attribute values (the tooltip is an attribute, not drawn text). */
const visibleText = (html: string) => html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();

describe("a thread row", () => {
  it("draws the name and nothing of the repo: the repo is in the tooltip", () => {
    const html = render();
    expect(visibleText(html)).toContain(TITLE);
    expect(visibleText(html)).not.toContain("chat-recall-mcp");
    expect(html).toContain(`title="${TITLE}\nchat-recall-mcp"`);
    expect(threadRowTooltip("Fix the rail", "lodestar")).toBe("Fix the rail\nlodestar");
    // A title that IS the repo's name is not printed twice.
    expect(threadRowTooltip("lodestar", "lodestar")).toBe("lodestar");
  });

  it("the name is the one flexible part: it takes the row, the rest is fixed", () => {
    const html = render({ reply: "Waiting for your reply", unread: 2 });
    expect(html).toContain('class="srow-name"');
    const name = /\.srow-name\s*\{([^}]*)\}/.exec(css)![1];
    expect(name).toMatch(/flex:\s*1\b/);
    expect(name).toMatch(/min-width:\s*0/);
    expect(name).toMatch(/text-overflow:\s*ellipsis/);
    // The repo-suffix slot, the always-reserved menu slot and a second line are gone.
    expect(html).not.toContain("max-width");
    const menu = /\.srow-menu\s*\{([^}]*)\}/.exec(css)![1];
    expect(menu).toMatch(/display:\s*none/);
  });

  it("is 28px tall, a rounded-full pill, 13px at weight 500", () => {
    const row = /\n\s*\.srow\s*\{([^}]*)\}/.exec(css)![1];
    expect(row).toMatch(/height:\s*28px/);
    expect(row).toMatch(/border-radius:\s*999px/);
    expect(row).toMatch(/padding:\s*0 11px/);
    expect(row).toMatch(/font-size:\s*var\(--t-body-size\)/);
    expect(row).toMatch(/font-weight:\s*500/);
  });

  it("the open thread is the filled pill; the others are not", () => {
    const open = render({ active: true });
    const other = render({ active: false });
    expect(open).toContain('class="srow is-on"');
    expect(open).toContain('aria-current="true"');
    expect(other).toContain('class="srow"');
    expect(other).not.toContain("aria-current");
    expect(/\.srow\.is-on\s*\{([^}]*)\}/.exec(css)![1]).toContain("var(--glass-bg-on)");
  });

  it("a thread waiting on the person says reply, in amber; one that is not says nothing", () => {
    const waiting = render({ reply: "2 open questions" });
    expect(waiting).toContain('class="srow-reply" title="2 open questions"');
    expect(visibleText(waiting)).toContain("reply");
    expect(render()).not.toContain("srow-reply");
    expect(/\.srow-reply\s*\{([^}]*)\}/.exec(css)![1]).toContain("var(--tone-amber)");
  });

  it("the unread chip and the boot chip stay; booting takes the place of reply", () => {
    expect(visibleText(render({ unread: 3 }))).toContain("3 ↓");
    const booting = render({ booting: true, reply: "Waiting for your reply" });
    expect(visibleText(booting)).toContain("booting…");
    expect(booting).not.toContain("srow-reply");
  });

  it("holds the menu slot the row was given, and marks the row while its menu is open", () => {
    expect(render()).toContain('id="menu-slot"');
    expect(render({ menuOpen: true })).toContain("srow is-menu");
    expect(css).toMatch(/\.srow\.is-menu \.srow-menu\s*\{\s*display:\s*flex/);
  });

  it("has no type under the 11px floor", () => {
    const rules = css.slice(css.indexOf(".srow {"), css.indexOf("The ✦ page's evidence rows"));
    expect(rules).not.toMatch(/font-size:\s*\d/);
  });
});

describe("what a thread waits on", () => {
  const base = { live: true, status: undefined, openQuestions: 0, unsentDecisions: 0 } as const;

  it("waits when the agent is at a prompt, has open questions, or has unsent decisions", () => {
    expect(threadWaitsOnPerson({ ...base, status: "waiting" })).toBe(true);
    expect(threadWaitsOnPerson({ ...base, openQuestions: 1 })).toBe(true);
    expect(threadWaitsOnPerson({ ...base, unsentDecisions: 2 })).toBe(true);
  });

  it("does not wait while running, idle or done, and a dead row's stale status never counts", () => {
    for (const status of ["running", "idle", "done", "error", "exited"] as const) {
      expect(threadWaitsOnPerson({ ...base, status })).toBe(false);
    }
    expect(threadWaitsOnPerson({ ...base, live: false, status: "waiting" })).toBe(false);
    // The page's own questions are the person's whether or not claude runs.
    expect(threadWaitsOnPerson({ ...base, live: false, openQuestions: 1 })).toBe(true);
  });
});

describe("the side menu", () => {
  it("is 236px wide, Ky's rail", () => {
    expect(SIDE_MENU_WIDTH).toBe(236);
  });

  it("draws a navigation row in the same row style as a thread, the open one filled", () => {
    const home = renderToStaticMarkup(
      createElement(DestRow, { label: "Home", glyph: "⌂", active: true, onClick: () => {} })
    );
    expect(home).toContain('class="srow is-on"');
    expect(home).toContain('class="srow-name"');
    const other = renderToStaticMarkup(
      createElement(DestRow, { label: "Trading", glyph: "▦", active: false, onClick: () => {} })
    );
    expect(other).toContain('class="srow"');
  });
});
