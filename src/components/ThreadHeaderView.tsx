// THE THREAD HEADER as a plain view (Ky's ThreadScreen header): one 44px row at
// the top of the thread sheet in place of the top bar's "Window actions"
// capsule and the old session header row.
//
//   ‹ back · ● name (double-click renames) · lane chip · [dev-server / prep chips] ··· ( … | › )
//
// At the right is ONE capsule: a `…` menu (repo, folder, float the terminal)
// and a chevron that hides or shows the panel. While the panel floats over the
// thread (a narrow workspace, or full view) it covers this header's capsule, so
// the panel header then carries its own hide control. No store here, so a static render shows what a person sees;
// SessionHeader wires it.

import type { ReactNode } from "react";
import type { LaneRef } from "../lib/lanes";
import { PulsingDot } from "./PulsingDot";
import { Button, ButtonGroup, IconButton } from "./Buttons";

/** The chevron's tooltip: what a click does to the panel. */
export function panelToggleLabel(open: boolean, toggles: boolean): string {
  if (open) return "Hide the panel (Ctrl+Shift+P)";
  return toggles
    ? "Show the panel (Ctrl+Shift+P)"
    : "Open something in the panel. Ctrl+Shift+P toggles it once something is open";
}

export type ThreadHeaderPanel = {
  open: boolean;
  side: "left" | "right";
  /** The tab has a panel open or remembers one: the chevron toggles it. Without
   *  it the chevron opens the picker. */
  toggles: boolean;
  onToggle: () => void;
};

export function ThreadHeaderView({
  back,
  dotColor,
  pulse,
  statusLabel,
  name,
  lane,
  onOpenLane,
  chips,
  menu,
  panel,
}: {
  /** The back control (renders nothing when there is nowhere to go back to). */
  back: ReactNode;
  dotColor: string;
  pulse: boolean;
  /** The status word the old header printed ("IDLE"): the dot's tooltip. */
  statusLabel: string;
  /** The name, with its own double-click rename. */
  name: ReactNode;
  lane: LaneRef | null;
  onOpenLane: (lane: LaneRef) => void;
  /** The dev-server offer and the prep chip: each draws nothing until it has something to say. */
  chips: ReactNode;
  /** The `…` button and its menu (goes in the capsule). */
  menu: ReactNode;
  /** Absent: no panel control (no session has a panel). */
  panel?: ThreadHeaderPanel;
}) {
  // The chevron points toward the edge the panel lives on while it is open
  // (the way it goes when hidden) and back the other way while it is hidden.
  const towardEdge = panel?.side === "left" ? "chevron-left" : "chevron-right";
  const awayFromEdge = panel?.side === "left" ? "chevron-right" : "chevron-left";
  return (
    <div
      className="thread-header"
      style={{
        display: "flex",
        alignItems: "center",
        gap: 8,
        height: 44,
        padding: "0 8px 0 10px",
        flex: "none",
        borderBottom: "1px solid var(--sheet-border)",
        overflow: "hidden",
      }}
    >
      {back}
      <span title={statusLabel} style={{ flex: "none", display: "inline-flex" }}>
        <PulsingDot color={dotColor} pulse={pulse} size={7} />
      </span>
      {/* The name shrinks first (Ky: at most 45% of the row). */}
      <span style={{ minWidth: 0, maxWidth: "45%", flex: "0 1 auto", display: "flex" }}>{name}</span>
      {lane && (
        <Button
          kind="standard"
          size="sm"
          onClick={() => onOpenLane(lane)}
          title={`Open the lane ${lane.name} (${lane.project})`}
          className="shrink-0"
        >
          {lane.name}
        </Button>
      )}
      {chips}
      <span style={{ flex: 1 }} />
      <ButtonGroup aria-label="Thread actions" className="shrink-0">
        {menu}
        {panel && (
          <IconButton
            icon={panel.open ? towardEdge : awayFromEdge}
            label={panelToggleLabel(panel.open, panel.toggles)}
            aria-expanded={panel.open}
            onClick={panel.onToggle}
          />
        )}
      </ButtonGroup>
    </div>
  );
}
