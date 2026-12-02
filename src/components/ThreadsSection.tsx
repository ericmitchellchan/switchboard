// Threads band of the workstation side menu — modelled on Ky's desktop
// sidebar (SWIT-56; `ky-desktop/src/ky/main/Sidebar.tsx`, THREADS section):
//
//     ⌄ Threads                      See all (N)  +
//     ● New thread
//     ● fix the fit queue                  reply
//
// The band owns its HEADER (SideMenu renders <ThreadsSection /> and nothing
// else for this band): the fold chevron and `Threads` fold the list, `See all`
// opens the history screen (`{screen:"threads"}`) and carries the ACTIVE
// count, and `+` drops a small anchored CHOOSER (0.5.2 — Eric: "What if I
// don't want switchboard?"): the merged registry+config repo list Ctrl+T's
// dialog reads, the current default target first and PRESELECTED (Enter = the
// old blind create, zero extra cost), the rest alphabetical, `no repo — shell
// in <dir>` last. The pick creates IMMEDIATELY — titled `New thread`, title
// into inline rename (threadStore.requestThreadRename). The full picker
// dialog stays on Ctrl+T.
//
// Rows are Ky's (ThreadRowView): 13px, the name takes the whole row, the repo
// is in the tooltip, the open thread is a filled pill, a thread that waits on
// the person says `reply` in amber, and the `⋯` menu shows on hover. The dot
// is the status colour; a dead row is the exited colour and clicking it
// revives.
//
// Every ACTIVE thread is listed (archived ones are what `See all` is for):
// live first, then most recent by last activity. The project GROUP
// HEADERS and the `shells` group render in FULL shell mode only
// (`?shell=full` / config `shell_mode`); both modes draw the same rows through
// threadStore.menuThreadRows, which is also what Ctrl+1–9 counts.
//
// Data flows from the threadStore singleton (useThreadsView); actions flow
// back through the registered ThreadActions bridge (App owns session
// creation/revival).

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { CSSProperties } from "react";
import type { AgentStatus, RepoConfig, Thread } from "../types";
import {
  useThreadsView,
  getThreadActions,
  activeThreads,
  selectMenuThreads,
  groupMenuThreads,
  selectShellSessions,
  threadRepoName,
  clearThreadRenameRequest,
  quickCreateWorkingDir,
  orderThreadRepoChoices,
  threadWaitsOnPerson,
} from "../lib/threadStore";
import type { ThreadCreateTarget } from "../lib/threadStore";
import type { MenuSession } from "../lib/threadStore";
import { questionMarkerTitle } from "../lib/pageStore";
import { navigate } from "../lib/route";
import { STATUS_CONFIGS } from "../lib/statusConfig";
import { getExplorerActions, useSessionRepos, quickThreadTarget, projectKeyForDir } from "../lib/explorer";
import { getRegistryProjects, refreshRepoKb, useRepoListings } from "../lib/repoListing";
import { laneEditProject } from "../lib/lanes";
import { sessionDirFor } from "../lib/devServer";
import { getActiveTabSession } from "../lib/panelStore";
import { getHomeDir } from "../lib/ipc";
import { useShellMode } from "../lib/shellMode";
import { T } from "../lib/typeScale";
import { ThreadLaneEditor, ThreadRowMenu, ThreadTitleEditor, threadMenuItems } from "./ThreadRowMenu";
import { ThreadRowView } from "./ThreadRowView";
import { PulsingDot } from "./PulsingDot";
import { Button, IconButton } from "./Buttons";
import { Icon } from "./icons";

/** SWIT-108: the reason a thread cannot join a lane (its folder is in no
 *  registry project), or null. Unknown while the registry has not loaded —
 *  the menu item stays choosable and the commit says so if it must. */
export const NO_PROJECT_LANE_HINT = "This thread's folder is in no registry project — a lane belongs to a project";

export function useThreadProject(thread: Pick<Thread, "workingDir" | "lane" | "laneProject">): { project: string | null; laneBlocked: string | null } {
  useRepoListings();
  useEffect(() => {
    refreshRepoKb();
  }, []);
  const projects = getRegistryProjects().projects;
  const resolved = projects ? projectKeyForDir(projects, thread.workingDir) : null;
  // Review of ec319c7, #4: a thread IN a lane can always open `lane…` (so
  // `no lane` works even when its folder no longer resolves), and the lanes
  // it offers are its lane's frozen project's — never a re-resolved one.
  const project = laneEditProject(thread, resolved);
  return { project, laneBlocked: project === null && projects && !resolved ? NO_PROJECT_LANE_HINT : null };
}

/** Dead rows use the EXITED status colour — read from statusConfig, the
 *  single source of truth, so a palette change lands here too. */
const EXITED_COLOR = STATUS_CONFIGS.exited.color;

/** The band's fold state, kept like the menu's other bands. */
const FOLD_KEY = "switchboard:sidemenu:threads";

function useThreadsFold(): [boolean, () => void] {
  const [open, setOpen] = useState<boolean>(() => {
    try {
      return localStorage.getItem(FOLD_KEY) !== "closed";
    } catch {
      return true;
    }
  });
  const toggle = useCallback(() => {
    setOpen((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(FOLD_KEY, next ? "open" : "closed");
      } catch {
        // ignore — the fold just won't persist
      }
      return next;
    });
  }, []);
  return [open, toggle];
}

export function ThreadsSection({ repos }: { repos: readonly RepoConfig[] }) {
  const view = useThreadsView();
  const bare = useShellMode() === "bare";
  const [open, toggleOpen] = useThreadsFold();

  // The rows: every ACTIVE thread (selectMenuThreads; live first, then recency).
  // ARCHIVED threads are not on this rail at all (increment E) and the header's
  // count is the ACTIVE count for the same reason — See all opens the history
  // screen's Active tab, and a total that included put-away threads would
  // promise rows that tab does not show.
  const active = activeThreads(view.threads);
  const shown = selectMenuThreads(view.threads, view.launched);
  // Full mode keeps the SWIT-46 grouping (a fold over the same selection).
  const groups = bare ? null : groupMenuThreads(view.threads, view.launched);

  // The `shells` group: tab sessions no thread record claims (a plain Ctrl+T
  // shell — the promote-on-claude rule). Full mode only (SWIT-55).
  const shells = bare ? [] : selectShellSessions(view.threads, view.menuSessions);

  const row = (t: Thread) => (
    <ThreadRow
      key={t.id}
      thread={t}
      live={view.launched.has(t.id)}
      booting={view.booting.has(t.id)}
      status={t.sessionId ? view.sessionStatuses[t.sessionId] : undefined}
      active={t.sessionId !== null && t.sessionId === view.activeSessionId}
      unread={view.unreadPosts[t.id] ?? 0}
      questions={view.openQuestions[t.id] ?? 0}
      unsent={view.unsentDecisions[t.id] ?? 0}
      renameRequested={view.renameRequest === t.id}
    />
  );

  return (
    <>
      <BandHeader total={active.length} repos={repos} open={open} onToggle={toggleOpen} />
      {open && (
        <div style={ROWS_STYLE}>
          {groups
            ? groups.map((g) => (
                <div key={g.project}>
                  <GroupHeader project={g.project} meta={g.liveCount > 0 ? `${g.liveCount} ●` : undefined} />
                  {g.threads.map((t) => row(t))}
                </div>
              ))
            : shown.map((t) => row(t))}
          {shells.length > 0 && (
            <div>
              <GroupHeader project="shells" meta={String(shells.length)} />
              {shells.map((s) => (
                <ShellRow key={s.id} session={s} active={s.id === view.activeSessionId} />
              ))}
            </div>
          )}
        </div>
      )}
    </>
  );
}

/** The rows sit 8px in from the sheet's edges, like Ky's rail. */
const ROWS_STYLE: CSSProperties = { padding: "0 8px" };

/** `⌄ Threads · See all (N) · +`. The fold chevron and the word fold the list;
 *  `See all` opens the history screen — reachable however short the list is —
 *  and `N` is the ACTIVE count (the history screen's Active tab). `+` creates
 *  directly through the actions bridge; nothing here knows how. */
export function BandHeader({
  total,
  repos,
  open,
  onToggle,
}: {
  total: number;
  repos: readonly RepoConfig[];
  open: boolean;
  onToggle: () => void;
}) {
  const [chooserOpen, setChooserOpen] = useState(false);
  const plusRef = useRef<HTMLButtonElement>(null);
  const openHistory = () => navigate({ screen: "threads" });
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 6,
        padding: "10px 12px 4px 19px",
      }}
    >
      {/* raw-button: the band's fold toggle, a chevron and the word `Threads` as one target */}
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        title={open ? "Fold the thread list" : "Show the thread list"}
        style={{
          ...T.subheading,
          display: "flex",
          alignItems: "center",
          gap: 6,
          flex: 1,
          minWidth: 0,
          padding: 0,
          background: "none",
          border: "none",
          color: "var(--text-primary)",
          cursor: "pointer",
          textAlign: "left",
        }}
      >
        <Icon name={open ? "chevron-down" : "chevron-right"} size={10} />
        Threads
      </button>
      <Button
        kind="quiet"
        size="sm"
        onClick={openHistory}
        title={`${total} active thread${total === 1 ? "" : "s"} — open the full history`}
      >
        See all <span style={{ color: "var(--text-muted)" }}>({total})</span>
      </Button>
      <IconButton
        ref={plusRef}
        icon="plus"
        size="sm"
        onClick={() => setChooserOpen((v) => !v)}
        label="New thread — choose a repo"
        aria-haspopup="listbox"
        aria-expanded={chooserOpen}
      />
      {chooserOpen && (
        <NewThreadChooser anchor={plusRef} repos={repos} onClose={() => setChooserOpen(false)} />
      )}
    </div>
  );
}

/** A project group's header line (full mode) — dim, smaller than a row,
 *  carrying the live count (`2 ●`) or the shell count. Not clickable: the
 *  rows are. */
function GroupHeader({ project, meta }: { project: string; meta?: string }) {
  return (
    <div
      style={{
        ...T.caption,
        display: "flex",
        alignItems: "center",
        padding: "6px 11px 1px",
        color: "var(--text-muted)",
        whiteSpace: "nowrap",
      }}
    >
      <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{project}</span>
      {meta && <span style={{ marginLeft: "auto", color: "var(--text-faint)" }}>{meta}</span>}
    </div>
  );
}

/** A plain shell's row (full mode) — no thread record, so no menu, no revive,
 *  no rename; clicking shows its tab (the same plain switch the Projects
 *  tree's `terminals` rows make, through the same bridge). */
function ShellRow({ session, active }: { session: MenuSession; active: boolean }) {
  const cfg = STATUS_CONFIGS[session.status] ?? STATUS_CONFIGS.idle;
  return (
    // raw-button: a side-menu row (status dot, name, folder) that switches to the shell's tab
    <button
      type="button"
      className={active ? "srow is-on" : "srow"}
      onClick={() => getExplorerActions()?.showSession(session.id)}
      title={`${session.name}\n${session.workingDir}`}
    >
      <span className="srow-dot">
        <PulsingDot color={cfg.color} pulse={false} size={6} />
      </span>
      <span className="srow-name">{session.name}</span>
      <span style={{ ...T.caption, flex: "none", color: "var(--text-dim)" }}>{shortDir(session.workingDir)}</span>
    </button>
  );
}

/** The cwd's tail, one segment — `~/projects` prints worse than `projects`
 *  helps at 218px, so one honest folder name. */
function shortDir(dir: string): string {
  const parts = dir.split(/[/\\]/).filter(Boolean);
  return parts[parts.length - 1] ?? dir;
}

function ThreadRow({
  thread,
  live,
  booting,
  status,
  active,
  unread,
  questions,
  unsent,
  renameRequested,
}: {
  thread: Thread;
  /** claude launched for this thread in THIS app run (create or revive). */
  live: boolean;
  booting: boolean;
  status: AgentStatus | undefined;
  active: boolean;
  /** Unread cross-thread posts (`↓ N`, SWIT-52). */
  unread: number;
  /** Open page questions: with the unsent count, what `reply` says it waits on. */
  questions: number;
  /** Decided-but-unsent answers. */
  unsent: number;
  /** threadStore asked for this row's title to open in rename (the header
   *  `+`, SWIT-56). Honoured once, then cleared. */
  renameRequested: boolean;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [laneEditing, setLaneEditing] = useState(false);
  const { project, laneBlocked } = useThreadProject(thread);
  const actions = getThreadActions();

  useEffect(() => {
    if (!renameRequested) return;
    setEditing(true);
    clearThreadRenameRequest(thread.id);
  }, [renameRequested, thread.id]);

  // Dead = no claude process behind the row (app restart, session exit, tab
  // close). The dot goes --st-exited; the click revives.
  const dead = !live;
  const dotColor =
    live && status ? STATUS_CONFIGS[status].color : EXITED_COLOR;
  // The amber `reply` mark: the thread waits on the person. Its tooltip says
  // on what — the page's open questions and unsent decisions, else the prompt.
  const waits = threadWaitsOnPerson({ live, status, openQuestions: questions, unsentDecisions: unsent });
  const replyTitle = questionMarkerTitle(questions, unsent) ?? "Waiting for your reply";

  const handleClick = () => {
    if (!actions) return;
    if (dead && !booting) actions.reviveThread(thread.id);
    else actions.openThread(thread.id);
  };

  // RENAME (Decision 4). A <button> may not contain an <input>, so the editing
  // row is a plain <div> with the SAME `.srow` look — identical geometry, no
  // gutter movement, and no invalid nesting. The row's click actions are
  // deliberately absent while editing: a click inside the box is a caret
  // placement, not "open this thread".
  if (editing || laneEditing) {
    return (
      <div className="srow is-on" style={{ cursor: "default" }}>
        <span className="srow-dot">
          <PulsingDot color={dotColor} pulse={false} size={6} />
        </span>
        {editing ? (
          <ThreadTitleEditor thread={thread} onDone={() => setEditing(false)} />
        ) : (
          <ThreadLaneEditor thread={thread} project={project} onDone={() => setLaneEditing(false)} />
        )}
      </div>
    );
  }

  return (
    <ThreadRowView
      title={thread.title}
      repo={threadRepoName(thread.workingDir)}
      active={active}
      dotColor={dotColor}
      pulse={live && status === "waiting"}
      reply={waits ? replyTitle : null}
      unread={unread}
      booting={booting}
      menuOpen={menuOpen}
      onClick={handleClick}
      onDoubleClick={() => setEditing(true)}
      // The `⋯` shows on hover and keyboard focus (CSS) and stays while its
      // menu is open — the pointer is over the menu by then, not the row.
      menu={
        <ThreadRowMenu
          ariaLabel="Thread actions"
          onOpenChange={setMenuOpen}
          items={threadMenuItems({
            thread,
            live,
            openVerb: false,
            onRename: () => setEditing(true),
            onLane: () => setLaneEditing(true),
            laneBlocked,
          })}
        />
      }
    />
  );
}

// ── The `+` chooser (0.5.2) ──────────────────────────────────────────────────
// Eric: "Every time I open a new thread, it automatically starts a session in
// switchboard. What if I don't want switchboard?" So the `+` asks — once,
// cheaply: the dropdown opens PRESELECTED on the current default target, so
// Enter (or a second click) is exactly the old blind create. Rows come from
// THE SAME merged registry+config list Ctrl+T's dialog reads
// (explorer.useSessionRepos); order is threadStore.orderThreadRepoChoices
// (default first, rest alphabetical, archived sunk) plus the trailing
// `no repo — shell in <dir>` row (the quick-create target). Creation goes
// through the SAME ThreadActions.createThreadNow machinery, now with a
// target; App's creatingThreadRef is the durable double-create guard and a
// local one-shot (NewThreadDialog's rule) stops the second gesture before it.
// BacklogPanel's dropdown is the pattern: portalled, fixed under the anchor,
// outside-mousedown closes, Esc closes, kit rows only.

const CHOOSER_WIDTH = 280;

function NewThreadChooser({
  anchor,
  repos,
  onClose,
}: {
  anchor: React.RefObject<HTMLButtonElement>;
  repos: readonly RepoConfig[];
  onClose: () => void;
}) {
  const view = useThreadsView();
  const { options, projects } = useSessionRepos(repos);
  const boxRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const [homeDir, setHomeDir] = useState("");

  useEffect(() => {
    getHomeDir()
      .then(setHomeDir)
      .catch(() => setHomeDir(""));
  }, []);

  // The default target and the tab's cwd are read ONCE, on open — the
  // dropdown is transient, and rows must not reshuffle under the pointer.
  // (The registry answer still lands async; the preselection effect below is
  // what keeps the marked row selected when it does.)
  /* eslint-disable react-hooks/exhaustive-deps */
  const defaultDir = useMemo(() => quickCreateWorkingDir(view.threads, view.activeSessionId), []);
  const tabDir = useMemo(() => sessionDirFor(getActiveTabSession()), []);
  /* eslint-enable react-hooks/exhaustive-deps */

  const { repos: ordered, defaultIsRepo } = useMemo(
    () => orderThreadRepoChoices(options, defaultDir),
    [options, defaultDir]
  );
  const quick = quickThreadTarget(projects, tabDir, homeDir);
  // The no-repo row: when the default target IS a repo this is the dialog's
  // quick target (tab cwd, else home) and selects `quick`; when it is not,
  // the row IS the default — it names the resolved dir and Enter runs exactly
  // the old `+` resolution (`default`).
  const quickPath = defaultIsRepo ? quick.path : (defaultDir ?? quick.path);
  const quickTarget: ThreadCreateTarget = defaultIsRepo ? { kind: "quick" } : { kind: "default" };
  const rowCount = ordered.length + 1;
  const defaultIndex = defaultIsRepo ? 0 : rowCount - 1;

  const [selected, setSelected] = useState(defaultIndex);
  const touchedRef = useRef(false);
  useEffect(() => {
    if (!touchedRef.current) setSelected(defaultIndex);
    else setSelected((prev) => Math.min(prev, rowCount - 1));
  }, [defaultIndex, rowCount]);

  // Anchored under the `+`; re-measured on resize. `position: fixed` because
  // the rail scrolls and clips (BacklogDropdown's rule).
  useLayoutEffect(() => {
    const measure = () => {
      const r = anchor.current?.getBoundingClientRect();
      if (!r) return;
      setPos({
        top: r.bottom + 4,
        left: Math.max(4, Math.min(r.left, window.innerWidth - CHOOSER_WIDTH - 4)),
      });
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [anchor]);

  useEffect(() => {
    if (pos) boxRef.current?.focus();
  }, [pos]);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (boxRef.current?.contains(t) || anchor.current?.contains(t)) return;
      onClose();
    };
    document.addEventListener("mousedown", onDown, true);
    return () => document.removeEventListener("mousedown", onDown, true);
  }, [anchor, onClose]);

  // One-shot like NewThreadDialog's: a double-Enter (or Enter + click) before
  // the portal unmounts must not reach createThreadNow twice.
  const submittedRef = useRef(false);
  const select = useCallback(
    (target: ThreadCreateTarget) => {
      if (submittedRef.current) return;
      submittedRef.current = true;
      getThreadActions()?.createThreadNow(target);
      onClose();
    },
    [onClose]
  );

  const targetAt = (i: number): ThreadCreateTarget => {
    const o = ordered[i];
    return o
      ? { kind: "repo", name: o.name, path: o.path, color: o.color, group: o.group }
      : quickTarget;
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    e.stopPropagation();
    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        touchedRef.current = true;
        setSelected((prev) => Math.min(prev + 1, rowCount - 1));
        break;
      case "ArrowUp":
        e.preventDefault();
        touchedRef.current = true;
        setSelected((prev) => Math.max(prev - 1, 0));
        break;
      case "Enter":
        e.preventDefault();
        select(targetAt(selected));
        break;
      case "Escape":
        e.preventDefault();
        onClose();
        break;
    }
  };

  if (!pos) return null;
  return createPortal(
    <div
      ref={boxRef}
      tabIndex={-1}
      role="listbox"
      aria-label="New thread — choose a repo"
      onKeyDown={onKeyDown}
      className="kpop"
      style={{
        position: "fixed",
        top: pos.top,
        left: pos.left,
        width: CHOOSER_WIDTH,
        maxHeight: "60vh",
        zIndex: 230,
        overflowY: "auto",
        fontFamily: "var(--font-ui)",
        padding: "4px 0",
        outline: "none",
      }}
    >
      {ordered.map((o, i) => (
        <ChooserRow
          key={`repo:${o.path}`}
          selected={selected === i}
          onSelect={() => select(targetAt(i))}
          onHover={() => {
            touchedRef.current = true;
            setSelected(i);
          }}
          dot={o.color}
          name={o.name}
          dim={o.archived}
          meta={defaultIsRepo && i === 0 ? "default" : undefined}
          title={o.path}
        />
      ))}
      <ChooserRow
        key="quick"
        selected={selected === rowCount - 1}
        onSelect={() => select(quickTarget)}
        onHover={() => {
          touchedRef.current = true;
          setSelected(rowCount - 1);
        }}
        dot={null}
        name={`no repo — shell in ${shortDir(quickPath) || "~"}`}
        meta={!defaultIsRepo ? "default" : undefined}
        title={quickPath}
        hairlineAbove={ordered.length > 0}
      />
    </div>,
    document.body
  );
}

/** One chooser row — the kit's list row (dot · name · dim meta), same
 *  geometry as a thread row, selection = the inset bar + `--bg-active`. */
function ChooserRow({
  selected,
  onSelect,
  onHover,
  dot,
  name,
  meta,
  dim,
  title,
  hairlineAbove,
}: {
  selected: boolean;
  onSelect: () => void;
  onHover: () => void;
  /** Repo colour; null = the quick row's dashed empty dot. */
  dot: string | null;
  name: string;
  /** `default` on the preselected row; nothing elsewhere. */
  meta?: string;
  dim?: boolean;
  title: string;
  hairlineAbove?: boolean;
}) {
  return (
    <div
      role="option"
      aria-selected={selected}
      onClick={onSelect}
      onMouseEnter={onHover}
      title={title}
      style={{
        ...T.bodySm,
        display: "flex",
        alignItems: "center",
        gap: 8,
        padding: "5px 12px",
        cursor: "pointer",
        background: selected ? "var(--glass-bg-on)" : "transparent",
        borderRadius: 8,
        color: dim ? "var(--text-dim)" : selected ? "var(--text-primary)" : "var(--text-secondary)",
        whiteSpace: "nowrap",
        borderTop: hairlineAbove ? "1px solid var(--glass-border)" : "none",
        marginTop: hairlineAbove ? 2 : 0,
      }}
    >
      <span
        style={{
          width: 8,
          height: 8,
          borderRadius: "50%",
          flex: "none",
          backgroundColor: dot ?? "transparent",
          border: dot ? "none" : "1px dashed var(--text-faint)",
          opacity: dim ? 0.4 : 1,
        }}
      />
      <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis" }}>
        {name}
      </span>
      {meta && <span style={{ ...T.caption, flex: "none", color: "var(--text-muted)" }}>{meta}</span>}
    </div>
  );
}
