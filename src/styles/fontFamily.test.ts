// THE FONT-FAMILY GUARD. The interface is one sans face (IBM Plex Sans, the
// `--font-ui` token); mono is only for text that IS code or must line up: the
// terminal, code, diffs, logs, JSON, file paths, branch names, hashes, command
// lines, ids and keys shown as values, keyboard-shortcut hints. Same style as
// typeScale.test.ts and buttonGuard.test.ts: it reads source files as text.
// Three checks:
//   1. the tokens — `--font-ui` is a sans stack that starts with IBM Plex Sans,
//      `--font-mono` ends in `monospace`, `--font-reading` is an alias of
//      `--font-ui`, `body` is set in `--font-ui`, the button stylesheet never
//      reaches for mono, and the project-page theme maps sans and serif onto
//      the interface face and keeps mono for mono;
//   2. the markers — in a non-test .ts/.tsx file under `src/` (outside
//      `src/projects/`), every use of mono (`var(--font-mono`, a mono family
//      name, the bare `monospace` keyword) sits on a line that carries, or is
//      directly below a line that carries, `mono: <reason>`, so a new unmarked
//      use fails and each kept use states why;
//   3. the terminal — xterm gets an explicit mono stack, never the page's face.

import { describe, it, expect } from "vitest";
// @ts-expect-error — no @types/node in the frontend tsconfig; vitest's node
// runtime provides the real module (typeScale.test.ts's convention).
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
interface Dirent {
  name: string;
  isDirectory(): boolean;
}
const fs = require("fs") as {
  readFileSync: (p: string, enc: string) => string;
  readdirSync: (p: string, opts: { withFileTypes: true }) => Dirent[];
};
const path = require("path") as { join: (...p: string[]) => string };
const root = (globalThis as unknown as { process: { cwd(): string } }).process.cwd();
const read = (rel: string) => fs.readFileSync(path.join(root, rel), "utf8");

// ---------------------------------------------------------------------------
// The scan.

/** A use of a mono face: the token, a mono family by name, or the keyword. */
const USES_MONO = /var\(--font-mono|JetBrains Mono|Cascadia Code|\bmonospace\b/;
const MARKER = /(?:\/\/|\/\*)\s*mono:\s*\S/;
/** A line that is only a comment: prose about mono is not a use of it. */
const COMMENT_ONLY = /^\s*(\/\/|\/\*|\*)/;

function monoUses(source: string): { line: number; text: string }[] {
  const lines = source.split(/\r?\n/);
  const out: { line: number; text: string }[] = [];
  lines.forEach((text, i) => {
    if (!USES_MONO.test(text) || COMMENT_ONLY.test(text)) return;
    const above = i > 0 ? lines[i - 1]! : "";
    if (MARKER.test(text) || MARKER.test(above)) return;
    out.push({ line: i + 1, text: text.trim() });
  });
  return out;
}

/** Every non-test .ts/.tsx under `src/` except `src/projects/`. */
function sourceFiles(dir = "src"): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
    const rel = `${dir}/${entry.name}`;
    if (entry.isDirectory()) {
      if (rel === "src/projects" || entry.name === "node_modules") continue;
      out.push(...sourceFiles(rel));
    } else if (/\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) && !entry.name.endsWith(".d.ts")) {
      out.push(rel);
    }
  }
  return out;
}

// ---------------------------------------------------------------------------

describe("the font tokens", () => {
  const css = read("src/styles/global.css");
  const decl = (name: string): string | null => {
    const m = css.match(new RegExp(`^\\s*${name}:\\s*([^;]+);`, "m"));
    return m ? m[1]!.trim() : null;
  };

  it("--font-ui is a sans stack that starts with IBM Plex Sans", () => {
    const ui = decl("--font-ui");
    expect(ui).not.toBeNull();
    expect(ui!.startsWith("'IBM Plex Sans'")).toBe(true);
    expect(ui!.endsWith("sans-serif")).toBe(true);
    expect(ui).not.toMatch(/mono/i);
  });

  it("--font-mono ends in monospace", () => {
    const mono = decl("--font-mono");
    expect(mono).not.toBeNull();
    expect(mono!.endsWith("monospace")).toBe(true);
  });

  it("--font-reading is the same face as --font-ui", () => {
    expect(decl("--font-reading")).toBe("var(--font-ui)");
  });

  it("body is set in --font-ui", () => {
    const m = css.match(/html,\s*body,\s*#root\s*\{[^}]*\}/);
    expect(m, "the html/body/#root rule").not.toBeNull();
    expect(m![0]).toMatch(/font-family:\s*var\(--font-ui\)/);
  });

  it("the button stylesheet never uses mono, and does use the interface face", () => {
    const buttons = read("src/styles/buttons.css");
    expect(buttons).not.toMatch(/--font-mono/);
    expect(buttons).toMatch(/font-family:\s*var\(--font-ui\)/);
  });

  it("project pages: sans and serif are the interface stack, mono stays mono", () => {
    const surfaces = read("src/styles/surfaces.css");
    const theme = (name: string) => surfaces.match(new RegExp(`^\\s*${name}:\\s*([^;]+);`, "m"))?.[1] ?? "";
    expect(theme("--font-sans")).toMatch(/^\s*"IBM Plex Sans"/);
    expect(theme("--font-serif")).toMatch(/^\s*"IBM Plex Sans"/);
    expect(theme("--font-mono")).toMatch(/monospace\s*$/);
    expect(surfaces).toMatch(/\.sb-surface\s*\{[^}]*font-family:\s*var\(--font-ui\)/);
  });
});

describe("every use of mono says why", () => {
  it("each mono use in the shell's .ts and .tsx carries a `mono: <reason>` marker", () => {
    const offenders: string[] = [];
    const files = sourceFiles();
    expect(files.length, "the scan found the source files").toBeGreaterThan(50);
    expect(files).not.toContain("src/projects/lodestar/pages/KalshiTrading.tsx");
    for (const file of files) {
      for (const hit of monoUses(read(file))) offenders.push(`${file}:${hit.line}  ${hit.text}`);
    }
    expect(offenders, `unmarked mono — mark it \`mono: <reason>\` or use var(--font-ui):\n${offenders.join("\n")}`).toEqual([]);
  });

  it("the scan: a marker on the line or the line above excuses; a bare use is flagged", () => {
    expect(monoUses(`a = { fontFamily: "var(--font-mono)" };`)).toHaveLength(1);
    expect(monoUses(`a = { fontFamily: "'JetBrains Mono', monospace" };`)).toHaveLength(1);
    expect(monoUses(`a = { fontFamily: "monospace" };`)).toHaveLength(1);
    expect(monoUses(`// mono: a file path\nfontFamily: "var(--font-mono)",`)).toHaveLength(0);
    expect(monoUses(`fontFamily: "var(--font-mono)", // mono: a file path`)).toHaveLength(0);
    expect(monoUses(`{/* mono: the URL */}\n<div style={{ fontFamily: "var(--font-mono)" }}>`)).toHaveLength(0);
    expect(monoUses(`/* mono: inline code */\n  font-family: var(--font-mono);`)).toHaveLength(0);
  });

  it("the scan: prose about mono in a comment is not a use; the interface face is not mono", () => {
    expect(monoUses(`// JetBrains Mono was the old face\nconst a = 1;`)).toHaveLength(0);
    expect(monoUses(` * the monospace cell\nconst a = 1;`)).toHaveLength(0);
    expect(monoUses(`a = { fontFamily: "var(--font-ui)" };`)).toHaveLength(0);
    expect(monoUses(`a = { font: "10px 'IBM Plex Sans', system-ui, sans-serif" };`)).toHaveLength(0);
  });
});

describe("the terminal", () => {
  it("xterm is given an explicit mono stack, never the page's face", () => {
    for (const file of ["src/lib/terminalRegistry.ts", "src/pip.tsx"]) {
      const src = read(file);
      expect(src, file).toMatch(/fontFamily:\s*"'JetBrains Mono'[^"]*monospace"/);
      expect(src, file).not.toMatch(/Terminal\(\{[^}]*var\(--font-ui\)/);
    }
  });
});
