// The files under `src/components/kb/`, `src/components/views/`, any other
// subfolder of `src/components/`, and `src/surfaces/` that still draw a raw
// <button>. Read by buttonGuard.test.ts. A file leaves this list when its
// buttons move onto the set in `components/Buttons.tsx`, and the guard fails if
// a file stays listed after its last raw button is gone, so the list can only
// shrink honestly.
//
// This is one of two lists on purpose: the files directly in `src/components/`
// are in buttonGuard.exempt.shell.ts, so the two moves never edit the same file.

const NOT_YET = "not yet moved to the button set";

export const EXEMPT_VIEWS: ReadonlyArray<readonly [path: string, reason: string]> = [
  ["src/components/kb/DiagramView.tsx", NOT_YET],
  ["src/components/kb/DocTickRail.tsx", NOT_YET],
  ["src/components/kb/LocalhostView.tsx", NOT_YET],
  ["src/components/kb/MarkdownSurface.tsx", NOT_YET],
  ["src/components/kb/OptionRow.tsx", NOT_YET],
  ["src/components/kb/PageBlock.tsx", NOT_YET],
  ["src/components/kb/PageView.tsx", NOT_YET],
  ["src/components/kb/QuestionView.tsx", NOT_YET],
  ["src/components/kb/SetFrame.tsx", NOT_YET],
  ["src/components/kb/WireframeView.tsx", NOT_YET],
  ["src/components/views/FindingAction.tsx", NOT_YET],
  // No raw <button> of its own: it defines REPORT_TOOL_BTN, a copy of the
  // button style, and hands it to FindingAction's button.
  ["src/components/views/ReportView.tsx", "defines its own button style (REPORT_TOOL_BTN); not yet moved to the button set"],
  ["src/components/views/ViewSurface.tsx", NOT_YET],
  ["src/surfaces/SurfaceHost.tsx", NOT_YET],
  ["src/surfaces/SurfacePins.tsx", NOT_YET],
];
