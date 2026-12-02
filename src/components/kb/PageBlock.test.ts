// A page block is a glass card: the card class, radius 10, the title row set
// off by a hairline while the block is open. Fold state and the scroll target
// name (a focus request finds a block by `data-page-block`) stay as they were.

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PageBlock } from "./PageBlock";

const render = (props: Parameters<typeof PageBlock>[0]) => renderToStaticMarkup(createElement(PageBlock, props));

describe("a page block", () => {
  it("is a kcard with radius 10, and no flat panel fill of its own", () => {
    const html = render({ title: "Findings", children: createElement("p", null, "a row") });
    expect(html).toMatch(/<section[^>]*class="kcard"/);
    expect(html).toContain("border-radius:10px");
    expect(html).not.toContain("--bg-panel");
    expect(html).toContain("<h2");
    expect(html).toContain("a row");
  });

  it("keeps its scroll target name", () => {
    const html = render({ title: "Decide", dataPageBlock: "decisions" });
    expect(html).toContain('data-page-block="decisions"');
  });

  it("sets the title row off with a hairline only while open", () => {
    const open = render({ title: "T", fold: { open: true, onToggle: () => {} }, children: createElement("p", null, "body") });
    const folded = render({ title: "T", fold: { open: false, onToggle: () => {} }, children: createElement("p", null, "body") });
    expect(open).toContain("border-bottom:1px solid var(--sheet-border)");
    expect(open).toContain("body");
    expect(open).toContain('aria-expanded="true"');
    expect(folded).not.toContain("border-bottom:1px solid var(--sheet-border)");
    expect(folded).not.toContain("body");
    expect(folded).toContain('aria-expanded="false"');
  });
});
