// SHARED KY-SHAPED STYLE PRIMITIVES (SWIT-91) — pure style constants, no
// React. `PageView.tsx` (SWIT-90, the ✦ page's Ky pass) is the reference
// implementation for all of these; it keeps its own copies untouched (it is
// not in scope for this ticket) and this file is a second copy for the
// surfaces that needed the SAME shapes when they took their own Ky pass:
// Home (`Home.tsx`), the To-dos dropdown (`BacklogPanel.tsx`) and the
// confirm dialog (`ConfirmDialog.tsx`). Duplication over a cross-import from
// PageView, which would put three unrelated surfaces on one page's silent
// contract.
//
// TYPE (SWIT-116): every size here is a token from `lib/typeScale.ts` — the
// shared kit is the first batch of the type-scale sweep, so its sizes moved on
// EVERY importer: Home, BacklogPanel, ConfirmDialog, LaneView, JobsBlock and
// views/FindingAction. A surface that spreads one of these and then sets its
// own `fontSize` keeps that size until its own batch.
//
// BUTTONS are not here: a button is drawn with `Buttons.tsx` (Button,
// IconButton, ...), never from an inline style.

import type { CSSProperties } from "react";
import { T } from "../lib/typeScale";

/** The code face: for text that IS code or must line up in columns (paths,
 *  ids, hashes, commands, shortcut hints). Everything else is `READING`. */
// mono: the code face, named once; each use of MONO states its own reason
export const MONO = "var(--font-mono)";
/** The interface face (`--font-ui`; `--font-reading` is its alias): every
 *  title, label, row and body. */
export const READING = "var(--font-ui)";

/** Ky's section H2 (`PlanPanel.Section`), on the scale: subheading (Ky's
 *  precedent — a 14px semibold section head is a subheading), a hairline
 *  under it. */
export const SECTION_TITLE: CSSProperties = {
  ...T.subheading,
  color: "var(--text-primary)",
  margin: 0,
  paddingBottom: 6,
  marginBottom: 4,
  borderBottom: "1px solid var(--border)",
  display: "flex",
  alignItems: "baseline",
  gap: 8,
};

/** Ky's row: a hairline under each, baseline-aligned, `padding: 6px 0`. */
export const DENSE_ROW: CSSProperties = {
  display: "flex",
  gap: 8,
  alignItems: "baseline",
  padding: "6px 0",
  borderBottom: "1px solid var(--border)",
};

/** Ky's checkbox on a row (`w-3 h-3 rounded-[3px] border`): an empty
 *  bordered square, filled with a ✓ when done. */
export function checkboxStyle(done: boolean): CSSProperties {
  return {
    flex: "none",
    width: 12,
    height: 12,
    marginTop: 3,
    borderRadius: 3,
    border: "1px solid var(--text-primary)",
    background: done ? "var(--text-primary)" : "transparent",
    color: "var(--bg-primary)",
    // off-scale: the ✓ glyph is sized to sit inside the 12px box, not read as text
    fontSize: 9,
    lineHeight: "10px",
    textAlign: "center",
  };
}

/** Ky's input (`TodoPanel`: `bg-bg border-line-soft rounded-md px-2.5
 *  py-1.5 text-[12px]`): the deepest ground, a hairline, radius 6. */
export const FIELD: CSSProperties = {
  width: "100%",
  maxWidth: 480,
  background: "var(--bg-secondary)",
  border: "1px solid var(--border)",
  borderRadius: 6,
  color: "var(--text-primary)",
  ...T.bodySm,
  padding: "6px 10px",
  outline: "none",
};
