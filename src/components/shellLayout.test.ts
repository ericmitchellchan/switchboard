// The window's layout: a wash behind, and the side menu, the thread and the
// panel as separate rounded sheets 8px apart, with the wordmark at the top of
// the side menu and the top bar over the content column only. The first-paint
// truths of the pieces that render without a store are static renders; the
// rest (App's shell, the sheet rules) are read from source, because App needs
// the desktop shell to mount.

import { describe, it, expect } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
// @ts-expect-error — no @types/node in the frontend tsconfig; vitest's node
// runtime provides the real module (typeScale.test.ts's convention).
import { createRequire } from "node:module";
import { WaitingBadge } from "./TabBar";
import { DIVIDER_MARGIN, DIVIDER_WIDTH, PANEL_SEAM, SHEET_BORDER, SHELL_GAP } from "../lib/panelStore";

const require = createRequire(import.meta.url);
const fs = require("fs") as { readFileSync: (p: string, enc: string) => string };
const path = require("path") as { join: (...p: string[]) => string };
const root = (globalThis as unknown as { process: { cwd(): string } }).process.cwd();
const read = (rel: string) => fs.readFileSync(path.join(root, rel), "utf8");

const css = read("src/styles/global.css");
const app = read("src/App.tsx");
const sideMenu = read("src/components/SideMenu.tsx");
const topBar = read("src/components/TabBar.tsx");
const panel = read("src/components/ArtifactPanel.tsx");

describe("the wash", () => {
  it("is a soft grey light with no blue, declared once as a token", () => {
    const decl = /--wash:\s*([^;]+);/.exec(css);
    expect(decl).not.toBeNull();
    expect(decl![1]).toContain("radial-gradient");
    expect(css.match(/--wash:/g)).toHaveLength(1);
  });

  it("is the window's background: the shell root reads it", () => {
    expect(app).toMatch(/background:\s*"var\(--wash\)"/);
    // The old flat fill is gone from the shell root.
    const rootDiv = app.slice(app.lastIndexOf('height: "100vh"'), app.lastIndexOf('height: "100vh"') + 400);
    expect(rootDiv).not.toContain('backgroundColor: "var(--bg-primary)"');
  });
});

describe("the sheets", () => {
  it("the side menu is a sheet, 236px, with no margin of its own (the shell row spaces it)", () => {
    expect(sideMenu).toContain('className="ksheet ksheet-glass"');
    expect(sideMenu).toMatch(/SIDE_MENU_WIDTH = 236/);
    expect(sideMenu).not.toMatch(/margin:\s*"8px 0 8px 8px"/);
  });

  it("the shell row puts 8px around and between its parts", () => {
    expect(app).toMatch(/padding: 8, gap: 8/);
  });

  it("the thread is one sheet and the panel another, 8px apart", () => {
    expect(app).toContain('className="shell-ws"');
    expect(app).toMatch(/<div className="ksheet" style=\{\{ flex: 1, minWidth: 0, display: "flex" \}\}>/);
    // The panel carries its own sheet look: the shell styles nothing of it from outside.
    expect(panel).toContain('className="ksheet ksheet-glass"');
    expect(css).not.toContain("[aria-label=");
    expect(css).not.toContain("[style*=");
    expect(css).not.toContain("[aria-hidden");
    // The divider sits inside the gap: 4px of hit area, margins that net the 8px.
    expect(panel).toContain('"panel-divider is-dragging"');
    expect(DIVIDER_WIDTH).toBe(4);
    expect(SHELL_GAP).toBe(8);
    expect(DIVIDER_MARGIN).toBe(-6);
    expect(PANEL_SEAM).toBe(SHELL_GAP);
    expect(panel).toContain("DIVIDER_MARGIN");
    expect(app).toContain("gap: SHELL_GAP");
  });

  it("the sheet border the width rules count is the one the stylesheet draws", () => {
    const sheet = /\.ksheet\s*\{[^}]*?border:\s*(\d+)px solid/.exec(read("src/styles/buttons.css"));
    expect(sheet).not.toBeNull();
    expect(Number(sheet![1])).toBe(SHEET_BORDER);
  });

  it("every other screen is one sheet, like Ky's content area", () => {
    for (const screen of ["home", "kb", "explorer", "threads", "lane", "project"]) {
      expect(app).toMatch(
        new RegExp(`className="ksheet"\\s+style=\\{\\{\\s+display: route\\.screen === "${screen}" \\? "flex" : "none"`)
      );
    }
  });
});

describe("the top of the window", () => {
  it("the wordmark is at the top of the side menu, above Home", () => {
    const wordmark = sideMenu.indexOf("SWITCHBOARD");
    const home = sideMenu.indexOf('label="Home"');
    expect(wordmark).toBeGreaterThan(-1);
    expect(wordmark).toBeLessThan(home);
    expect(sideMenu).toContain("Hide the side menu (Ctrl+Shift+B)");
  });

  it("the waiting count sits beside Home", () => {
    const home = sideMenu.indexOf('label="Home"');
    const badge = sideMenu.indexOf("<WaitingBadge", home);
    expect(badge).toBeGreaterThan(home);
    expect(badge - home).toBeLessThan(300);
    const html = renderToStaticMarkup(createElement(WaitingBadge, { count: 3 }));
    expect(html).toContain(">3<");
    expect(html).toContain("3 threads waiting on you");
  });

  it("the top bar spans the content column only: it has no wordmark cell, fill or rule of its own", () => {
    // Drawn only while the menu is hidden.
    expect(topBar).toMatch(/\{!sideMenuVisible && \(/);
    const body = topBar.slice(topBar.indexOf("export function TopBar"), topBar.indexOf("export function WaitingBadge"));
    expect(body).not.toContain("borderBottom");
    expect(body).not.toContain("borderRight");
    expect(body).not.toContain("--bg-secondary");
  });

  it("App mounts the top bar inside the content column, after the side menu", () => {
    const menu = app.indexOf("<SideMenu");
    const bar = app.indexOf("<TopBar");
    expect(menu).toBeGreaterThan(-1);
    expect(bar).toBeGreaterThan(menu);
    expect(app).toContain("waitingCount={waitingCount}");
  });
});
