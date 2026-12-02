import type { Session, AgentStatus } from "../types";
import { STATUS_CONFIGS } from "../lib/statusConfig";
import { UpdateChip } from "./UpdateChip";
import { Button } from "./Buttons";

interface StatusBarProps {
  sessions: Session[];
  taskCount?: number;
  onToggleSidebar?: () => void;
  onToggleSideMenu?: () => void;
  /** Ctrl+Shift+P — toggles the active tab's artifact panel (close what's
   *  open, or reopen what it last showed). Passed ONLY when the chord would
   *  actually do something for this tab: advertising a dead chord is a lie. */
  onTogglePanel?: () => void;
  /** Ctrl+Shift+M — toggles the FOCUSED pane's composer (increment D). Unlike
   *  the panel chip this is live whenever a session is focused: the toggle
   *  always does something, because forcing a composer onto a plain shell is a
   *  supported state, not a no-op. */
  onToggleComposer?: () => void;
  /** Ctrl+Shift+O — the floating window (increment F). It has existed since v1
   *  and was reachable ONLY by that undocumented chord; a standing gripe, and
   *  now that the window can also host a popped-out ARTIFACT it needed a real
   *  entry point. Passed whenever a session is focused, which is exactly when
   *  the chord does something. */
  onTogglePip?: () => void;
}

const DISPLAY_ORDER: AgentStatus[] = ["running", "waiting", "done", "error", "idle", "exited"];

export function StatusBar({ sessions, taskCount, onToggleSidebar, onToggleSideMenu, onTogglePanel, onToggleComposer, onTogglePip }: StatusBarProps) {
  const counts = new Map<AgentStatus, number>();
  for (const s of sessions) {
    counts.set(s.status, (counts.get(s.status) || 0) + 1);
  }

  return (
    <div
      className="ksheet ksheet-glass"
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        padding: "0 14px",
        // A sheet laid on the window, 8px in from its sides and bottom.
        margin: "0 8px 8px",
        fontFamily: "var(--font-mono)",
        fontSize: 11,
        color: "var(--text-dim)",
        flexShrink: 0,
        height: 28,
      }}
    >
      <div style={{ display: "flex", gap: 14, alignItems: "center" }}>
        <span>{sessions.length} sessions</span>
        {DISPLAY_ORDER.map((status) => {
          const count = counts.get(status);
          if (!count) return null;
          const cfg = STATUS_CONFIGS[status];
          return (
            <span key={status} style={{ color: cfg.color }}>
              {count} {status}
            </span>
          );
        })}
        <UpdateChip />
      </div>
      <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
        {onToggleSideMenu && (
          <>
            <Button kind="quiet" size="sm" onClick={onToggleSideMenu}>
              <span>Ctrl+Shift+B menu</span>
            </Button>
            <span style={{ color: "var(--text-faint)" }}>{"│"}</span>
          </>
        )}
        {onTogglePanel && (
          <>
            <Button kind="quiet" size="sm" onClick={onTogglePanel}>
              <span>Ctrl+Shift+P panel</span>
            </Button>
            <span style={{ color: "var(--text-faint)" }}>{"│"}</span>
          </>
        )}
        {onTogglePip && (
          <>
            <Button
              kind="quiet"
              size="sm"
              onClick={onTogglePip}
              title="Open or close the floating always-on-top window — it mirrors the focused terminal, or hosts an artifact popped out of the panel"
            >
              <span>Ctrl+Shift+O float</span>
            </Button>
            <span style={{ color: "var(--text-faint)" }}>{"│"}</span>
          </>
        )}
        {onToggleComposer && (
          <>
            <Button
              kind="quiet"
              size="sm"
              onClick={onToggleComposer}
              title="Show or hide the prose composer at the bottom of the focused pane"
            >
              <span>Ctrl+Shift+M composer</span>
            </Button>
            <span style={{ color: "var(--text-faint)" }}>{"│"}</span>
          </>
        )}
        <span>Ctrl+T new</span>
        <span style={{ color: "var(--text-faint)" }}>{"\u2502"}</span>
        <span>Ctrl+W close</span>
        <span style={{ color: "var(--text-faint)" }}>{"\u2502"}</span>
        <span>Ctrl+[ ] switch</span>
        <span style={{ color: "var(--text-faint)" }}>{"\u2502"}</span>
        <span>Ctrl+F find</span>
        <span style={{ color: "var(--text-faint)" }}>{"\u2502"}</span>
        <span>Ctrl+1-9 thread</span>
        {onToggleSidebar && (
          <>
            <span style={{ color: "var(--text-faint)" }}>{"\u2502"}</span>
            <Button kind="quiet" size="sm" onClick={onToggleSidebar}>
              <span>Ctrl+B tasks</span>
              {taskCount !== undefined && taskCount > 0 && (
                <span
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    color: "var(--text-primary)",
                    backgroundColor: "var(--bg-active)",
                    border: "1px solid var(--border-subtle)",
                    borderRadius: 3,
                    padding: "0 4px",
                  }}
                >
                  {taskCount}
                </span>
              )}
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
