// THE TYPE SCALE (2026-10-03). Ky's scale, adopted as is (Eric: "Yes: 13px
// body, 16px docs, 11px minimum"). The face rule: the interface face (IBM Plex
// Sans, `--font-ui`) carries everything a person reads — titles, rows, menus,
// buttons, labels, prose, and the numbers of a counter or a metric, which take
// tabular figures so they do not jump — and mono carries only text that is
// code: the `mono` token, for paths, ids, hashes, commands and code.
//
// One place a size is written down. Each token is a style object a surface
// spreads (`style={{ ...T.body, color: … }}`); its size and line height read
// the `--t-<token>-size` / `--t-<token>-line` variables declared in
// global.css, and `TYPE_SCALE` below holds the same numbers so the guard test
// can check the two agree. A one-off weight or line height stays with the
// surface that needs it (spread the token, then override) — the token owns
// family, size, line height, base weight, tracking and case.
//
// Pure: no React, no DOM.

import type { CSSProperties } from "react";

export type TypeFace = "reading" | "mono";

export type TypeTokenName =
  | "display"
  | "title"
  | "heading"
  | "subheading"
  | "body"
  | "bodySm"
  | "caption"
  | "mono"
  | "label"
  | "kicker"
  | "metric"
  | "metricLg"
  | "doc";

export interface TypeTokenSpec {
  face: TypeFace;
  /** px */
  size: number;
  /** px */
  line: number;
  weight: 400 | 500 | 600;
  /** em */
  tracking?: number;
  uppercase?: boolean;
  /** Tabular figures, for a number that must not jump as it changes. */
  tabular?: boolean;
  /** The CSS variable stem: `--t-<css>-size` / `--t-<css>-line`. */
  css: string;
}

/** The floor, in both faces. Nothing on the scale is smaller. */
export const TYPE_FLOOR_PX = 11;

/** Ky's thirteen tokens over six sizes (the playbook's table, verbatim). */
export const TYPE_SCALE: Readonly<Record<TypeTokenName, Readonly<TypeTokenSpec>>> = Object.freeze({
  display: { face: "reading", size: 28, line: 36, weight: 600, tracking: -0.01, css: "display" },
  title: { face: "reading", size: 20, line: 28, weight: 600, css: "title" },
  heading: { face: "reading", size: 16, line: 24, weight: 600, css: "heading" },
  subheading: { face: "reading", size: 13, line: 20, weight: 600, css: "subheading" },
  body: { face: "reading", size: 13, line: 20, weight: 400, css: "body" },
  bodySm: { face: "reading", size: 12, line: 16, weight: 400, css: "body-sm" },
  caption: { face: "reading", size: 11, line: 16, weight: 400, css: "caption" },
  mono: { face: "mono", size: 12, line: 16, weight: 400, css: "mono" },
  label: { face: "reading", size: 11, line: 16, weight: 500, tracking: 0.02, tabular: true, css: "label" },
  kicker: { face: "reading", size: 11, line: 16, weight: 500, tracking: 0.06, uppercase: true, css: "kicker" },
  metric: { face: "reading", size: 20, line: 24, weight: 600, tabular: true, css: "metric" },
  metricLg: { face: "reading", size: 28, line: 36, weight: 600, tabular: true, css: "metric-lg" },
  doc: { face: "reading", size: 16, line: 24, weight: 400, css: "doc" },
});

function styleFor(spec: TypeTokenSpec): CSSProperties {
  const style: CSSProperties = {
    // mono: the `mono` token is for text that is code
    fontFamily: spec.face === "mono" ? "var(--font-mono)" : "var(--font-ui)",
    fontSize: `var(--t-${spec.css}-size)`,
    lineHeight: `var(--t-${spec.css}-line)`,
    fontWeight: spec.weight,
  };
  if (spec.tracking !== undefined) style.letterSpacing = `${spec.tracking}em`;
  if (spec.uppercase) style.textTransform = "uppercase";
  if (spec.tabular) style.fontVariantNumeric = "tabular-nums";
  return style;
}

/** The tokens as style objects. Frozen: a surface spreads one and overrides
 *  on its own copy, never on the shared object. */
export const T: Readonly<Record<TypeTokenName, Readonly<CSSProperties>>> = Object.freeze(
  Object.fromEntries(
    (Object.keys(TYPE_SCALE) as TypeTokenName[]).map((name) => [name, Object.freeze(styleFor(TYPE_SCALE[name]))]),
  ) as Record<TypeTokenName, CSSProperties>,
);
