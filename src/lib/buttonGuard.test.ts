// THE BUTTON GUARD. Every button in the shell comes from the one set in
// `components/Buttons.tsx`; a hand-made one is how the same button came to be
// drawn forty ways. Same style as typeScale.test.ts: it reads source files as
// text. Three checks:
//   1. a file in scope may not contain a raw <button> unless it is
//      `components/Buttons.tsx`, is listed in one of the two exempt files with a
//      reason, or the line carries `raw-button: <reason>` (same or previous line);
//   2. a listed file that no longer has a raw <button> (nor a button-style copy
//      of its own, which an entry may also stand for) fails, so a list only
//      shrinks and a stale entry cannot hide a regression;
//   3. a file not on a list may not define its own button-style constant (the
//      copies the set replaces: BUTTON_STYLE, BTN_STYLE, TOOL_BTN, ...).
// The scan counts elements, not text: a `<button` inside a comment or a string
// is not a button.
//
// SCOPE: `src/components/**`, `src/surfaces/**`, `src/App.tsx`, `src/pip.tsx`
// (non-test .tsx). `src/projects/**` is OUT of scope on purpose: those pages are
// copied from other apps, carry their own buttons, and are moved later; this
// guard is for the shell.

import { describe, it, expect } from "vitest";
// @ts-expect-error — no @types/node in the frontend tsconfig; vitest's node
// runtime provides the real module (typeScale.test.ts's convention).
import { createRequire } from "node:module";
import { EXEMPT_SHELL } from "./buttonGuard.exempt.shell";
import { EXEMPT_VIEWS } from "./buttonGuard.exempt.views";

const require = createRequire(import.meta.url);
interface Dirent {
  name: string;
  isDirectory(): boolean;
}
const fs = require("fs") as {
  readFileSync: (p: string, enc: string) => string;
  readdirSync: (p: string, opts: { withFileTypes: true }) => Dirent[];
  existsSync: (p: string) => boolean;
};
const path = require("path") as { join: (...p: string[]) => string };
const root = (globalThis as unknown as { process: { cwd(): string } }).process.cwd();

/** The one file that draws the set's <button>s. */
const BUTTON_SET_FILE = "src/components/Buttons.tsx";
/** A hand-made copy of the set: a button-style constant of the file's own. */
const COPY_NAME = /(BTN|BUTTON)_?STYLE|TOOL_BTN/;
const MARKER = /raw-button:\s*\S/;

// ---------------------------------------------------------------------------
// The scan.

/** The source with every comment and string blanked to spaces (newlines kept,
 *  so line numbers hold): what is left is code, and a `<button` in it is an
 *  element. A quote opens a string that ends at its match or at the line's end,
 *  so an apostrophe in JSX text can blank at most the rest of its line. */
export function maskNonCode(src: string): string {
  type Mode = "code" | "line" | "block" | "sq" | "dq" | "tpl";
  let mode: Mode = "code";
  let depth = 0; // braces open inside the current `${ }` (or the file's own)
  const outer: number[] = []; // depth to resume when a `${ }` closes
  let out = "";
  for (let i = 0; i < src.length; i++) {
    const c = src[i]!;
    const n = src[i + 1];
    const blank = c === "\n" ? "\n" : " ";
    if (mode === "code") {
      if (c === "/" && n === "/") { mode = "line"; out += "  "; i++; continue; }
      if (c === "/" && n === "*") { mode = "block"; out += "  "; i++; continue; }
      if (c === "'") { mode = "sq"; out += " "; continue; }
      if (c === '"') { mode = "dq"; out += " "; continue; }
      if (c === "`") { mode = "tpl"; out += " "; continue; }
      if (c === "{") depth++;
      if (c === "}") {
        if (depth === 0 && outer.length > 0) {
          depth = outer.pop()!;
          mode = "tpl";
          out += " ";
          continue;
        }
        depth = Math.max(0, depth - 1);
      }
      out += c;
      continue;
    }
    if (mode === "line") {
      if (c === "\n") mode = "code";
      out += blank;
      continue;
    }
    if (mode === "block") {
      if (c === "*" && n === "/") { mode = "code"; out += "  "; i++; continue; }
      out += blank;
      continue;
    }
    if (mode === "sq" || mode === "dq") {
      if (c === "\\") { out += blank + (n === "\n" ? "\n" : " "); i++; continue; }
      if (c === "\n") { mode = "code"; out += c; continue; }
      if ((mode === "sq" && c === "'") || (mode === "dq" && c === '"')) mode = "code";
      out += " ";
      continue;
    }
    // template literal
    if (c === "\\") { out += blank + (n === "\n" ? "\n" : " "); i++; continue; }
    if (c === "`") { mode = "code"; out += " "; continue; }
    if (c === "$" && n === "{") {
      outer.push(depth);
      depth = 0;
      mode = "code";
      out += "  ";
      i++;
      continue;
    }
    out += blank;
  }
  return out;
}

/** The 1-based lines that open a raw button element. */
export function rawButtonLines(src: string): number[] {
  const masked = maskNonCode(src).split("\n");
  const hits: number[] = [];
  masked.forEach((line, i) => {
    const count = (line.match(/<button\b/g) ?? []).length;
    for (let k = 0; k < count; k++) hits.push(i + 1);
  });
  return hits;
}

/** The raw buttons a `raw-button: <reason>` marker does not excuse. */
export function unexcusedButtonLines(src: string): number[] {
  const lines = src.split(/\r?\n/);
  return rawButtonLines(src).filter((ln) => {
    const here = lines[ln - 1] ?? "";
    const above = ln > 1 ? lines[ln - 2] ?? "" : "";
    return !(MARKER.test(here) || MARKER.test(above));
  });
}

/** Names of the constants a file defines that look like a hand-made button style. */
export function copiedStyleNames(src: string): string[] {
  const names: string[] = [];
  for (const m of maskNonCode(src).matchAll(/\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)/g)) {
    if (COPY_NAME.test(m[1]!)) names.push(m[1]!);
  }
  return names;
}

// ---------------------------------------------------------------------------
// The files.

function walk(dir: string, out: string[]): void {
  for (const e of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
    const rel = `${dir}/${e.name}`;
    if (e.isDirectory()) walk(rel, out);
    else if (e.name.endsWith(".tsx") && !e.name.endsWith(".test.tsx")) out.push(rel);
  }
}

function filesInScope(): string[] {
  const out: string[] = [];
  walk("src/components", out);
  walk("src/surfaces", out);
  out.push("src/App.tsx", "src/pip.tsx");
  return out.sort();
}

/** Which of the two lists owns a path: the files directly in `src/components/`
 *  plus App and pip are the shell's; every subfolder and the surfaces are the
 *  views'. */
function ownerOf(p: string): "shell" | "views" {
  if (p === "src/App.tsx" || p === "src/pip.tsx") return "shell";
  if (p.startsWith("src/components/") && !p.slice("src/components/".length).includes("/")) return "shell";
  return "views";
}

const read = (rel: string) => fs.readFileSync(path.join(root, rel), "utf8");
const shellList = new Map(EXEMPT_SHELL);
const viewsList = new Map(EXEMPT_VIEWS);
const listed = (p: string) => shellList.has(p) || viewsList.has(p);
const files = filesInScope();

describe("the button guard: the scan", () => {
  it("counts an element, not a comment or a string", () => {
    const src = [
      "// a <button> in a line comment",
      "/* a <button> in a",
      "   block comment */",
      'const a = "<button in a string";',
      "const b = '<button in another';",
      "const c = `<button in a template ${x ? 1 : 2}`;",
      "const d = <div>don't</div>;",
      "const e = <button onClick={f}>go</button>;",
      "const f = `${<button>nested</button>}`;",
    ].join("\n");
    expect(rawButtonLines(src)).toEqual([8, 9]);
  });

  it("excuses a button whose line or previous line carries a raw-button marker with a reason", () => {
    const src = [
      "// raw-button: the terminal's own control",
      "const a = <button>x</button>;",
      "const b = <button>y</button>; // raw-button: a native form submit",
      "",
      "const c = <button>z</button>;",
    ].join("\n");
    expect(unexcusedButtonLines(src)).toEqual([5]);
    expect(unexcusedButtonLines("// raw-button:\nconst a = <button>x</button>;")).toEqual([2]);
  });

  it("finds a hand-made button-style constant by name, and ignores other names", () => {
    const src = [
      "const BUTTON_STYLE = {};",
      "export const toolBtnStyle = {};",
      "const TOOL_BTN = {};",
      "const BTN_STYLE: CSSProperties = {};",
      "const PRIMARY = {};",
      "// const BUTTON_STYLE = {};",
    ].join("\n");
    expect(copiedStyleNames(src)).toEqual(["BUTTON_STYLE", "TOOL_BTN", "BTN_STYLE"]);
  });
});

describe("the button guard: the shell", () => {
  it("scans the shell's files and not the projects' pages", () => {
    expect(files.length).toBeGreaterThan(40);
    expect(files).toContain("src/components/Buttons.tsx");
    expect(files).toContain("src/App.tsx");
    expect(files).toContain("src/pip.tsx");
    expect(files.some((f) => f.startsWith("src/projects/"))).toBe(false);
    expect(files.some((f) => f.endsWith(".test.tsx"))).toBe(false);
  });

  it("has no raw <button> outside Buttons.tsx, an exempt list or a marker", () => {
    const offenders: string[] = [];
    for (const f of files) {
      if (f === BUTTON_SET_FILE || listed(f)) continue;
      for (const ln of unexcusedButtonLines(read(f))) {
        offenders.push(`${f}:${ln} — use Button / IconButton from components/Buttons.tsx`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it("has no hand-made button-style constant in a file that is not exempt", () => {
    const offenders: string[] = [];
    for (const f of files) {
      if (f === BUTTON_SET_FILE || listed(f)) continue;
      for (const name of copiedStyleNames(read(f))) {
        offenders.push(`${f}: ${name} — a copy of the button set; use components/Buttons.tsx`);
      }
    }
    expect(offenders).toEqual([]);
  });
});

describe("the button guard: the exempt lists", () => {
  const entries: Array<[list: "shell" | "views", path: string, reason: string]> = [
    ...EXEMPT_SHELL.map(([p, r]) => ["shell", p, r] as ["shell", string, string]),
    ...EXEMPT_VIEWS.map(([p, r]) => ["views", p, r] as ["views", string, string]),
  ];

  it("gives every entry a reason", () => {
    for (const [list, p, reason] of entries) expect(reason.trim().length, `${list}: ${p}`).toBeGreaterThan(0);
  });

  it("lists each file once, in the list that owns it, and only files in scope", () => {
    const seen = new Set<string>();
    for (const [list, p] of entries) {
      expect(seen.has(p), `${p} is listed twice`).toBe(false);
      seen.add(p);
      expect(files, `${p} is not a file in scope`).toContain(p);
      expect(ownerOf(p), `${p} is in the ${list} list`).toBe(list);
    }
    expect(listed(BUTTON_SET_FILE)).toBe(false);
  });

  it("has no stale entry: every listed file still draws a raw <button> or defines its own button style", () => {
    const stale: string[] = [];
    for (const [, p] of entries) {
      const src = read(p);
      if (unexcusedButtonLines(src).length === 0 && copiedStyleNames(src).length === 0) {
        stale.push(`${p} — no raw <button> or button-style copy left; remove it from the list`);
      }
    }
    expect(stale).toEqual([]);
  });
});
