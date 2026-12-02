// The TOP BAR (SWIT-45). The tab strip is RETIRED — a thread IS the screen
// now, and switching between them is the side menu's job (plus Ctrl+[ ] /
// Ctrl+1–9). The 44px bar spans the CONTENT column only (the side menu is a
// sheet beside it, carrying the wordmark) and holds the breadcrumb and the
// right actions. The file keeps its name so the git history of the bar stays
// in one place.
import { useEffect, useRef, useState } from "react";
import type { Route, Session } from "../types";
import { PulsingDot } from "./PulsingDot";
import { STATUS_CONFIGS } from "../lib/statusConfig";
import { tabRepoSuffix } from "../lib/tabLabel";
import { T } from "../lib/typeScale";
import { Button, ButtonGroup, IconButton } from "./Buttons";
import { TodosButton } from "./BacklogPanel";
import { noteTitleEditor } from "../lib/threadStore";
import { navigate } from "../lib/route";
import type { LaneRef } from "../lib/lanes";

interface TopBarProps {
  route: Route;
  /** The focused pane's session — what the breadcrumb names on the terminal
   *  screen. Null when no session exists. */
  activeSession: Session | null;
  /** Whether that session is bound to a thread record — `Thread /` vs
   *  `Shell /`. A plain Ctrl+T shell is not a thread (promote-on-claude). */
  isThread: boolean;
  /** SWIT-108: the focused thread's LANE — the breadcrumb then reads
   *  `<lane> / <name>`, the lane a link to its page (requirement 2.1). */
  lane?: LaneRef | null;
  waitingCount: number;
  /** Is the side menu showing? Its wordmark lives at the top of the menu, so
   *  the bar draws one only while the menu is hidden. */
  sideMenuVisible?: boolean;
  /** Clicking the SWITCHBOARD wordmark toggles the left side menu — same
   *  action as Ctrl+Shift+B. */
  onToggleSideMenu?: () => void;
  /** Double-click rename on the breadcrumb name — the tab strip's inline
   *  rename, relocated. Goes through the same one-name path (App's
   *  handleRenameTab), so a bound thread's row renames with it. */
  onRename?: (id: string, newName: string) => void;
  /** `⇄` — flip the active tab's panel side (SWIT-33). Rendered only while
   *  the panel is OPEN: flipping an invisible panel is a dead affordance. */
  onTogglePanelSide?: () => void;
  panelSide?: "left" | "right";
  /** `float` — the floating window (Ctrl+Shift+O), same handler as the
   *  status-bar chip. Rendered whenever a session is focused. */
  onFloat?: () => void;
  /** RIGHT-END panel button, unchanged from the tab-bar era: toggles the
   *  panel, or opens the `+` picker on a tab whose panel is empty. */
  onPanelButton?: () => void;
  /** The active tab's panel is open right now → active treatment. */
  panelOpen?: boolean;
  /** The active tab has a panel open OR remembers one → the button toggles.
   *  False means it opens the picker. */
  panelToggleAvailable?: boolean;
  /** SWIT-64 `To-dos · N`: the ACTIVE thread's project (the quick-add tag's
   *  default) and the registry project keys the tag cycles through. */
  backlogDefaultProject?: string | null;
  backlogProjects?: readonly string[];
}

const DIM: React.CSSProperties = { color: "var(--text-dim)" };
const BRIGHT: React.CSSProperties = { color: "var(--text-primary)" };

export function TopBar({
  route,
  activeSession,
  isThread,
  lane = null,
  waitingCount,
  sideMenuVisible = true,
  onToggleSideMenu,
  onRename,
  onTogglePanelSide,
  panelSide = "right",
  onFloat,
  onPanelButton,
  panelOpen = false,
  panelToggleAvailable = false,
  backlogDefaultProject = null,
  backlogProjects = [],
}: TopBarProps) {
  return (
    // The bar spans the CONTENT column only, on the window's wash with no fill
    // of its own: the side menu is a sheet beside it, not a cell in it.
    <div
      style={{
        display: "flex",
        alignItems: "stretch",
        height: 44,
        flexShrink: 0,
        overflow: "hidden",
      }}
    >
      {/* With the side menu hidden its wordmark has nowhere to live, so the
          bar carries the toggle (Ctrl+Shift+B) and the waiting count. */}
      {!sideMenuVisible && (
        <div style={{ display: "flex", alignItems: "center", padding: "0 6px 0 12px", gap: 7, flexShrink: 0 }}>
          <Button kind="quiet" onClick={onToggleSideMenu} title="Show the side menu (Ctrl+Shift+B)">
            SWITCHBOARD
          </Button>
          {waitingCount > 0 && <WaitingBadge count={waitingCount} />}
        </div>
      )}

      {/* Breadcrumb — where you are. */}
      <div
        style={{
          ...T.bodySm,
          display: "flex",
          alignItems: "center",
          gap: 8,
          padding: "0 14px",
          flex: 1,
          minWidth: 0,
          overflow: "hidden",
          whiteSpace: "nowrap",
        }}
      >
        <Breadcrumb route={route} activeSession={activeSession} isThread={isThread} lane={lane} onRename={onRename} />
      </div>

      {/* Right actions: To-dos · ⇄ side · float · panel. */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 4,
          padding: "0 6px",
          flexShrink: 0,
        }}
      >
        {/* SWIT-64 — Ky's placement: the personal to-do list lives at the
            right end of the top bar, on every screen. */}
        <TodosButton defaultProject={backlogDefaultProject} projectOptions={backlogProjects} />
        {(onTogglePanelSide || onFloat || onPanelButton) && (
          <ButtonGroup aria-label="Window actions">
            {panelOpen && onTogglePanelSide && (
              <TextAction
                label={`⇄ ${panelSide === "left" ? "right" : "left"}`}
                title={`Move the artifact panel to the ${panelSide === "left" ? "right" : "left"} side of this tab`}
                onClick={onTogglePanelSide}
              />
            )}
            {onFloat && (
              <TextAction
                label="float"
                title="Open or close the floating always-on-top window (Ctrl+Shift+O)"
                onClick={onFloat}
              />
            )}
            {onPanelButton && (
              <PanelButton onClick={onPanelButton} open={panelOpen} toggles={panelToggleAvailable} />
            )}
          </ButtonGroup>
        )}
      </div>
    </div>
  );
}

/** The count of threads waiting on the person, as a small amber pill. */
export function WaitingBadge({ count }: { count: number }) {
  return (
    <span
      title={`${count} thread${count === 1 ? "" : "s"} waiting on you`}
      style={{
        ...T.label,
        color: "var(--bg-secondary)",
        backgroundColor: "var(--tone-amber)",
        borderRadius: 999,
        padding: "0 7px",
        flex: "none",
      }}
    >
      {count}
    </span>
  );
}

/** Where you are, as one line. The terminal screen names the focused session
 *  (`Thread / <name> · <repo>`, the suffix under tabLabel's de-duplication
 *  rule); every other screen names itself — the full-width screens carry
 *  their own detailed breadcrumb headers already, so this stays coarse. */
function Breadcrumb({
  route,
  activeSession,
  isThread,
  lane,
  onRename,
}: {
  route: Route;
  activeSession: Session | null;
  isThread: boolean;
  lane: LaneRef | null;
  onRename?: (id: string, newName: string) => void;
}) {
  switch (route.screen) {
    case "home":
      return <span style={BRIGHT}>Home</span>;
    case "kb":
      return <span style={BRIGHT}>Knowledge base</span>;
    case "explorer":
      return <span style={BRIGHT}>Explorer</span>;
    case "threads":
      return <span style={BRIGHT}>Threads</span>;
    case "project":
      return (
        <>
          <span style={DIM}>{route.project} /</span>
          <span style={BRIGHT}>{route.page}</span>
        </>
      );
    case "lane":
      return (
        <>
          <span style={DIM}>{route.project} /</span>
          <span style={BRIGHT}>{route.lane}</span>
        </>
      );
    case "terminal": {
      if (!activeSession) return <span style={DIM}>No session</span>;
      const cfg = STATUS_CONFIGS[activeSession.status] || STATUS_CONFIGS.running;
      const suffix = tabRepoSuffix(activeSession.name, activeSession.repo);
      return (
        <>
          {isThread && lane ? (
            <LaneCrumb lane={lane} />
          ) : (
            <span style={DIM}>{isThread ? "Thread /" : "Shell /"}</span>
          )}
          <PulsingDot color={cfg.color} pulse={cfg.pulse} size={7} />
          <SessionName session={activeSession} onRename={onRename} />
          {suffix && <span style={{ ...DIM, ...T.caption }}>{suffix}</span>}
        </>
      );
    }
  }
}

/** SWIT-108: `<lane> /` in place of `Thread /` for a thread in a lane — the
 *  lane's name is the link to its page (requirement 2.1). */
function LaneCrumb({ lane }: { lane: LaneRef }) {
  return (
    <Button
      kind="quiet"
      size="sm"
      onClick={() => navigate({ screen: "lane", project: lane.project, lane: lane.name })}
      title={`Open the lane ${lane.name} (${lane.project})`}
    >
      {lane.name} /
    </Button>
  );
}

/** The session's name, double-click to rename in place — the tab strip's
 *  inline editor, relocated onto the breadcrumb. */
function SessionName({
  session,
  onRename,
}: {
  session: Session;
  onRename?: (id: string, newName: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(session.name);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [editing]);
  // Review of c178f2f, #7b: the auto-name from a page theme waits while this
  // box is open (its commit would write the old name back over it).
  useEffect(() => {
    if (!editing) return;
    noteTitleEditor(session.id, true);
    return () => noteTitleEditor(session.id, false);
  }, [editing, session.id]);

  const commit = () => {
    if (value.trim() && value.trim() !== session.name) {
      onRename?.(session.id, value.trim());
    }
    setEditing(false);
  };

  if (editing) {
    return (
      <input
        ref={inputRef}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === "Enter") commit();
          if (e.key === "Escape") setEditing(false);
        }}
        style={{
          ...T.bodySm,
          color: "var(--text-primary)",
          backgroundColor: "var(--border-subtle)",
          border: "1px solid var(--text-faint)",
          borderRadius: 3,
          padding: "1px 4px",
          outline: "none",
          width: Math.max(80, value.length * 7.5),
        }}
      />
    );
  }
  return (
    <span
      style={{ ...BRIGHT, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis" }}
      title={onRename ? "Double-click to rename" : undefined}
      onDoubleClick={() => {
        if (!onRename) return;
        setValue(session.name);
        setEditing(true);
      }}
    >
      {session.name}
    </span>
  );
}

/** Small text action in the bar's right end — same soft treatment as the
 *  status bar's chips; no new hue. */
function TextAction({
  label,
  title,
  onClick,
}: {
  label: string;
  title: string;
  onClick: () => void;
}) {
  return (
    <Button kind="quiet" onClick={onClick} title={title}>
      {label}
    </Button>
  );
}

/** The artifact panel's button — right end of the bar, mirroring the
 *  wordmark's side-menu toggle at the left end. Unchanged from the tab-bar
 *  era: it toggles the panel, or opens the `+` picker when the panel is
 *  empty (a toggle with nothing to show would be a dead affordance). */
function PanelButton({
  onClick,
  open,
  toggles,
}: {
  onClick: () => void;
  open: boolean;
  toggles: boolean;
}) {
  const title = open
    ? "Hide the artifact panel (Ctrl+Shift+P)"
    : toggles
      ? "Show the artifact panel (Ctrl+Shift+P)"
      : "Open an artifact in the panel — Ctrl+Shift+P toggles it once something is open";
  return <IconButton icon="panel" label={title} pressed={open} onClick={onClick} />;
}
