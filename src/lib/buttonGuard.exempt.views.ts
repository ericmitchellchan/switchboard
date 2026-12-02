// The files under `src/components/kb/`, `src/components/views/`, any other
// subfolder of `src/components/`, and `src/surfaces/` that still draw a raw
// <button> or define their own button style. Read by buttonGuard.test.ts. A file
// leaves this list when its buttons move onto the set in `components/Buttons.tsx`,
// and the guard fails if a file stays listed after its last unexcused raw button
// is gone, so the list can only shrink honestly.
//
// It is empty: every file in these folders draws its buttons through the set.
// The few controls that cannot be a set button (a listbox option row, a whole
// clickable row, an inline address link coloured by kind, a status chip, a
// segmented-switch item, a pill used as a toggle, a heading link in a 14px
// tick rail) carry a `raw-button: <reason>` marker on or above their element
// instead of an entry here, so the reason sits next to the code it excuses.
//
// This is one of two lists on purpose: the files directly in `src/components/`
// are in buttonGuard.exempt.shell.ts, so the two moves never edit the same file.

export const EXEMPT_VIEWS: ReadonlyArray<readonly [path: string, reason: string]> = [];
