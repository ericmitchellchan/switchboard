// The gallery draws every kind, size and state of the set. Static markup, as in
// Buttons.test.ts: this repo's tests run in node, so the demo stepper's click
// (which needs a DOM) is not exercised here.

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ButtonGallery } from "./ButtonGallery";

const out = renderToStaticMarkup(createElement(ButtonGallery));

describe("ButtonGallery", () => {
  it("draws every kind, in each state", () => {
    expect(out).toContain(">Send 2 Answers</button>");
    expect(out).toContain('class="kbtn kbtn-main kbtn-lg"');
    expect(out).toContain('class="kbtn kbtn-standard">Organize');
    expect(out).toContain('class="kbtn kbtn-quiet">Change');
    expect(out).toContain('aria-pressed="true"');
    expect(out).toContain('disabled=""');
    expect(out).toContain("kbtn-sm");
  });

  it("draws an icon button for each named icon, with its label", () => {
    expect(out).toContain('aria-label="refresh"');
    expect(out).toContain('aria-label="chevron-down"');
    expect(out).toContain('aria-label="trash, small"');
    expect(out).toContain('aria-label="trash, large"');
  });

  it("draws the group, the stepper, the three refresh states and the popover", () => {
    expect(out).toContain('aria-label="Pane actions"');
    expect(out).toContain(">2 of 5</span>");
    expect(out).toContain(">1 of 1</span>");
    expect(out).toContain('aria-label="Up to date. Click to reload."');
    expect(out).toContain('aria-label="Reloading"');
    expect(out).toContain('aria-label="Paused. Click to reload."');
    expect(out).toContain('class="kpop"');
    expect(out).toContain('role="switch"');
    expect(out).toContain('aria-label="Show on page"');
  });

  it("draws the segments, the tabs and a card", () => {
    expect(out).toContain("kseg-item is-on");
    expect(out).toContain("ktab is-on");
    expect(out).toContain('class="kcard"');
  });
});
