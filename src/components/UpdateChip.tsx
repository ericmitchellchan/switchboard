import { useSyncExternalStore } from "react";
import {
  checkNow,
  getUpdaterState,
  installUpdate,
  retryUpdate,
  subscribeUpdater,
} from "../lib/updater";
import { chipLabel, isChipClickable } from "../lib/updaterState";
import { T } from "../lib/typeScale";
import { IconButton } from "./Buttons";

// Self-update control for the status bar. Soft white/zinc palette per the kit —
// never a modal, never blocking.
//
// This used to render NOTHING while idle, and the only thing that ever ran a
// check was launch + a 6h timer whose failures are deliberately silent. So an
// update published after launch stayed invisible until the next restart, with
// no way to ask and no sign anything had happened (owner 2026-08-02). There is
// now always a control: press ↻ to check, then press the chip to install.

const BTN: React.CSSProperties = {
  background: "none",
  border: "1px solid var(--border-subtle)",
  borderRadius: 3,
  padding: "1px 6px",
  ...T.label,
  color: "var(--text-secondary)",
  whiteSpace: "nowrap",
};

export function UpdateChip() {
  const state = useSyncExternalStore(subscribeUpdater, getUpdaterState);
  const label = chipLabel(state);
  const clickable = isChipClickable(state);
  // A check only means anything from a resting phase — mid-download the reducer
  // rejects it anyway, so don't offer a button that would do nothing.
  const canCheck =
    state.phase === "idle" || state.phase === "uptodate" || state.phase === "error";

  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
      {label ? (
        // raw-button: a status chip that mostly shows the update's phase and progress (disabled while it only reports), not an action
        <button
          onClick={() => {
            if (state.phase === "available") void installUpdate();
            else if (state.phase === "error") void retryUpdate();
          }}
          disabled={!clickable}
          title={state.phase === "error" && state.error ? state.error : undefined}
          style={{
            ...BTN,
            color: state.phase === "error" ? "var(--text-dim)" : "var(--text-secondary)",
            cursor: clickable ? "pointer" : "default",
          }}
        >
          {label}
        </button>
      ) : null}
      {canCheck ? (
        <IconButton icon="refresh" size="sm" label="Check for updates" onClick={() => void checkNow()} />
      ) : null}
    </span>
  );
}
