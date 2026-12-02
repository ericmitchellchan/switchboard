// The files directly in `src/components/` (not a subfolder), plus `src/App.tsx`
// and `src/pip.tsx`, that may still draw a raw <button> without a marker. Read
// by buttonGuard.test.ts.
//
// It is empty: every button in these files is a component of the set in
// `components/Buttons.tsx`, and each control that cannot be one (a whole list
// row, a tree row, a side-menu row, a tab of the set's own `ktab` shape, a
// status chip) carries a `raw-button: <reason>` marker on the line above it, so
// the reason sits beside the element it excuses. The guard fails a listed file
// whose raw buttons are all marked, so a file with markers is not listed.
//
// This is one of two lists on purpose: the subfolders and surfaces are in
// buttonGuard.exempt.views.ts, so the two moves never edit the same file.

export const EXEMPT_SHELL: ReadonlyArray<readonly [path: string, reason: string]> = [];
