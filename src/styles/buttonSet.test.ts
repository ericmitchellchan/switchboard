// The button set's stylesheet contract. The components carry no style of their
// own, so a dropped token or a lost focus rule would leave them unstyled with
// every render test still green. It reads global.css (tokens, layer order, the
// reset) and buttons.css (the classes) from disk. Dark only: this app has no
// light theme.
import { describe, expect, it } from "vitest";
// @ts-expect-error — no @types/node in the frontend tsconfig; vitest's node
// runtime provides the real module (typeScale.test.ts's convention).
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const fs = require("fs") as { readFileSync: (p: string, enc: string) => string };
const path = require("path") as { join: (...p: string[]) => string };
const root = (globalThis as unknown as { process: { cwd(): string } }).process.cwd();
const read = (rel: string) => fs.readFileSync(path.join(root, rel), "utf8");

const global = read("src/styles/global.css");
const css = read("src/styles/buttons.css");

/** The custom properties declared in the `:root` block of global.css. */
function rootTokens(): Record<string, string> {
  const start = global.indexOf(":root {");
  if (start < 0) throw new Error('global.css has no ":root {" block');
  const body = global.slice(start, global.indexOf("\n}", start));
  const out: Record<string, string> = {};
  for (const m of body.matchAll(/(--[\w-]+):\s*([^;]+);/g)) out[m[1]] = m[2].trim().toLowerCase();
  return out;
}

const dark = rootTokens();

describe("button set tokens", () => {
  it("defines one blue accent, the same under its old name and its new one", () => {
    expect(dark["--acc"]).toBe("#0a84ff");
    expect(dark["--on-acc"]).toBe("#ffffff");
    expect(dark["--accent"]).toBe(dark["--acc"]);
    expect(dark["--accent-dim"]).toBe("#1f4a7a");
  });

  it("keeps green for meanings: --accent-green is still the mint, never the accent", () => {
    expect(dark["--accent-green"]).toBe("#7dd3a8");
    expect(dark["--accent"]).not.toBe(dark["--accent-green"]);
  });

  it("defines every glass token", () => {
    for (const name of [
      "--glass-bg",
      "--glass-bg-hover",
      "--glass-bg-on",
      "--glass-border",
      "--glass-border-on",
      "--glass-hi",
      "--glass-shadow",
      "--glass-pop-bg",
    ]) {
      expect(dark[name], name).toBeTruthy();
    }
  });

  it("defines the sheet tokens", () => {
    for (const name of ["--sheet", "--sheet-border", "--sheet-shadow"]) expect(dark[name], name).toBeTruthy();
  });

  it("has no light theme", () => {
    expect(global).not.toContain("data-theme");
  });
});

describe("layers", () => {
  it("fixes the layer order in the first rule of global.css", () => {
    const withoutComments = global.replace(/\/\*[\s\S]*?\*\//g, "").trimStart();
    expect(withoutComments.startsWith("@layer theme, base, components, utilities;")).toBe(true);
  });

  it("keeps the universal reset in @layer base, never unlayered", () => {
    expect(global).toMatch(/@layer base \{\s*\*\s*\{[^}]*margin: 0;[^}]*padding: 0;[^}]*\}\s*\}/);
    expect(global).not.toMatch(/\n\*\s*\{/);
  });

  it("puts every rule of buttons.css inside @layer components", () => {
    const start = css.indexOf("@layer components {");
    expect(start).toBeGreaterThanOrEqual(0);
    // Everything before the layer is a comment, and the layer runs to the end.
    expect(css.slice(0, start).replace(/\/\*[\s\S]*?\*\//g, "").trim()).toBe("");
    expect(css.trimEnd().endsWith("}")).toBe(true);
    expect(css.replace(/\/\*[\s\S]*?\*\//g, "").match(/@layer /g)).toHaveLength(1);
  });

  it("loads every layered sheet from main.tsx, after global.css, never from a component", () => {
    // A component's stylesheet evaluates before global.css (App is imported
    // first), so its `@layer components` would be declared ahead of `base` and
    // the reset would zero its paddings: a bar whose input sits on the edge.
    const main = read("src/main.tsx");
    const at = (needle: string) => main.indexOf(`import "${needle}"`);
    expect(at("./styles/global.css")).toBeGreaterThan(-1);
    expect(at("./styles/composer.css")).toBeGreaterThan(at("./styles/global.css"));
    expect(read("src/components/ComposerBar.tsx")).not.toMatch(/import "[^"]*\.css"/);
  });
});

describe("what buttons.css reads", () => {
  it("uses only tokens global.css defines, none of Ky's names that differ here", () => {
    const used = new Set([...css.matchAll(/var\((--[\w-]+)\)/g)].map((m) => m[1]!));
    expect(used.size).toBeGreaterThan(10);
    for (const name of used) expect(dark[name], name).toBeTruthy();
    for (const ky of ["--txt", "--txt-dim", "--txt-faint", "--bg", "--sans", "--text-dim", "--text-faint"]) {
      expect(used.has(ky), ky).toBe(false);
    }
  });

  it("sets no hand-made size: type reads the scale, and nothing is under 11px", () => {
    const sizes = [...css.matchAll(/font-size:\s*([^;]+);/g)].map((m) => m[1]!.trim());
    for (const s of sizes) expect(s === "0" || /^var\(--t-[a-z-]+-size\)$/.test(s), s).toBe(true);
  });
});

describe("sheet classes", () => {
  const rule = (sel: string) => new RegExp(`\\n  ${sel.replace(/[.]/g, "\\.")} \\{([^}]*)\\}`).exec(css)![1]!;

  it("gives a sheet a 14px radius, a 1px sheet border and an inset highlight", () => {
    const r = rule(".ksheet");
    expect(r).toContain("border: 1px solid var(--sheet-border)");
    expect(r).toContain("border-radius: 14px");
    expect(r).toContain("inset 0 1px 0 var(--glass-hi)");
  });

  it("keeps a plain sheet nearly opaque", () => {
    expect(rule(".ksheet")).toContain("color-mix(in srgb, var(--bg-primary) 78%, transparent)");
  });

  it("makes no sheet a stacking context or the containing block of fixed menus", () => {
    for (const r of [rule(".ksheet"), rule(".ksheet-glass")]) {
      for (const prop of ["backdrop-filter", "isolation", "z-index", "filter:", "transform", "will-change", "position", "opacity", "contain"]) {
        expect(r, prop).not.toContain(prop);
      }
    }
    expect(rule(".ksheet-glass")).toContain("background: var(--sheet)");
    expect(css).not.toMatch(/\.ksheet[\w-]*::(before|after)/);
  });

  it("makes a card a lighter tint of the sheet", () => {
    const r = rule(".kcard");
    expect(r).toContain("background: var(--glass-bg)");
    expect(r).toContain("border: 1px solid var(--sheet-border)");
  });
});

describe("tab classes", () => {
  it("makes separate tabs: a 9px rounded top, a 190px width cap, a row that scrolls sideways", () => {
    const tab = /\n  \.ktab \{([^}]*)\}/.exec(css)![1]!;
    expect(tab).toContain("border-radius: 9px 9px 0 0");
    expect(tab).toContain("max-width: 190px");
    const row = /\n  \.ktabs \{([^}]*)\}/.exec(css)![1]!;
    expect(row).toContain("overflow-x: auto");
    expect(row).not.toContain("border-radius: 999px");
    expect(css).toMatch(/\.ktab\.is-on \{ background: var\(--glass-bg-on\); border-color: var\(--glass-border\)/);
    expect(css).toMatch(/\.ktab:hover \{ background: var\(--glass-bg-hover\)/);
  });

  it("makes a segmented switch a rounded-full capsule on the glass fill, 26px items, the chosen one on", () => {
    const seg = /\n  \.kseg \{([^}]*)\}/.exec(css)![1]!;
    expect(seg).toContain("border-radius: 999px");
    expect(seg).toContain("background: var(--glass-bg)");
    expect(/\n  \.kseg-item \{([^}]*)\}/.exec(css)![1]!).toContain("height: 26px");
    expect(css).toMatch(/\.kseg-item\.is-on \{ background: var\(--glass-bg-on\)/);
  });

  it("fades only the edge named by data-fade, never a row that fits", () => {
    expect(css).toMatch(/\.ktabs\[data-fade="right"\] \{[^}]*mask-image: linear-gradient\(90deg, #000 calc\(100% - 28px\), transparent\)/);
    expect(css).toMatch(/\.ktabs\[data-fade="left"\] \{[^}]*mask-image: linear-gradient\(90deg, transparent, #000 28px\)/);
    expect(css).toMatch(/\.ktabs\[data-fade="both"\] \{/);
    expect(css).not.toMatch(/\.ktabs \{[^}]*mask-image/);
  });
});

describe("button set classes", () => {
  it("shows one focus ring on every button and switch", () => {
    expect(css).toMatch(
      /\.kbtn:focus-visible,\s*\.kswitch:focus-visible\s*\{\s*outline: 2px solid var\(--text-primary\);\s*outline-offset: 2px;/,
    );
    // one ring for the set: the other focus rules (tab, segment) match it
    expect(css.match(/outline: 2px solid var\(--text-primary\); outline-offset: 2px;/g)).toHaveLength(2);
    expect(css.match(/outline:/g)).toHaveLength(3);
  });

  it("declares each class the components use", () => {
    for (const cls of [".kbtn", ".kbtn-main", ".kbtn-standard", ".kbtn-quiet", ".kbtn-icon", ".kbtn-lg", ".kbtn-sm", ".kbtn-status", ".kgroup", ".kgroup-sep", ".kgroup-step", ".kpop", ".kswitch", ".kdot", ".kdot-faint"]) {
      expect(css, cls).toContain(`${cls} {`);
    }
    expect(css).toContain(".kbtn-spin .kicon {");
  });

  it("scopes the icon size to a button, so the shell's own icons keep their size", () => {
    expect(css).toMatch(/\n  \.kbtn \.kicon \{ width: 15px; height: 15px;/);
    expect(css).not.toMatch(/\n  \.kicon \{/);
    expect(css).toContain(".kicon-chevron-down");
    expect(css).not.toContain("chevronDown");
  });

  it("keeps a disabled button hoverable so its tooltip shows, without the hover fill", () => {
    expect(css).toMatch(/\.kbtn:disabled \{ opacity: 0\.4; cursor: default; \}/);
    expect(css).toMatch(/\.kswitch:disabled \{ opacity: 0\.4; cursor: default; \}/);
    expect(css).not.toMatch(/\.(kbtn|kswitch)[^{]*:disabled[^}]*pointer-events: none/);
    for (const sel of [".kbtn-main", ".kbtn-standard", ".kbtn-quiet", ".kbtn-icon", ".kgroup .kbtn:not(.kbtn-main)"]) {
      const hovers = css.split("\n").filter((l) => l.trim().startsWith(`${sel}:hover`));
      expect(hovers.length, sel).toBeGreaterThan(0);
      for (const l of hovers) expect(l, l).toContain(":hover:not(:disabled)");
    }
  });

  it("stops the refresh spin under reduced motion", () => {
    expect(css).toMatch(/prefers-reduced-motion: reduce\) \{\s*\.kbtn-spin \.kicon \{ animation: none; \}/);
  });

  it("makes a capsule inside a capsule one capsule: the inner one drops its shape and its blur", () => {
    const inner = /\n  \.kgroup > \.kgroup \{([^}]*)\}/.exec(css)![1]!;
    expect(inner).toContain("backdrop-filter: none");
    expect(inner).toContain("-webkit-backdrop-filter: none");
    expect(inner).toContain("background: transparent");
  });

  it("blurs only the capsule and the popover", () => {
    const blurred = [...css.matchAll(/\n  ([.\w-]+) \{[^}]*\n    backdrop-filter: blur/g)].map((m) => m[1]);
    expect(blurred).toEqual([".kgroup", ".kpop"]);
  });

  it("lights a button for pressed, expanded and current alike", () => {
    for (const kind of [".kbtn-standard", ".kbtn-quiet", ".kbtn-icon"]) {
      for (const state of ['[aria-pressed="true"]', '[aria-expanded="true"]', "[aria-current]"]) {
        expect(css, `${kind}${state}`).toContain(`${kind}${state}`);
      }
    }
  });

  it("has a danger tone that replaces the accent on a main button", () => {
    const rule = /\n  \.kbtn-main\.kbtn-danger \{([^}]*)\}/.exec(css)![1]!;
    expect(rule).toContain("var(--tone-rose)");
    expect(rule).not.toContain("var(--acc)");
  });

  // A blurred element becomes the box that `position: fixed` descendants are
  // placed in, so a popover rendered inside a capsule lands against the
  // capsule and is clipped by its toolbar. Popovers opened from a capsule
  // render on the body.
  it("keeps the finding card out of the capsule it is opened from", () => {
    const src = read("src/components/views/FindingAction.tsx");
    expect(src).toContain("createPortal(");
    expect(src).toContain("document.body");
  });
});
