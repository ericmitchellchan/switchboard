// The chat bar's first-paint truths, rendered with react-dom/server (no DOM in
// this suite, so effects do not run): a tall multi-line input; one row under it
// with attach, the Chat / Terminal switch and Hide; no floating chat pill left
// in the chat pane; the switch says which view is on.

import { describe, it, expect } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
// @ts-expect-error — no @types/node in the frontend tsconfig; vitest's node
// runtime provides the real module (typeScale.test.ts's convention).
import { createRequire } from "node:module";
import * as ChatPaneModule from "../components/ChatPane";
import {
  COMPOSER_PLACEHOLDER,
  ComposerBar,
  ViewSwitch,
  composerInputHeight,
  type ComposerBarProps,
  type ComposerView,
} from "../components/ComposerBar";

const require = createRequire(import.meta.url);
const fs = require("fs") as { readFileSync: (p: string, enc: string) => string };
const path = require("path") as { join: (...p: string[]) => string };
const root = (globalThis as unknown as { process: { cwd(): string } }).process.cwd();
const read = (rel: string) => fs.readFileSync(path.join(root, rel), "utf8");

const bar = (over: Partial<ComposerBarProps> = {}) =>
  renderToStaticMarkup(
    createElement(ComposerBar, {
      sessionId: "s1",
      value: "",
      error: null,
      attachments: [],
      view: "terminal",
      onViewChange: () => {},
      onChange: () => {},
      ...over,
    }),
  );

describe("the chat bar", () => {
  it("draws a multi-line input that the composer's routing can find", () => {
    const html = bar();
    expect(html).toContain("<textarea");
    expect(html).toContain('rows="2"');
    expect(html).toContain('class="kcomposer-input"');
    expect(html).toContain('data-composer-session="s1"');
  });

  it("puts the key hints in the placeholder and none beside the input", () => {
    const html = bar();
    expect(COMPOSER_PLACEHOLDER).toBe("Ask anything… (↵ to send · ⇧↵ for newline)");
    expect(html).toContain(`placeholder="${COMPOSER_PLACEHOLDER}"`);
    expect(html).not.toContain("^C · Esc");
    expect(html).not.toContain("Hide composer");
  });

  it("draws one row under the input: attach, the view switch, Hide", () => {
    const html = bar();
    const row = html.slice(html.indexOf('class="kcomposer-row"'));
    const attach = row.indexOf('aria-label="Attach a file"');
    const chat = row.indexOf(">Chat<");
    const terminal = row.indexOf(">Terminal<");
    const hide = row.indexOf(">Hide<");
    expect(attach).toBeGreaterThan(-1);
    expect(chat).toBeGreaterThan(attach);
    expect(terminal).toBeGreaterThan(chat);
    expect(hide).toBeGreaterThan(terminal);
    // below the textarea, not beside it
    expect(html.indexOf("</textarea>")).toBeLessThan(html.indexOf('class="kcomposer-row"'));
  });

  it("has no Raw button, no screenshot button and no bare close mark", () => {
    const html = bar();
    expect(html).not.toContain(">Raw<");
    expect(html).not.toContain("Screenshot");
    expect(html).not.toContain('aria-label="Hide');
    expect(html).not.toContain("×");
  });

  it("leaves the switch out where the thread has no chat to switch to", () => {
    const html = bar({ view: undefined, onViewChange: undefined });
    expect(html).toContain("Attach a file");
    expect(html).toContain(">Hide<");
    expect(html).not.toContain(">Chat<");
    expect(html).not.toContain(">Terminal<");
  });

  it("says what went wrong in the row, in the error tone", () => {
    const html = bar({ error: "Send failed — your text is still here." });
    expect(html).toContain("kcomposer-note is-error");
    expect(html).toContain("Send failed");
  });

  it("shows a chip per attachment, above the input", () => {
    const html = bar({ attachments: [{ path: "C:/a/spec.pdf", name: "spec.pdf", size: 2048 }] });
    expect(html).toContain("spec.pdf");
    expect(html.indexOf("kcomposer-chips")).toBeLessThan(html.indexOf("<textarea"));
  });

  it("marks the bar while a file is dragged over it", () => {
    expect(bar({ isOver: true })).toContain('class="kcomposer is-over"');
    expect(bar()).toContain('class="kcomposer"');
  });
});

describe("the Chat / Terminal switch", () => {
  const sw = (view: ComposerView) => renderToStaticMarkup(createElement(ViewSwitch, { view, onChange: () => {} }));
  const pressedOf = (html: string, label: string) =>
    new RegExp(`aria-pressed="(true|false)"[^>]*>${label}<`).exec(html)?.[1];

  it("reports the chat view as on", () => {
    const html = sw("chat");
    expect(pressedOf(html, "Chat")).toBe("true");
    expect(pressedOf(html, "Terminal")).toBe("false");
  });

  it("reports the terminal view as on", () => {
    const html = sw("terminal");
    expect(pressedOf(html, "Chat")).toBe("false");
    expect(pressedOf(html, "Terminal")).toBe("true");
  });

  it("is a labelled group of two buttons from the set", () => {
    const html = sw("chat");
    expect(html).toContain('role="group"');
    expect(html).toContain('aria-label="View"');
    expect((html.match(/class="kbtn kbtn-quiet/g) ?? []).length).toBe(2);
  });
});

describe("the chat pane", () => {
  it("no longer draws a floating chat or terminal pill", () => {
    expect("ChatChip" in ChatPaneModule).toBe(false);
    const src = read("src/components/ChatPane.tsx");
    expect(src).not.toMatch(/kgroup-sm absolute/);
    expect(src).not.toMatch(/ButtonGroup/);
    // the switch now lives in the composer
    expect(read("src/components/TerminalPane.tsx")).not.toContain("ChatChip");
  });
});

describe("the input's height", () => {
  it("is at least 58px, however short the text", () => {
    expect(composerInputHeight(30, 1000)).toEqual({ height: 58, scroll: false });
    expect(composerInputHeight(58, 1000)).toEqual({ height: 58, scroll: false });
  });

  it("grows with the text", () => {
    expect(composerInputHeight(120, 1000)).toEqual({ height: 120, scroll: false });
  });

  it("stops at the cap and scrolls from there", () => {
    expect(composerInputHeight(900, 1000)).toEqual({ height: 200, scroll: true });
  });

  it("caps at 40% of a short window, never below the floor", () => {
    expect(composerInputHeight(900, 400)).toEqual({ height: 160, scroll: true });
    expect(composerInputHeight(900, 100)).toEqual({ height: 58, scroll: true });
  });
});
