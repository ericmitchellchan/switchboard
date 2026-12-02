// The files directly in `src/components/` (not a subfolder), plus `src/App.tsx`
// and `src/pip.tsx`, that still draw a raw <button>. Read by
// buttonGuard.test.ts. A file leaves this list when its buttons move onto the
// set in `components/Buttons.tsx`, and the guard fails if a file stays listed
// after its last raw button is gone, so the list can only shrink honestly.
//
// This is one of two lists on purpose: the subfolders and surfaces are in
// buttonGuard.exempt.views.ts, so the two moves never edit the same file.

const NOT_YET = "not yet moved to the button set";

export const EXEMPT_SHELL: ReadonlyArray<readonly [path: string, reason: string]> = [
  ["src/App.tsx", NOT_YET],
  ["src/components/ArtifactPanel.tsx", NOT_YET],
  ["src/components/ArtifactPicker.tsx", NOT_YET],
  ["src/components/BackButton.tsx", NOT_YET],
  ["src/components/BacklogPanel.tsx", NOT_YET],
  ["src/components/ChatPane.tsx", NOT_YET],
  ["src/components/Composer.tsx", NOT_YET],
  ["src/components/ConfirmDialog.tsx", NOT_YET],
  ["src/components/ExplorerView.tsx", NOT_YET],
  ["src/components/Home.tsx", NOT_YET],
  ["src/components/JobsBlock.tsx", NOT_YET],
  ["src/components/KbTreeSection.tsx", NOT_YET],
  ["src/components/LaneView.tsx", NOT_YET],
  ["src/components/LanesSection.tsx", NOT_YET],
  ["src/components/RootErrorBoundary.tsx", NOT_YET],
  ["src/components/SearchBar.tsx", NOT_YET],
  ["src/components/SessionHeader.tsx", NOT_YET],
  ["src/components/SideMenu.tsx", NOT_YET],
  ["src/components/StatusBar.tsx", NOT_YET],
  ["src/components/TabBar.tsx", NOT_YET],
  ["src/components/TaskSidebar.tsx", NOT_YET],
  ["src/components/TerminalPane.tsx", NOT_YET],
  ["src/components/ThreadsScreen.tsx", NOT_YET],
  ["src/components/ThreadsSection.tsx", NOT_YET],
  ["src/components/Toast.tsx", NOT_YET],
  ["src/components/UpdateChip.tsx", NOT_YET],
  ["src/pip.tsx", NOT_YET],
];
