// The button set's components. This repo's tests run in node (no DOM, no
// testing library), so they read what static markup shows: classes per kind and
// size, aria attributes, the icon button's required label, disabled, the
// stepper's text, the switch's role and state. What an interaction needs a DOM
// for (a click firing a handler, focus) is covered where a component is a plain
// function returning an element: its handler is read off the returned tree.

import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
  Button,
  ButtonGroup,
  GroupSeparator,
  IconButton,
  RefreshButton,
  Stepper,
  Switch,
} from "./Buttons";
import { Icon, type IconName } from "./icons";

const noop = () => {};
const html = (el: ReactElement) => renderToStaticMarkup(el);
/** The class attribute of the first element with the given tag. */
const classOf = (markup: string, tag = "button") =>
  new RegExp(`<${tag}[^>]*?class="([^"]*)"`).exec(markup)?.[1] ?? "";

describe("Icon", () => {
  const names: IconName[] = ["chevron-left", "chevron-right", "chevron-down", "ellipsis", "refresh", "trash"];

  it("emits the kicon classes the stylesheet targets, and still draws a hidden svg", () => {
    for (const name of names) {
      const out = html(createElement(Icon, { name }));
      expect(out, name).toContain(`class="kicon kicon-${name}"`);
      expect(out, name).toContain('aria-hidden="true"');
      expect(out, name).toContain('stroke="currentColor"');
    }
  });

  it("appends a layout class after the kicon classes, and keeps its own size", () => {
    const out = html(createElement(Icon, { name: "refresh", className: "ml-auto", size: 15 }));
    expect(out).toContain('class="kicon kicon-refresh ml-auto"');
    expect(out).toContain('width="15"');
  });
});

describe("Button", () => {
  it("draws its label in each kind and size", () => {
    const main = html(createElement(Button, { kind: "main", onClick: noop, children: "Send" }));
    const standard = html(createElement(Button, { kind: "standard", size: "lg", onClick: noop, children: "Organize" }));
    const quiet = html(createElement(Button, { kind: "quiet", size: "sm", onClick: noop, children: "Change" }));
    expect(main).toContain(">Send</button>");
    expect(classOf(main)).toBe("kbtn kbtn-main");
    expect(classOf(standard)).toBe("kbtn kbtn-standard kbtn-lg");
    expect(classOf(quiet)).toBe("kbtn kbtn-quiet kbtn-sm");
  });

  it("sets aria-pressed only when pressed is given", () => {
    const on = html(createElement(Button, { kind: "standard", pressed: true, children: "On" }));
    const off = html(createElement(Button, { kind: "standard", pressed: false, children: "Off" }));
    const plain = html(createElement(Button, { kind: "standard", children: "Plain" }));
    expect(on).toContain('aria-pressed="true"');
    expect(off).toContain('aria-pressed="false"');
    expect(plain).not.toContain("aria-pressed");
  });

  it("defaults type to button, can be disabled, and passes data and aria attributes through", () => {
    // A data-* attribute is not a declared prop, so it goes in through a spread,
    // the way JSX lets it through.
    const data = { "data-id": "x" };
    const out = html(
      createElement(Button, {
        kind: "quiet",
        disabled: true,
        ...data,
        "aria-describedby": "d",
        className: "ml-auto",
        children: "Hi",
      }),
    );
    expect(out).toContain('type="button"');
    expect(out).toContain('disabled=""');
    expect(out).toContain('data-id="x"');
    expect(out).toContain('aria-describedby="d"');
    expect(classOf(out)).toBe("kbtn kbtn-quiet ml-auto");
  });

  it("takes a submit type", () => {
    expect(html(createElement(Button, { kind: "main", type: "submit", children: "Save" }))).toContain('type="submit"');
  });

  it("does not accept a style prop: the type refuses it", () => {
    // The check is the compiler's: the line below is an error without the
    // directive, and `pnpm build` fails on an unused directive.
    // @ts-expect-error style is not an accepted prop of the set
    const props: Parameters<typeof Button>[0] = { kind: "main", style: { color: "red" }, children: "x" };
    expect(props.kind).toBe("main");
  });
});

describe("IconButton", () => {
  it("exposes its label as the accessible name and the tooltip, and draws the icon at 15px", () => {
    const out = html(createElement(IconButton, { icon: "ellipsis", label: "More", onClick: noop }));
    expect(out).toContain('aria-label="More"');
    expect(out).toContain('title="More"');
    expect(classOf(out)).toBe("kbtn kbtn-icon");
    expect(out).toContain('class="kicon kicon-ellipsis"');
    expect(out).toContain('width="15"');
  });

  it("draws custom children when there is no icon", () => {
    const out = html(createElement(IconButton, { label: "Custom" }, createElement("span", null, "glyph")));
    expect(out).toContain("<span>glyph</span>");
    expect(out).not.toContain("<svg");
  });

  it("takes size and pressed, and can be disabled", () => {
    const sm = html(createElement(IconButton, { icon: "trash", label: "Remove", size: "sm" }));
    const lg = html(createElement(IconButton, { icon: "trash", label: "Remove", size: "lg", pressed: true }));
    const off = html(createElement(IconButton, { icon: "trash", label: "Remove", disabled: true }));
    expect(classOf(sm)).toBe("kbtn kbtn-icon kbtn-sm");
    expect(classOf(lg)).toBe("kbtn kbtn-icon kbtn-lg");
    expect(lg).toContain('aria-pressed="true"');
    expect(off).toContain('disabled=""');
  });
});

describe("ButtonGroup", () => {
  it("is a labelled group that draws its buttons and the separator", () => {
    const out = html(
      createElement(ButtonGroup, {
        "aria-label": "Pane actions",
        children: [
          createElement(IconButton, { key: "a", icon: "refresh", label: "Reload" }),
          createElement(GroupSeparator, { key: "b" }),
          createElement(IconButton, { key: "c", icon: "trash", label: "Remove" }),
        ],
      }),
    );
    expect(out).toContain('role="group"');
    expect(out).toContain('aria-label="Pane actions"');
    expect(classOf(out, "div")).toBe("kgroup");
    expect(out.match(/<button/g)).toHaveLength(2);
    expect(out).toContain('class="kgroup-sep"');
    expect(out).toContain('role="separator"');
  });

  it("adds a layout class beside kgroup", () => {
    expect(classOf(html(createElement(ButtonGroup, { className: "ml-auto", children: null })), "div")).toBe("kgroup ml-auto");
  });
});

describe("Stepper", () => {
  it("shows 'n of count' with previous and next buttons using the default labels", () => {
    const out = html(createElement(Stepper, { index: 1, count: 5, onPrev: noop, onNext: noop }));
    expect(out).toContain(">2 of 5</span>");
    expect(out).toContain('aria-label="Previous"');
    expect(out).toContain('aria-label="Next"');
    expect(out).toContain("kicon-chevron-left");
    expect(out).toContain("kicon-chevron-right");
    expect(out).not.toContain('disabled=""');
  });

  it("uses custom labels, and disables both buttons at one item", () => {
    const out = html(
      createElement(Stepper, { index: 0, count: 1, onPrev: noop, onNext: noop, prevLabel: "Older", nextLabel: "Newer" }),
    );
    expect(out).toContain(">1 of 1</span>");
    expect(out).toContain('aria-label="Older"');
    expect(out).toContain('aria-label="Newer"');
    expect(out.match(/disabled=""/g)).toHaveLength(2);
  });
});

describe("RefreshButton", () => {
  it("live: accent dot, default tooltip, no spin", () => {
    const out = html(createElement(RefreshButton, { state: "live", onClick: noop }));
    expect(out).toContain('aria-label="Up to date. Click to reload."');
    expect(out).toContain('class="kdot"');
    expect(out).not.toContain("kdot-faint");
    expect(classOf(out)).toBe("kbtn kbtn-icon kbtn-status");
    expect(out).toContain('data-state="live"');
    expect(out).not.toContain("aria-disabled");
  });

  it("loading: spin class, 'Reloading' tooltip, no dot, stays focusable but says it is disabled", () => {
    const out = html(createElement(RefreshButton, { state: "loading", onClick: noop }));
    expect(classOf(out)).toBe("kbtn kbtn-icon kbtn-status kbtn-spin");
    expect(out).toContain('aria-label="Reloading"');
    expect(out).toContain('aria-busy="true"');
    expect(out).toContain('aria-disabled="true"');
    expect(out).not.toContain('disabled=""');
    expect(out).not.toContain("kdot");
  });

  it("loading: the click handler is dropped, live and paused keep it", () => {
    const onClick = vi.fn();
    const handler = (state: "live" | "loading" | "paused") =>
      (RefreshButton({ state, onClick }) as ReactElement<{ onClick?: () => void }>).props.onClick;
    expect(handler("loading")).toBeUndefined();
    handler("live")?.();
    handler("paused")?.();
    expect(onClick).toHaveBeenCalledTimes(2);
  });

  it("paused: faint dot and its tooltip", () => {
    const out = html(createElement(RefreshButton, { state: "paused", onClick: noop }));
    expect(out).toContain('aria-label="Paused. Click to reload."');
    expect(out).toContain('class="kdot kdot-faint"');
  });

  it("takes a custom label", () => {
    const out = html(createElement(RefreshButton, { state: "live", label: "Reload the file", onClick: noop }));
    expect(out).toContain('aria-label="Reload the file"');
    expect(out).toContain('title="Reload the file"');
  });
});

describe("Switch", () => {
  it("is a switch named by its label and reports aria-checked", () => {
    const off = html(createElement(Switch, { checked: false, onChange: noop, label: "Show on page" }));
    const on = html(createElement(Switch, { checked: true, onChange: noop, label: "Show on page" }));
    expect(off).toContain('role="switch"');
    expect(off).toContain('aria-label="Show on page"');
    expect(off).toContain('aria-checked="false"');
    expect(on).toContain('aria-checked="true"');
    expect(classOf(on)).toBe("kswitch");
  });

  it("toggles through onChange, and renders disabled", () => {
    const onChange = vi.fn();
    const click = (checked: boolean) =>
      (Switch({ checked, onChange, label: "x" }) as ReactElement<{ onClick: () => void }>).props.onClick();
    click(false);
    expect(onChange).toHaveBeenLastCalledWith(true);
    click(true);
    expect(onChange).toHaveBeenLastCalledWith(false);
    expect(html(createElement(Switch, { checked: false, onChange, label: "Locked", disabled: true }))).toContain(
      'disabled=""',
    );
  });
});

describe("danger, and the states that are not toggles", () => {
  it("marks a destructive button, and only when asked", () => {
    const plain = html(createElement(Button, { kind: "main", onClick: noop, children: "Close" }));
    const danger = html(
      createElement(Button, { kind: "main", danger: true, onClick: noop, children: "Close" }),
    );
    expect(classOf(plain)).not.toContain("kbtn-danger");
    expect(classOf(danger)).toContain("kbtn-main");
    expect(classOf(danger)).toContain("kbtn-danger");
  });

  it("lets a caller say expanded or current without claiming to be a toggle", () => {
    const trigger = html(
      createElement(Button, {
        kind: "standard",
        "aria-expanded": true,
        onClick: noop,
        children: "To-dos",
      }),
    );
    expect(trigger).toContain('aria-expanded="true"');
    expect(trigger).not.toContain("aria-pressed");
    const crumb = html(
      createElement(Button, {
        kind: "quiet",
        "aria-current": "page",
        onClick: noop,
        children: "Here",
      }),
    );
    expect(crumb).toContain('aria-current="page"');
    expect(crumb).not.toContain("aria-pressed");
  });

  it("does not wipe a caller's own aria-pressed", () => {
    const out = html(
      createElement(Button, { kind: "quiet", "aria-pressed": true, onClick: noop, children: "Pin" }),
    );
    expect(out).toContain('aria-pressed="true"');
  });
});
