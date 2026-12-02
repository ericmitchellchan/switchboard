import { useCallback, useEffect, useMemo, useRef, useState, lazy, Suspense, Component, Fragment } from "react";
import { flushSync } from "react-dom";
import type { CSSProperties, ReactNode } from "react";
import type { AgentStatus, Artifact, LaneRecord, RepoConfig, ScreenId, Session, Thread } from "./types";
import { TopBar } from "./components/TabBar";
import { Home } from "./components/Home";
import { SessionHeader, DevServerOffer } from "./components/SessionHeader";
import type { ThreadHeaderPanel } from "./components/ThreadHeaderView";
import { TerminalPane, cleanupSessionListeners } from "./components/TerminalPane";
import { StatusBar } from "./components/StatusBar";
import { ToastStack } from "./components/Toast";
import { TaskSidebar } from "./components/TaskSidebar";
import { SideMenu, useSideMenuVisibility } from "./components/SideMenu";
import { PaneContainer } from "./components/PaneContainer";
import { ConfirmDialog } from "./components/ConfirmDialog";
import { useSessions } from "./hooks/useSessions";
import { useKeyboardShortcuts } from "./hooks/useKeyboardShortcuts";
import { useToasts } from "./hooks/useToasts";
import { useTasks } from "./hooks/useTasks";
import { useSidebarState } from "./hooks/useSidebarState";
import { useConfig } from "./hooks/useConfig";
import { usePaneLayout } from "./hooks/usePaneLayout";
import { listen } from "@tauri-apps/api/event";
import { createSession, closeSession, restartSession, renameSession, clearSessionScrollback, getHomeDir, flashTaskbar, notify, confirmAppClose, openPipWindow, closePipWindow, isPipWindowOpen, writeToSession, loadThreads, claudeSessionExists, discoverClaudeSessions, onSessionOutput, kbReadDoc, kbWriteDoc, kbRoot, scrollbackRoot, threadsRoot, prepareThreadLaunch, threadMcpHealth, listThreadViews, readThreadFile, threadFilesStamp, writeThreadAnswer, appendConvention, writeThreadPost, saveTranscript, readBacklog, writeBacklog, takeBacklogInbox, takeJobsInbox, jobStart, jobStop, jobsSnapshot, jobNotify, jobsPost, watchesRead, watchSet, watchRemove, watchRun, watchRecord } from "./lib/ipc";
import { disposeTerminal, getTerminal, setTerminalConfig, recoverAllWebGL, clearAllTextureAtlases, getAllTerminalIds, refreshAllTerminalViews, clearSessionDirty, isSessionDirty, serializeForPip, plainTextTerminal, getSessionWriteCount, setTerminalScreenVisible, pasteIntoTerminal } from "./lib/terminal";
import { onPipReady, sendPipOutput, onPipSwitchSession, broadcastPipSessions, onPipClosing, sendPipHost } from "./lib/pipBridge";
import { bumpSessionGeneration, addSessionInputListener, getSessionGeneration } from "./lib/terminalRegistry";
import { TERMINAL_COLS, TERMINAL_ROWS } from "./lib/terminalGrid";
import {
  initThreadStore,
  remapThreadSessionsInStore,
  mergeThreads,
  parseThreadsFromDisk,
  parseLanesFromDisk,
  setThreadLane,
  renameLaneInStore,
  setLaneArchived,
  replaceLaneRecords,
  getLaneRecords,
  createThreadRecord,
  bindThreadSession,
  markThreadLaunched,
  clearThreadLaunched,
  isThreadLaunched,
  setThreadPrepared,
  threadPrepared,
  noteThreadPreparedOutside,
  prepFailureReason,
  markChatStarted,
  sameWorkingDir,
  promoteThreadRecord,
  unbindThread,
  renameThread,
  setThreadArchived,
  getThreads,
  threadRepoName,
  setThreadBooting,
  markThreadSessionExited,
  unbindThreadsForSession,
  deleteThread,
  getThreadById,
  findThreadBySessionId,
  launchCommand,
  createChatStartDetector,
  defaultThreadTitle,
  explicitThreadTitle,
  autoThreadTitle,
  titleFromFirstMessage,
  isTitleEditorOpen,
  requestThreadRename,
  quickCreateWorkingDir,
  publishSessionStatuses,
  registerThreadActions,
  waitForShellReady,
  tryBeginRevive,
  endRevive,
  menuThreadRows,
  getThreadsView,
  publishMenuSessions,
  publishThreadUnread,
  publishThreadQuestions,
  resolveThreadByQuery,
} from "./lib/threadStore";
import {
  briefCountsFor,
  canonicalLaneName,
  deriveLanes,
  findLane,
  isInLane,
  laneEditProject,
  laneFromPage,
  nextLaneBriefCaches,
  laneThreadDir,
  normalizeLaneName,
  planLaneRename,
  rollupThreads,
  threadLane,
  type LaneRef,
} from "./lib/lanes";
import { LaneView } from "./components/LaneView";
import type { ThreadCreateTarget } from "./lib/threadStore";
import {
  initPanelStore,
  initPanelSides,
  usePanelSide,
  setPanelThreadResolver,
  notePanelThreadBinding,
  ensurePageTab,
  isLocalhostUrlOpen,
  remapPanelSessions,
  removeSessionPanel,
  togglePanel,
  togglePanelMaximized,
  panelToggleAvailableFor,
  openArtifactPicker,
  publishActiveTabSession,
  registerPanelActions,
  artifactFor,
  artifactShortTitle,
  activeTabArtifact,
  describeArtifact,
  inheritPanel,
  getPanelWidth,
  usePanelIdentity,
  usePanelToggleAvailable,
  setPoppedOutArtifact,
  clearPoppedOutArtifact,
  usePoppedOutIdentity,
  // Increment H — panel-hosted terminals.
  openInPanel,
  isPanelOwnedSession,
  usePanelOwnedSessions,
  parkPanelSession,
  releasePanelSession,
  publishSessionLabels,
  flushTerminalTranscript,
  getActiveTabSession,
  // SWIT-79: sets + the turn-end next thing.
  showingArtifact,
  activatePageTab,
  isPreviewActive,
  SHELL_GAP,
  type NewPanelTerminal,
  type PanelActions,
  type SessionLabel,
} from "./lib/panelStore";
import { clearDevServerSession, setPreviewOpenCheck, sessionDirFor } from "./lib/devServer";
import { dirtyCount, flushDrafts } from "./lib/editor";
import {
  assembleLaunchContext,
  buildSpawnContextParts,
  type SpawnContextParts,
  refOptions,
  sanitizeForTypedLine,
  getKbRootForContext,
  setKbRootForContext,
  setScrollbackRootForContext,
  setThreadsRootForContext,
  type StandingDecisions,
} from "./lib/agentContext";
import { runPromotionPass, promotionPassReason, PROMOTION_POLL_MS } from "./lib/threadPromotion";
import { isOpenItem, isWaitingOnUser, type PageBrief } from "./lib/pageStore";
import { parsePageFile, parseAnswersFile, parseInboxFile, parseRetractedFile, mergePage, conventionLine, postTimes, countUnreadTimes, nextPassEntry, loadInboxSeen, markInboxSeen, countQuestionStates, requestPageFocus, inboxTypedLine, type ConventionEntry, type ThreadPassEntry } from "./lib/pageStore";
import { runJobsPass } from "./lib/jobs";
import { healthLaunchAt, nextToolsVerdict, TOOLS_DROPPED_REASON, type ToolsWatch } from "./lib/toolsHealth";
import { decideTurnSettle, offerNextThing, clearNextThingOffer } from "./lib/nextThing";
import { getCachedDocList, refreshDocList, resolveWithFreshKbDocs } from "./lib/kb";
import { requestReportAnchor } from "./lib/reportStore";
import { viewOwnerKey } from "./lib/viewStore";
import { parseSetsFile, setArtifactFor } from "./lib/artifactSets";
import { repoFileOpens, showTargetFor, showsPass } from "./lib/showIntent";
import { explorerProjects, explorerRead, registerExplorerActions, quickThreadTarget, sessionRepoOptions, useSessionRepos, projectKeyForDir, projectPlaceForDir, isPathInside } from "./lib/explorer";
import {
  configureBacklogIO,
  initBacklog,
  drainBacklogInbox,
  flushBacklogWrites,
  backlogAddLink,
  backlogItemForThread,
  backlogThreadTitle,
  getBacklogItems,
} from "./lib/backlogStore";
import { noteScanWriteCount, pruneThreadScan, scanThreadTranscript } from "./lib/evidenceScan";
import { batchSendTarget, flushAllViewNotes } from "./lib/viewNotes";
import { consumeDropClaim, DROP_CLAIM_DEFER_MS, stagePastedBase64 } from "./lib/attachments";
import { isBare } from "./lib/shellMode";
import { parsePinsFile, pinsForDoc, pinTargetFor, surfacePinTargetFor } from "./lib/pins";
import { configurePinsIO, getPinsFile } from "./lib/pinsStore";
import { ArtifactPanel, CRUMB_TONE } from "./components/ArtifactPanel";
import { NewThreadDialog } from "./components/NewThreadDialog";
import { DocView } from "./components/kb/DocView";
import { ExplorerView } from "./components/ExplorerView";
import { BackButton } from "./components/BackButton";
import { Button } from "./components/Buttons";
import { ThreadsScreen } from "./components/ThreadsScreen";
import { ProjectView } from "./components/ProjectView";
import { findSurface } from "./surfaces/registry";
import { useRoute, navigate, readRouteFromUrl, getNavState, replaceRoute } from "./lib/route";
import {
  loadWorkspaceFromStorage,
  buildSavedWorkspace,
  saveWorkspaceToStorage,
  saveAllScrollbacks,
  saveThreadsToDisk,
  startPeriodicSave,
  stopPeriodicSave,
} from "./lib/workspace";
import { remapSessionIds, getMaxPaneIdNumber, setPaneIdCounter, closePane, getVisibleSessionIds } from "./lib/paneLayout";
import type { PaneNode } from "./lib/paneLayout";
import {
  toggleComposer,
  isComposerVisible,
  composeSend,
  deliverComposed,
  afterPendingSends,
  onComposerSend,
  parseThreadPost,
} from "./lib/composer";
import { focusComposerFor, insertIntoComposer, isChatShownFor } from "./lib/chatView";
import { markSessionResumed, forgetResumeHeal } from "./lib/resumeHealRunner";
import { initTaskDetector, destroyTaskDetector } from "./lib/taskDetector";
import { startUpdater, registerPreRelaunchFlush } from "./lib/updater";
import { log, initLogger } from "./lib/logger";
import "@xterm/xterm/css/xterm.css";

// Pins sidecar IO, wired at MODULE scope — before any render, so the first
// WireframeView to mount can never find the store unwired (an effect would be
// too late). The store owns sharing + scheduling; these are the only two file
// operations it performs.
configurePinsIO({ read: kbReadDoc, write: kbWriteDoc });
// SWIT-64: the backlog's three IPC calls — the app is backlog.json's only
// writer; the take is how the agent's inbox reaches it.
configureBacklogIO({ read: readBacklog, write: writeBacklog, takeInbox: takeBacklogInbox });

// SWIT-47: the panel is per-THREAD. panelStore resolves a session to its
// thread through this injected lookup (it must not import threadStore); a
// session with no thread record keys a transient shell panel. Module scope
// for the same reason as the pins IO above.
setPanelThreadResolver((sessionId) => findThreadBySessionId(sessionId)?.id ?? null);

function shouldConfirmSessionClose(session: Session): boolean {
  if (session.status === "running" || session.status === "waiting") return true;
  if (isSessionDirty(session.id)) return true;
  return false;
}

function sessionConfirmMessage(session: Session): string {
  if (session.status === "running") {
    return `"${session.name}" is currently running. Closing will end the session and lose any in-progress work.`;
  }
  if (session.status === "waiting") {
    return `"${session.name}" is waiting for input. Closing will end the session.`;
  }
  return `"${session.name}" has unsaved output. Close anyway?`;
}

// ── Thread shell-ready detection (T5) ────────────────────────────────────────
// The wait logic (first ACCEPTED output chunk + settle, capped fallback —
// full reasoning and the generation-filter rules live on
// threadStore.waitForShellReady) is pure and injected; this adapter binds it
// to the session's Tauri output events and the registry's current spawn
// generation, so a restart's dying old-reader chunks can't fake "shell
// ready" on revive-into-an-exited-tab.

function waitForSessionShellReady(sessionId: string): Promise<void> {
  return waitForShellReady({
    subscribe: (cb) => onSessionOutput(sessionId, (_data, gen) => cb(gen)),
    expectedGen: () => getSessionGeneration(sessionId),
  });
}

// ── Panel context for a spawn (T8 / A4, seam 1) ──────────────────────────────
// What the launching tab's panel shows, as the sanitized one-liner that rides
// in `--append-system-prompt`. Derived from the TARGET TAB's own panel
// (panelStore is per-TAB), which is what makes the sentence TRUE by
// construction: a tab with no panel makes no claim and the flag is omitted
// entirely. It describes the tab's ACTIVE artifact (artifactFor) — with a
// strip of several open, the honest sentence is about the one on screen.
// BOTH spawn paths can be rich — revive restores the tab's panel
// from workspace v4, and create INHERITS the panel the user launched from
// (A5: handleCreateThread → panelStore.inheritPanel) — so a `+ new thread`
// started beside an open spec tells the new claude process what is on screen
// next to it, and the claim is true because the panel really is open there.
//
// Re-derived at EVERY spawn (never cached on the thread record): stale context
// dies with the session instead of following a conversation around forever.
//
// Never throws and never blocks the launch: a missing/unreadable sidecar just
// means zero pins.
async function resolveSpawnContext(sessionId: string, threadId: string): Promise<SpawnContextParts> {
  // A SET announces the member it is SHOWING (SWIT-79) — a frame is not on
  // screen, its current item is.
  const raw = artifactFor(sessionId);
  const artifact = raw ? showingArtifact(raw) : null;
  // SWIT-64: the backlog item this thread was opened from, found by the
  // item's `thread` link at EVERY spawn (a revive still carries it). With no
  // panel the sentence stands alone; with one it follows the panel clause.
  const item = backlogItemForThread(threadId);
  const backlogItem = item ? { id: item.id, text: item.text } : null;
  if (!artifact) return buildSpawnContextParts(null, 0, { backlogItem });
  let pinCount = 0;
  // Both FILE kinds can carry pins now: a KB doc's sidecar sits next to it, a
  // repo file's is mirrored into the hidden `_repo-pins/` KB tree. pinTargetFor
  // is the one place that knows which — and it reads out of the KB either way,
  // so the lookup below is unchanged.
  // A `session` artifact has no file and no pins, but it DOES have a ref now
  // (its transcript mirror — see agentContext.artifactRef). Flush it first, so
  // the sentence the new thread boots with points at a file that already
  // contains what the panel terminal has printed rather than at whatever the
  // periodic save last happened to write.
  if (artifact.kind === "session") {
    await flushTerminalTranscript(artifact.sessionId);
    return buildSpawnContextParts(artifact, 0, {
      ...refOptions(),
      sessionName: artifactShortTitle(artifact),
      backlogItem,
    });
  }
  if (artifact.kind === "kb-doc" || artifact.kind === "repo-file" || artifact.kind === "surface") {
    // A SURFACE files its pins per project (Inc 3d); the two file kinds keep
    // their sidecar / mirror. Same shared-record-first lookup for all three.
    const { sidecarPath, docKey } =
      artifact.kind === "surface" ? surfacePinTargetFor(artifact) : pinTargetFor(artifact);
    // Prefer the SHARED record when a view has it loaded: it is the same
    // record every mount edits and it is newer than disk during the write
    // debounce, so a pin placed a moment ago is counted instead of missed.
    // Only fall back to disk when nothing has the sidecar open.
    const shared = getPinsFile(sidecarPath);
    if (shared) {
      pinCount = pinsForDoc(shared, docKey).length;
    } else {
      try {
        const text = await kbReadDoc(sidecarPath);
        pinCount = pinsForDoc(parsePinsFile(text), docKey).length;
      } catch {
        // No sidecar for this doc (kb_read_doc errors on missing files) — the
        // artifact still gets announced, just without a pin clause.
      }
    }
  }
  return buildSpawnContextParts(artifact, pinCount, {
    ...refOptions(),
    // A surface's anchor vocabulary is the PAGE's (registry pinHint).
    anchorHint:
      artifact.kind === "surface" ? (findSurface(artifact.project, artifact.page)?.pinHint ?? null) : null,
    backlogItem,
  });
}

type ConfirmState = {
  open: boolean;
  title: string;
  message: string;
  /** Verb on the destructive button. Omitted = ConfirmDialog's "Close"
   *  default, which is right for the session-close callers but not for a
   *  delete — the button must name what it actually does. */
  confirmLabel?: string;
  /** Omitted = Enter confirms (the session-close default). Thread delete
   *  passes false so the destructive button cannot be fired by reflex —
   *  increment E, Decision 3. */
  enterConfirms?: boolean;
  /** Non-destructive alternatives (increment H): the panel-terminal close
   *  guard has three real outcomes, and two buttons could only offer them by
   *  lying about one. */
  extraActions?: Array<{ label: string; onClick: () => void }>;
  onConfirm: () => void;
};

const CLOSED_CONFIRM: ConfirmState = {
  open: false,
  title: "",
  message: "",
  onConfirm: () => {},
};

export default function App() {
  const sessionCounterRef = useRef(0);
  const homeDirRef = useRef("");

  const config = useConfig();

  // Apply config font settings to terminal module
  useEffect(() => {
    setTerminalConfig({ fontSize: config.font_size, fontFamily: config.font });
  }, [config.font, config.font_size]);

  const {
    sessions,
    activeSessionId,
    waitingCount,
    addSession,
    removeSession,
    renameSession: renameSessionLocal,
    updateSessionStatus,
    switchToSession: switchToSessionDirect,
    switchRelative,
    bulkSetSessions,
    // A panel terminal is a real session that is deliberately NOT in the tab
    // bar (increment H), so every "which tab now?" decision inside the hook —
    // Ctrl+1…9, Ctrl+[ / ], the next tab after a close — has to step over it.
    // The predicate reads the panel store, which is current the instant a
    // mutation lands, so `promote to tab` can release ownership and switch to
    // the promoted session in the same breath.
  } = useSessions(useCallback((s: Session) => !isPanelOwnedSession(s.id), []));

  // SWIT-64: what the top bar's To-dos needs — the registry's live project
  // keys (the tag chip's cycle) and the ACTIVE thread's project (the quick-add
  // default). The registry fetch is the SAME hook both repo dialogs use; an
  // unanswered registry degrades to no tags, never to a blocked add.
  const sessionRepos = useSessionRepos(config.repos);
  // SWIT-108: the registry list for callbacks that must not re-arm on it (the
  // 5s pass reads it to name a thread's project when the agent asks for a
  // lane). Null until the registry has answered.
  const registryProjectsRef = useRef(sessionRepos.projects);
  registryProjectsRef.current = sessionRepos.projects;
  const registryFailedRef = useRef(sessionRepos.failed);
  registryFailedRef.current = sessionRepos.failed;
  const backlogProjects = useMemo(
    () => (sessionRepos.projects ?? []).filter((p) => p.status !== "archived").map((p) => p.key),
    [sessionRepos.projects]
  );
  const backlogDefaultProject = useMemo(() => {
    const thread = activeSessionId ? findThreadBySessionId(activeSessionId) : undefined;
    const dir = thread?.workingDir ?? sessionDirFor(activeSessionId);
    return dir ? projectKeyForDir(sessionRepos.projects ?? [], dir) : null;
    // sessions: a promotion binds a thread to the active tab without changing
    // activeSessionId.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSessionId, sessions, sessionRepos.projects]);

  // Sessions the TAB BAR and the PANE TREE may show: everything the panel does
  // not own. This is the load-bearing half of the one-live-view invariant —
  // the single-pane branch below mounts EVERY session it is given, so a
  // panel-owned session left in this list would be mounted twice and the
  // registry would have to arbitrate a steal.
  const panelOwnedSessions = usePanelOwnedSessions();
  const tabSessions = useMemo(
    () => (panelOwnedSessions.size === 0 ? sessions : sessions.filter((s) => !panelOwnedSessions.has(s.id))),
    [sessions, panelOwnedSessions]
  );

  const { toasts, addToast, dismissToast, dismissBySessionId } = useToasts();
  const { activeTasks, completedTasks, addTask, addAutoTask, resolveByFingerprint, toggleTask, removeTask, clearCompleted, clearAll, clearAutoTasks } = useTasks();
  const { sidebarState, cycleSidebar: rawCycleSidebar } = useSidebarState();
  const paneLayout = usePaneLayout();

  // ── Workstation navigation (T4) ──
  // Route state lives in the URL via src/lib/route.ts; the side menu is
  // additive chrome (hidden by default, Ctrl+Shift+B).
  const route = useRoute();
  const [sideMenuVisible, toggleSideMenu] = useSideMenuVisibility();

  // Grow-only keep-alive activation cache: a screen mounts on its first visit
  // and never unmounts (bounded by KEEP_ALIVE_SCREENS). Mutating a ref during
  // render for a memo cache is a supported React pattern — the same render
  // pass that adds a screen paints it. "terminal" is pre-seeded so the
  // workspace (sessions, xterm instances) always mounts at boot even when a
  // deep link lands on another screen.
  const activatedScreensRef = useRef<Set<ScreenId>>(new Set(["terminal"]));
  if (isKeepAliveScreen(route.screen)) activatedScreensRef.current.add(route.screen);
  const activatedScreens = activatedScreensRef.current;

  // T6: the kb screen's open doc. Route-driven while kb is active; while
  // hidden (keep-alive display:none) the last kb route keeps the prop STABLE
  // so the mounted screen doesn't unmount its DocView mid-hide (which would
  // drop scroll position and force a re-read on return). getNavState() is
  // safe to read during render — useRoute() already subscribes App to the
  // same store, and lastByScreen only changes on navigation.
  const lastKbRoute = getNavState().lastByScreen.kb;
  const kbDoc =
    route.screen === "kb"
      ? route.doc
      : lastKbRoute?.screen === "kb"
        ? lastKbRoute.doc
        : undefined;

  // Defensive: resync the store if something external mutates history. NOTE
  // writeRouteToUrl only ever replaceState's — no BROWSER history entries are
  // pushed, so Alt+Left has nothing to pop; the working back affordance is the
  // store's own stack, driven by `navigateBack` from the full-width screens'
  // BackButton (increment G). This listener stays a defensive resync, and
  // `navigate`'s same-route dedupe makes it a cheap no-op when nothing moved.
  useEffect(() => {
    const onPop = () => navigate(readRouteFromUrl());
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  // Screen-level WebGL policy (T11): a non-terminal route hides the whole
  // pane tree behind a screen-level display:none that TerminalPane's visible
  // prop never sees — treat every pane as hidden for WebGL purposes so KB /
  // Explorer visits don't keep GPU contexts alive; returning re-enables and
  // repaints (terminal.ts#setTerminalScreenVisible).
  useEffect(() => {
    setTerminalScreenVisible(route.screen === "terminal");
  }, [route.screen]);

  // No wrapper needed — a pane resize never refits the (pinned) terminal, and
  // TerminalPane debounces the one re-sync it asks for (150ms), which coalesces
  // the ResizeObserver events that fire during the sidebar width transition.
  const cycleSidebar = rawCycleSidebar;

  const [searchOpen, setSearchOpen] = useState(false);
  const [newSessionDialogOpen, setNewSessionDialogOpen] = useState(false);
  // Session id for a toast that belongs to NO session (a spawn that failed —
  // there is nothing to focus). ToastStack's click handler skips it.
  const NO_SESSION = "";
  // How many projects the REGISTRY knows (increment B). The repo picker now
  // offers registry projects merged with config.repos, so "is there anything
  // to pick from?" can no longer be answered by config.repos alone — with an
  // empty config.json the twelve registry projects would be unreachable from
  // Ctrl+T. One cheap read of registry.json at boot; a failure just leaves the
  // old config-only gate in force.
  const [registryProjectCount, setRegistryProjectCount] = useState(0);
  const [newThreadDialogOpen, setNewThreadDialogOpen] = useState(false);
  const [confirmState, setConfirmState] = useState<ConfirmState>(CLOSED_CONFIRM);
  const [pipSessionId, setPipSessionId] = useState<string | null>(null);
  const pipSessionIdRef = useRef<string | null>(null);
  pipSessionIdRef.current = pipSessionId;
  // Cleanup hooks for the active PiP router. The router is wired in
  // handleTogglePip BEFORE the floating window opens — that way the pip:ready
  // signal can never arrive before main is listening, and PTY chunks are
  // sequenced through main so PiP and main render the same byte stream.
  const pipRouterCleanupRef = useRef<(() => void) | null>(null);
  /** An "open terminal here" spawn is in flight (double-submit guard). */
  const openTerminalBusyRef = useRef(false);

  // Active chatStarted detectors, keyed by session id (T5). Entries are
  // removed when the detector fires, when a revive re-arms the same session,
  // and in destroySession — a session closed before its first turn would
  // otherwise leak its entry here forever (the registry's own listener set is
  // already cleared by disposeTerminal; this map is App's bookkeeping).
  const chatDetectorRemoversRef = useRef(new Map<string, () => void>());

  const closeConfirm = useCallback(() => {
    setConfirmState((prev) => ({ ...prev, open: false }));
  }, []);

  // Throttle notifications: don't re-notify the same session within 30s
  const lastNotifyRef = useRef(new Map<string, number>());

  const sessionsRef = useRef(sessions);
  sessionsRef.current = sessions;

  const activeIdRef = useRef(activeSessionId);
  activeIdRef.current = activeSessionId;
  // Which side the ACTIVE TAB keeps its panel on (SWIT-33) — drives the
  // pane-tree row's direction on the terminal screen.
  const panelSide = usePanelSide(activeSessionId);

  const effectiveActiveIdRef = useRef<string | null>(null);

  // When active session changes via tab bar, sync with pane layout
  const switchToSession = useCallback(
    (sessionId: string) => {
      log.info(`Switch to session id=${sessionId}`);
      // Any "show me this session" intent (tab click, toast, task sidebar)
      // implies the terminal screen (T4) — otherwise the switch would happen
      // invisibly behind KB/Explorer.
      if (getNavState().route.screen !== "terminal") navigate({ screen: "terminal" });
      switchToSessionDirect(sessionId);
      dismissBySessionId(sessionId);
      if (paneLayout.root) {
        paneLayout.focusOrSwapSession(sessionId);
      }
    },
    [switchToSessionDirect, dismissBySessionId, paneLayout]
  );

  // Reinit pane layout when root becomes null but sessions still exist
  // (e.g. closing the only pane via tab X button leaves root=null)
  useEffect(() => {
    // TAB sessions, not all sessions: a workspace whose only shells are panel
    // terminals has nothing for the pane tree to hold, and seeding it with one
    // would mount that terminal a second time.
    if (!paneLayout.root && activeSessionId && tabSessions.length > 0 && !isPanelOwnedSession(activeSessionId)) {
      log.warn(`Pane layout root is null but ${tabSessions.length} tab sessions exist — reinitializing with id=${activeSessionId}`);
      paneLayout.initLayout(activeSessionId);
    }
  }, [paneLayout.root, activeSessionId, tabSessions.length, paneLayout]);

  // Derive active session from focused pane when split
  const effectiveActiveSessionId = paneLayout.isSplit
    ? paneLayout.focusedSessionId ?? activeSessionId
    : activeSessionId;

  effectiveActiveIdRef.current = effectiveActiveSessionId;

  // Helper: create a session and return its info
  const doCreateSession = useCallback(
    async (name: string, repo: string, workingDir: string, repoColor?: string, group?: string) => {
      // A new session always lands on the terminal screen (T4) — the new tab
      // would otherwise be hidden behind the active KB/Explorer screen.
      if (getNavState().route.screen !== "terminal") navigate({ screen: "terminal" });
      const info = await createSession(name, repo, workingDir);
      addSession({ ...info, status: "idle", repoColor, group });
      initTaskDetector(info.id);
      return info;
    },
    [addSession]
  );

  useEffect(() => {
    let cancelled = false;
    explorerProjects()
      .then((list) => {
        if (!cancelled) setRegistryProjectCount(list.length);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  /** Is there anything for the repo picker to offer beyond a plain shell? */
  const repoPickerAvailable = config.repos.length > 0 || registryProjectCount > 0;

  // KNOWN, DELIBERATE divergence from acceptance criterion 3's first clause
  // ("opening a new shell tab does NOT close or blank the panel"): panel state
  // is per-TAB (Decision 1, resolved AFTER that criterion was written), so a
  // brand-new shell has no panel and the panel visually disappears until you
  // switch back — the binding is intact, it just isn't this tab's. Only the
  // THREAD create path inherits (handleCreateThread → inheritPanel), because
  // there the inheritance also makes the spawn-context sentence true. Do not
  // "fix" this by making Ctrl+T inherit without deciding that a plain shell
  // should carry the previous tab's artifact — that is a product call, not a
  // bug.
  const handleNewTab = useCallback(async () => {
    if (repoPickerAvailable) {
      setNewSessionDialogOpen(true);
      return;
    }
    sessionCounterRef.current++;
    const name = `Shell ${sessionCounterRef.current}`;
    try {
      const info = await doCreateSession(name, "", homeDirRef.current);
      if (!paneLayout.root) {
        paneLayout.initLayout(info.id);
      } else {
        paneLayout.focusOrSwapSession(info.id);
      }
    } catch (err) {
      log.error(`Failed to create session: ${err}`);
    }
  }, [doCreateSession, repoPickerAvailable, paneLayout]);

  const handleCreateSession = useCallback(
    async (name: string, repo: string, workingDir: string, repoColor?: string, group?: string) => {
      setNewSessionDialogOpen(false);
      try {
        const info = await doCreateSession(name, repo, workingDir, repoColor, group);
        if (!paneLayout.root) {
          paneLayout.initLayout(info.id);
        } else {
          paneLayout.focusOrSwapSession(info.id);
        }
      } catch (err) {
        // A spawn failure used to be log-only. That was survivable for the
        // DIALOG (which closes, so you see it did nothing) but not for the
        // Explorer's `>_`, where a renamed or deleted repo turns the
        // affordance into a click that silently does nothing at all.
        log.error(`Failed to create session: ${err}`);
        addToast(NO_SESSION, `Cannot open ${name}`, String(err));
      }
    },
    [doCreateSession, paneLayout, addToast]
  );

  // Tear down a session: terminal, PTY, scrollback, listeners, state.
  // Caller is responsible for any pane-layout changes BEFORE invoking this.
  // If the session is currently in PiP, closes the floating window first.
  const destroySession = useCallback(async (id: string) => {
    if (pipSessionIdRef.current === id) {
      log.info(`Closing PiP window for disposing session id=${id}`);
      try {
        await closePipWindow();
      } catch (e) {
        log.warn(`Failed to close PiP window during session disposal: ${e}`);
      }
      pipRouterCleanupRef.current?.();
      pipRouterCleanupRef.current = null;
      setPipSessionId(null);
    }
    log.info(`Destroying session id=${id}`);
    destroyTaskDetector(id);
    cleanupSessionListeners(id);
    disposeTerminal(id);
    try {
      await closeSession(id);
      clearSessionScrollback(id).catch(() => {});
    } catch {
      // PTY may already be gone
    }
    removeSession(id);
    // PANEL FIRST, THEN UNBIND (SWIT-47 review finding 1) — removeSessionPanel
    // resolves the session's owner key through the thread binding, and its
    // thread branch (keep the strip for the revive, PARK its terminals) only
    // runs while that binding still exists. Severing first re-keyed every
    // thread tab as a shell, so a panel dev server was never parked and became
    // unreachable. Any PANEL TERMINALS in the strip are parked rather than
    // killed: they keep running and stay reachable from any tab's `+`.
    removeSessionPanel(id);
    // Closing a thread's TAB kills the session but NOT the thread — the
    // binding is severed and the side menu shows the revive chip.
    unbindThreadsForSession(id);
    // If THIS session was itself a panel terminal, the panel stops owning it in
    // the same batch as removeSession below — never before, or the pane tree
    // would mount a session that is already disposed.
    releasePanelSession(id);
    // Same for its dev-server detection state (increment F): the tail buffer,
    // the already-offered URLs and the cwd all die with the tab. Session ids
    // are never reused, so nothing would ever read them again.
    clearDevServerSession(id);
    // Drop any un-fired chatStarted detector bookkeeping for the session
    // (closed before its first turn). The registry listener itself died with
    // disposeTerminal; calling the stale remover is a harmless no-op.
    chatDetectorRemoversRef.current.get(id)?.();
    chatDetectorRemoversRef.current.delete(id);
    // The turn-end seam's previous-status entry dies with the session too
    // (ids are never reused; a leftover would only grow the map).
    prevStatusRef.current.delete(id);
    void saveThreadsToDisk();
  }, [removeSession]);

  const handleCloseTab = useCallback(async () => {
    const id = effectiveActiveIdRef.current;
    if (!id) return;
    const session = sessionsRef.current.find((s) => s.id === id);
    if (!session) return;

    const focusedPaneId = paneLayout.focusedPaneId;
    const root = paneLayout.root;

    // Pre-compute whether the session would still be visible in another pane
    // after closing the focused one — that branch never disposes the session,
    // so it never needs confirmation.
    let sessionStillVisible = false;
    if (root && focusedPaneId) {
      const newRoot = closePane(root, focusedPaneId);
      if (newRoot) {
        sessionStillVisible = getVisibleSessionIds(newRoot).includes(id);
      }
    }

    const performClose = () => {
      log.info(`Close active tab id=${id} paneId=${focusedPaneId} sessions=${sessionsRef.current.length}`);
      if (focusedPaneId) {
        paneLayout.close(focusedPaneId);
      }
      if (sessionStillVisible) {
        log.debug(`Session id=${id} still visible in another pane, keeping alive`);
      } else {
        void destroySession(id);
      }
    };

    if (!sessionStillVisible && shouldConfirmSessionClose(session)) {
      setConfirmState({
        open: true,
        title: "Close session?",
        message: sessionConfirmMessage(session),
        onConfirm: () => {
          closeConfirm();
          performClose();
        },
      });
      return;
    }

    performClose();
  }, [paneLayout, destroySession, closeConfirm]);

  // (The per-tab × close went with the tab strip — Ctrl+W closes the active
  // session, and a thread row's ⋯ menu covers the rest.)

  const handleClosePane = useCallback(() => {
    // Close pane but keep session alive
    if (!paneLayout.root || !paneLayout.focusedPaneId) return;
    paneLayout.close(paneLayout.focusedPaneId);
  }, [paneLayout]);

  // (The split-creation handlers retired with the split chords — SWIT-45. A
  // restored workspace can still HOLD a split; PaneContainer renders it and
  // Ctrl+Shift+W unwinds it, but nothing creates a new one.)

  const handleSessionExited = useCallback(
    (sessionId: string) => {
      const session = sessionsRef.current.find((s) => s.id === sessionId);
      log.info(`Session exited id=${sessionId} name=${session?.name ?? "?"}`);
      updateSessionStatus(sessionId, "exited");
      // A bound thread stays (tab binding kept — the exit tail is readable
      // there) but is no longer live: its row shows the revive chip.
      markThreadSessionExited(sessionId);
    },
    [updateSessionStatus]
  );

  const handleRestartSession = useCallback(
    async (sessionId: string) => {
      const session = sessionsRef.current.find((s) => s.id === sessionId);
      if (!session) return;

      log.info(`Restarting session id=${sessionId} name=${session.name}`);

      // Clean up old listeners and terminal state
      cleanupSessionListeners(sessionId);
      const inst = getTerminal(sessionId);
      if (inst) {
        inst.terminal.clear();
      }
      // Clear stale dirty flag so the next periodic save doesn't write
      // pre-restart scrollback for a now-cleared terminal.
      clearSessionDirty(sessionId);

      // Re-init task detector for fresh detection
      destroyTaskDetector(sessionId);
      initTaskDetector(sessionId);

      // Bump the expected spawn generation BEFORE the invoke: the old PTY is
      // killed inside restart_session, so by the time any new-generation
      // event can exist the registry already expects it — and the old reader
      // thread's dying output/exited events (stamped with the previous gen)
      // are dropped whenever they trickle in, instead of stamping garbage
      // above the new prompt or re-latching the fresh session as exited.
      const gen = bumpSessionGeneration(sessionId);

      try {
        // Spawn the new PTY at the live terminal's grid — the pinned one
        // (terminalGrid.ts; ipc fills it in if the instance is gone). The
        // PTY must start there: nothing resizes it afterwards.
        await restartSession(
          sessionId,
          session.name,
          session.repo,
          session.working_dir,
          inst?.terminal.cols,
          inst?.terminal.rows,
          gen,
        );
        updateSessionStatus(sessionId, "idle");
      } catch (err) {
        log.error(`Failed to restart session id=${sessionId}: ${err}`);
      }
    },
    [updateSessionStatus]
  );

  // ── Threads (T5) ───────────────────────────────────────────────────────────

  // Arm the chatStarted detector on the thread's session. Fires on the first
  // REAL user turn (Enter with content, outside a bracketed paste — see
  // createChatStartDetector) and then disarms itself. The seam is the
  // registry's additive input-listener channel: it observes the exact onData
  // stream the PTY receives, without touching the once-only PTY wiring or
  // TerminalPane's SessionHooks slot. Our own launch line goes through
  // writeToSession (IPC), NOT xterm onData, so it can never trip the detector.
  const armChatStartDetector = useCallback((sessionId: string, threadId: string) => {
    // Disarm any previous detector on this session first — a revive that
    // reuses the bound tab (restart path) would otherwise stack listeners,
    // because the terminal instance (and thus the registry's listener set)
    // survives in-place restarts.
    chatDetectorRemoversRef.current.get(sessionId)?.();
    const detect = createChatStartDetector();
    const remove = addSessionInputListener(sessionId, (data) => {
      if (!detect(data)) return;
      remove();
      chatDetectorRemoversRef.current.delete(sessionId);
      log.info(`Thread first real turn — chatStarted id=${threadId}`);
      markChatStarted(threadId);
      // Critical-field flush: losing chatStarted to a crash inside the 30s
      // periodic window would make the next revive relaunch fresh instead of
      // resuming (the conversation exists on disk but we'd forget it does).
      void saveThreadsToDisk();
    });
    chatDetectorRemoversRef.current.set(sessionId, remove);
  }, []);

  // Type the thread's claude launch line into its (shell) session once the
  // shell is ready. Never exec claude directly — the shell-then-type path is
  // the cross-platform-proven one.
  //
  // The --resume vs --session-id choice is GROUND TRUTH: claude_session_exists
  // checks whether the transcript .jsonl actually exists on disk (decision
  // table on threadStore.launchCommand). chatStarted stays a UI hint — kept
  // in sync with disk truth here, but never the decider. This heals both
  // detector failure directions: the shell false positive (Ctrl+C claude,
  // then `git status⏎` flips the flag forever) and the PiP bypass false
  // negative (first turn typed in the PiP window never reaches the main
  // window's detector).
  const launchClaudeInSession = useCallback(
    async (sessionId: string, threadId: string) => {
      const thread = getThreadById(threadId);
      if (!thread) return;
      await waitForSessionShellReady(sessionId);
      let resume: boolean;
      try {
        resume = await claudeSessionExists(thread.workingDir, thread.chatSessionId);
      } catch (err) {
        // Ground truth unavailable (home dir unresolvable?) — fall back to
        // the chatStarted hint rather than failing the launch.
        log.warn(`claude_session_exists failed id=${threadId}, falling back to chatStarted: ${err}`);
        resume = thread.chatStarted;
      }
      if (resume && !thread.chatStarted) {
        // Disk says the conversation started (e.g. its first turn happened in
        // the PiP window) — re-sync the hint.
        markChatStarted(threadId);
        void saveThreadsToDisk();
      }
      // T8 seam 1: what this tab's panel shows, re-derived HERE so every spawn
      // carries current context and a failure degrades to no flag at all.
      let panelContext: SpawnContextParts = { panel: null, panelShort: null, backlog: "" };
      try {
        panelContext = await resolveSpawnContext(sessionId, threadId);
      } catch (err) {
        log.warn(`Panel context unavailable for thread id=${threadId}: ${err}`);
      }
      // SWIT-49: the per-spawn mcp-config (Switchboard's page-tool server).
      // Regenerated every launch; a failure just omits the flag — the thread
      // runs without page tools rather than not at all.
      let mcpConfig: string | null = null;
      try {
        mcpConfig = await prepareThreadLaunch(threadId);
        // SWIT-65: recorded at EVERY spawn — the entry describes the claude
        // this launch line is about to start, never a previous one.
        setThreadPrepared(threadId, { prepared: true, at: Date.now() });
      } catch (err) {
        log.error(`MCP config unavailable for thread id=${threadId} — no page tools: ${err}`);
        setThreadPrepared(threadId, { prepared: false, reason: prepFailureReason(err) });
      }
      // SWIT-58: the decisions already standing on this thread's page, so a
      // re-launched agent knows what is settled before it asks. Read at
      // EVERY spawn from the same two files the page renders — never cached
      // on the record — and a failed read is no clause, not a failed launch.
      let standing: StandingDecisions | null = null;
      // SWIT-104: whether that page already holds a BRIEF rides the same
      // read — the launch line then says to `page read` first.
      let hasBrief = false;
      if (mcpConfig) {
        try {
          const [pageRaw, answersRaw] = await Promise.all([
            readThreadFile(threadId, "page.json"),
            readThreadFile(threadId, "answers.json"),
          ]);
          const merged = mergePage(parsePageFile(pageRaw), parseAnswersFile(answersRaw), []);
          standing = { count: merged.decisions.length, labels: merged.decisions.map((d) => d.label) };
          hasBrief = merged.brief !== null;
        } catch (err) {
          log.warn(`Standing decisions unavailable for thread id=${threadId}: ${err}`);
        }
      }
      // SWIT-108: the thread's LANE, re-read at every spawn like the rest —
      // the clause says to `page read` first (the read carries the lane's
      // roll-up) and to keep the LANE's brief; with no brief anywhere in the
      // lane yet it says to write the first one. "Has a brief" is asked of
      // every lane thread's page (a failed read counts as none).
      let lane: { name: string; hasBrief: boolean } | null = null;
      const laneRef = mcpConfig ? threadLane(getThreadById(threadId) ?? thread) : null;
      if (laneRef) {
        // SWIT-108 review #1: a brief counts for the lane only when it was
        // written FOR it (lanes.briefCountsFor), and the lane record's cached
        // brief counts too — a lane whose brief-holder moved away or was
        // deleted still HAS a brief (the clause must not say "write one").
        const laneNow = findLane(deriveLanes(getThreads(), getLaneRecords()), laneRef);
        const members = getThreads().filter((t) => isInLane(t, laneRef));
        const briefs = await Promise.all(
          members.map((t) =>
            readThreadFile(t.id, "page.json")
              .then((raw) => {
                const b = parsePageFile(raw).brief;
                return b !== null && laneNow !== null && briefCountsFor(b, t, laneNow);
              })
              .catch(() => false)
          )
        );
        lane = { name: laneRef.name, hasBrief: laneNow?.cachedBrief != null || briefs.some(Boolean) };
      }
      // The page one-liner rides ONLY when the tools actually attached (a
      // sentence about a tool that does not exist would be a lie), and FIRST.
      // The JOINED line is what SPAWN_CONTEXT_MAX caps, so the join is
      // budget-aware (review of 49ebb20, #4): the panel's detail and the
      // decision labels give ground before the contract or the backlog
      // item id could ever be cut.
      const context = assembleLaunchContext({
        ...panelContext,
        contract: mcpConfig !== null,
        hasBrief,
        decisions: standing,
        lane,
      });
      const line = launchCommand({
        chatSessionId: thread.chatSessionId,
        resume,
        appendSystemPrompt: context,
        mcpConfig,
      });
      log.info(`Thread launch id=${threadId} session=${sessionId} exists=${resume}: ${line}`);
      // SWIT-100: a resumed claude repaints its replayed frame a few rows off;
      // arm the heal (a rows-only PTY bounce at the settles that follow). A
      // fresh conversation never bounces.
      if (resume) markSessionResumed(sessionId);
      else forgetResumeHeal(sessionId);
      try {
        await writeToSession(sessionId, line + "\r");
      } catch (err) {
        forgetResumeHeal(sessionId);
        // No claude behind the row after all — roll back liveness so the row
        // returns to its revive chip instead of lying live.
        log.error(`Failed to type thread launch line id=${threadId}: ${err}`);
        clearThreadLaunched(threadId);
        setThreadBooting(threadId, false);
        return;
      }
      if (!resume) armChatStartDetector(sessionId, threadId);
    },
    [armChatStartDetector]
  );

  const handleCreateThread = useCallback(
    async (
      repoName: string,
      workingDir: string,
      repoColor: string | undefined,
      group: string | undefined,
      title: string,
      opts?: {
        /** SWIT-56, the header `+`: once the thread is open, put its title
         *  into inline rename in the rail. */
        renameOnCreate?: boolean;
        /** SWIT-64: the backlog item this thread is opened from. The item
         *  gets a `thread` link BEFORE the launch, because the spawn context
         *  finds the item BY that link (re-derived at every spawn). */
        backlogItemId?: string;
        /** SWIT-108, `+ Thread in this lane`: the lane the thread is born in
         *  — set BEFORE the launch, because the launch line's lane clause
         *  reads it off the record. The user's act (`laneSetBy: "user"`). */
        lane?: LaneRef;
      }
    ) => {
      setNewThreadDialogOpen(false);
      // A blank title is `New thread` (SWIT-56), not `repo · date` — that
      // default now belongs to PROMOTED threads only (threadStore.NEW_THREAD_TITLE).
      const finalTitle = explicitThreadTitle(title);
      const thread = createThreadRecord({ title: finalTitle, workingDir });
      if (opts?.backlogItemId) backlogAddLink(opts.backlogItemId, { kind: "thread", ref: thread.id });
      if (opts?.lane) setThreadLane(thread.id, opts.lane, "user");
      // Same re-entrancy gate as handleReviveThread, taken SYNCHRONOUSLY
      // before the first await: the row renders as soon as the record exists,
      // but sessionId stays null until the create below resolves — clicking
      // it in that window would route openThread → revive → tryBeginRevive
      // succeeds → a SECOND shell on the same chatSessionId. Holding the gate
      // through the create makes that click bail. (Always true for a fresh
      // uuid; the check keeps the invariant explicit.) Released in finally.
      if (!tryBeginRevive(thread.id)) return;
      // A5: what the tab he was LOOKING AT shows, captured synchronously —
      // creating the session flips the active tab, after which this reads the
      // new (empty) one. The new thread inherits it below so seam 1's
      // "panel shows X" is a fact about the new tab rather than a claim about
      // a panel that isn't open (see panelStore.inheritPanel).
      const inherited = activeTabArtifact();
      log.info(`Create thread id=${thread.id} chatSessionId=${thread.chatSessionId} dir=${workingDir}`);
      try {
        const info = await doCreateSession(finalTitle, repoName, workingDir, repoColor, group);
        if (!paneLayout.root) {
          paneLayout.initLayout(info.id);
        } else {
          paneLayout.focusOrSwapSession(info.id);
        }
        bindThreadSession(thread.id, info.id);
        // SWIT-47: the fresh session now resolves to the thread's panel key.
        notePanelThreadBinding(info.id);
        // SWIT-48: every thread's strip leads with its ✦ page.
        ensurePageTab(info.id);
        // Before the launch below: resolveSpawnContext reads THIS tab's panel.
        if (inheritPanel(inherited, info.id)) {
          log.info(`Thread inherits panel id=${thread.id} session=${info.id}`);
        }
        markThreadLaunched(thread.id);
        void saveThreadsToDisk();
        void launchClaudeInSession(info.id, thread.id);
        if (opts?.renameOnCreate) {
          // NOW, not on a timer (review fix): the new pane's terminal focuses
          // itself from more than one place (its visibility effect's
          // `landTerminalView` focus, xterm's own focus on mount) and no delay is
          // guaranteed to land after the last of them. The title box commits
          // on blur, so it is the box that holds its ground — ThreadTitleEditor
          // ignores a blur into xterm's helper textarea that no pointer
          // gesture caused (threadStore.renameEditorHoldsFocus). The request
          // is dropped by the store if the thread goes before a row honours
          // it. The launch line is an IPC write and never needs DOM focus.
          requestThreadRename(thread.id);
        }
      } catch (err) {
        log.error(`Failed to create thread session: ${err}`);
      } finally {
        endRevive(thread.id);
      }
    },
    [doCreateSession, paneLayout, launchClaudeInSession]
  );

  // The band header's `+` (SWIT-56; a CHOOSER since 0.5.2 — Eric: "What if I
  // don't want switchboard?"). No target (or `default`) = the old blind rule:
  // the active thread's directory → the most recently active thread's → the
  // quick-create target the dialog already offers (the active tab's cwd, else
  // home); a directory that matches a repo the picker would list carries that
  // repo's identity (name/colour/group), one the registry does not know is
  // filed as a no-repo thread. `repo` = the chooser row's pick, taken as
  // given; `quick` = the chooser's no-repo row (the tab's cwd, else home,
  // never the active thread's dir — the row said "no repo"). Same primitive
  // as the dialog — handleCreateThread — with the rename-on-create flag.
  //
  // ONE create at a time (review fix): the body awaits explorerProjects()
  // before anything is written, so a double-click used to mint two `New
  // thread`s. The ref is set synchronously at entry and released only when
  // the whole create — session spawn included — has settled.
  const creatingThreadRef = useRef(false);
  const handleCreateThreadNow = useCallback(async (target?: ThreadCreateTarget) => {
    if (creatingThreadRef.current) return;
    creatingThreadRef.current = true;
    try {
      if (target?.kind === "repo") {
        await handleCreateThread(target.name, target.path, target.color, target.group, "", { renameOnCreate: true });
        return;
      }
      let projects: Awaited<ReturnType<typeof explorerProjects>> | null = null;
      try {
        projects = await explorerProjects();
      } catch {
        projects = null;
      }
      if (target?.kind === "quick") {
        const dir = quickThreadTarget(projects, sessionDirFor(getActiveTabSession()), homeDirRef.current);
        await handleCreateThread(dir.project, dir.path, undefined, undefined, "", { renameOnCreate: true });
        return;
      }
      const known = quickCreateWorkingDir(getThreads(), activeIdRef.current);
      const dir = known ?? quickThreadTarget(projects, sessionDirFor(getActiveTabSession()), homeDirRef.current);
      const path = typeof dir === "string" ? dir : dir.path;
      const option = sessionRepoOptions(projects, config.repos).find((o) => sameWorkingDir(o.path, path));
      if (option) {
        await handleCreateThread(option.name, option.path, option.color, option.group, "", { renameOnCreate: true });
        return;
      }
      const project = typeof dir === "string"
        ? quickThreadTarget(projects, dir, "").project
        : dir.project;
      await handleCreateThread(project, path, undefined, undefined, "", { renameOnCreate: true });
    } finally {
      creatingThreadRef.current = false;
    }
  }, [config.repos, handleCreateThread]);

  // SWIT-64 — a backlog row's `open in thread`: the SAME direct-create path
  // as the header `+`, with the target chosen by the ITEM. Its project tag
  // resolves to that registry project's repo (the merged registry+config list
  // Ctrl+T offers, so the tab prints with the repo's identity); an untagged
  // item — "just a thought" — takes the `+` rule's target (the active
  // thread's dir, else the last repo, else the tab's cwd / home). Titled from
  // the item text; the item gets a `thread` link before the launch, which is
  // how the spawn line knows the item (resolveSpawnContext). One create at a
  // time, same gate as the `+`.
  const handleOpenBacklogItemInThread = useCallback(
    async (itemId: string) => {
      const item = getBacklogItems().find((i) => i.id === itemId);
      if (!item || creatingThreadRef.current) return;
      creatingThreadRef.current = true;
      try {
        let projects: Awaited<ReturnType<typeof explorerProjects>> | null = null;
        try {
          projects = await explorerProjects();
        } catch {
          projects = null;
        }
        const options = sessionRepoOptions(projects, config.repos);
        const title = backlogThreadTitle(item.text);
        const tagged = item.project
          ? options.find((o) => !o.archived && (o.name === item.project || o.name.startsWith(`${item.project}/`)))
          : undefined;
        if (tagged) {
          await handleCreateThread(tagged.name, tagged.path, tagged.color, tagged.group, title, { backlogItemId: itemId });
          return;
        }
        const known = quickCreateWorkingDir(getThreads(), activeIdRef.current);
        const dir = known ?? quickThreadTarget(projects, sessionDirFor(getActiveTabSession()), homeDirRef.current);
        const path = typeof dir === "string" ? dir : dir.path;
        const option = options.find((o) => sameWorkingDir(o.path, path));
        if (option) {
          await handleCreateThread(option.name, option.path, option.color, option.group, title, { backlogItemId: itemId });
          return;
        }
        const project = typeof dir === "string" ? quickThreadTarget(projects, dir, "").project : dir.project;
        await handleCreateThread(project, path, undefined, undefined, title, { backlogItemId: itemId });
      } finally {
        creatingThreadRef.current = false;
      }
    },
    [config.repos, handleCreateThread]
  );

  // SWIT-108 — `+ Thread in this lane` (requirement 4.1): the SAME direct-
  // create path as the header `+`, targeting the lane's project repo — the
  // most recently active lane thread's folder when it sits in one of the
  // project's repos, else the project's first repo (lanes.laneThreadDir) —
  // with the lane set on the record BEFORE the launch, so the launch line
  // carries the lane clause and the first `page read` the lane's roll-up.
  // Title into rename like any `+`. One create at a time, same gate.
  // Review of ec319c7, #6: every way this starts NOTHING resolves to a
  // reason the lane page prints — never only a log line.
  const handleCreateThreadInLane = useCallback(
    async (lane: LaneRef): Promise<string | null> => {
      if (creatingThreadRef.current) return "a thread is already being created — a moment";
      creatingThreadRef.current = true;
      try {
        let projects: Awaited<ReturnType<typeof explorerProjects>>;
        try {
          projects = await explorerProjects();
        } catch (err) {
          log.warn(`Thread in lane ${lane.project}/${lane.name}: the project registry did not answer: ${err}`);
          return "the project registry could not be read — no thread was started";
        }
        const project = projects.find((p) => p.key === lane.project);
        if (!project) return `${lane.project} is not in the project registry any more — no thread was started`;
        const members = getThreads().filter((t) => isInLane(t, lane));
        const dir = laneThreadDir(members, project.repos, isPathInside);
        if (!dir) {
          log.warn(`Thread in lane ${lane.project}/${lane.name}: the project has no repo to start in`);
          return `${lane.project} has no repo to start a thread in`;
        }
        const option = sessionRepoOptions(projects, config.repos).find((o) => sameWorkingDir(o.path, dir));
        const target = { project: lane.project, name: canonicalLaneName(getThreads(), lane.project, lane.name) };
        if (option) {
          await handleCreateThread(option.name, option.path, option.color, option.group, "", { renameOnCreate: true, lane: target });
        } else {
          await handleCreateThread(threadRepoName(dir), dir, undefined, undefined, "", { renameOnCreate: true, lane: target });
        }
        return null;
      } finally {
        creatingThreadRef.current = false;
      }
    },
    [config.repos, handleCreateThread]
  );

  // Revive a dead thread: get a live shell (reuse the bound tab when one
  // exists — restart it if its PTY exited — else spawn a fresh session in
  // workingDir), then type `claude --resume <uuid>` (or `--session-id` if the
  // conversation never started — nothing exists on disk to resume yet). A
  // visible resume error in the terminal is acceptable v1: the user sees it;
  // we never parse claude's output.
  const handleReviveThread = useCallback(
    async (threadId: string) => {
      const thread = getThreadById(threadId);
      if (!thread) return;
      if (isThreadLaunched(threadId)) {
        // Already live — treat as open.
        if (thread.sessionId) switchToSession(thread.sessionId);
        return;
      }
      // Re-entrancy gate, taken SYNCHRONOUSLY before the first await: the
      // session-create await below runs with the thread still unbound and
      // unlaunched, so a second click in that window would route through
      // openThread → sessionId null → revive AGAIN — two shells resuming one
      // conversation. Released in the finally.
      if (!tryBeginRevive(threadId)) return;
      log.info(`Revive thread id=${threadId} chatStarted=${thread.chatStarted}`);
      setThreadBooting(threadId, true);
      // Booting window: ~10s of MCP/tool reload is normal on --resume. The
      // chip clears on a timer (no output parsing in v1).
      window.setTimeout(() => setThreadBooting(threadId, false), 12_000);
      try {
        const boundTab = thread.sessionId
          ? sessionsRef.current.find((s) => s.id === thread.sessionId)
          : undefined;
        // The bound tab is only reusable if its shell is actually IN the
        // thread's directory. For an explicitly-created thread that is always
        // true (we spawned the tab there), so this changes nothing for T5.
        // For a PROMOTED thread it need not be: `Ctrl+T` (spawns in the
        // configured dir), `cd repo`, `claude` binds the conversation to
        // `repo`, and after a restart the restored tab is back at its ORIGINAL
        // cwd. Typing `claude --resume` there would look for the transcript
        // under the wrong munged path and quietly find nothing. We cannot `cd`
        // the shell (never mutate a live shell), so we SPAWN a fresh tab in
        // the right directory instead — the same "only ever spawn" posture the
        // Explorer's open-terminal-here affordance takes.
        const bound =
          boundTab && sameWorkingDir(boundTab.working_dir, thread.workingDir)
            ? boundTab
            : undefined;
        if (boundTab && !bound) {
          log.info(
            `Revive id=${threadId}: bound tab cwd ${boundTab.working_dir} != thread dir ${thread.workingDir}, spawning a fresh shell there`
          );
        }
        let sessionId: string;
        if (bound) {
          // The thread kept a tab binding (restored workspace, or its claude
          // exited in place). Reuse the tab: restart the PTY if it died,
          // otherwise type into the live shell.
          if (bound.status === "exited") await handleRestartSession(bound.id);
          switchToSession(bound.id);
          sessionId = bound.id;
        } else {
          const parts = thread.workingDir.split(/[/\\]/).filter(Boolean);
          const repoName = parts[parts.length - 1] ?? thread.workingDir;
          const repoCfg = config.repos.find((r) => r.path === thread.workingDir);
          const info = await doCreateSession(
            thread.title,
            repoName,
            thread.workingDir,
            repoCfg?.color,
            repoCfg?.group
          );
          if (!paneLayout.root) {
            paneLayout.initLayout(info.id);
          } else {
            paneLayout.focusOrSwapSession(info.id);
          }
          bindThreadSession(threadId, info.id);
          // SWIT-47: the fresh session resolves to the thread's panel key —
          // this is the seam that makes a revived thread's strip reappear.
          notePanelThreadBinding(info.id);
          ensurePageTab(info.id);
          sessionId = info.id;
        }
        markThreadLaunched(threadId);
        void saveThreadsToDisk();
        await launchClaudeInSession(sessionId, threadId);
      } catch (err) {
        log.error(`Failed to revive thread id=${threadId}: ${err}`);
        clearThreadLaunched(threadId);
        setThreadBooting(threadId, false);
      } finally {
        endRevive(threadId);
      }
    },
    [config.repos, doCreateSession, paneLayout, switchToSession, handleRestartSession, launchClaudeInSession]
  );

  // SWIT-65: the header chip's one click. Prep is proven FIRST — a relaunch
  // that killed a live claude and then failed prep would trade the running
  // conversation for nothing. On success the thread's claude is restarted
  // through the SAME revive machinery a dead row's click uses (restart the
  // bound shell, then revive — --resume picks the conversation back up); a
  // live session confirms before anything is touched. On another prep failure
  // the chip stays and its reason updates.
  const handleRelaunchThreadWithPageTools = useCallback(
    async (threadId: string) => {
      const thread = getThreadById(threadId);
      if (!thread) return;
      log.info(`Relaunch with page tools requested id=${threadId}`);
      try {
        await prepareThreadLaunch(threadId);
      } catch (err) {
        log.error(`Relaunch prep failed id=${threadId}: ${err}`);
        setThreadPrepared(threadId, { prepared: false, reason: prepFailureReason(err) });
        return;
      }
      const restart = async () => {
        const bound = thread.sessionId
          ? sessionsRef.current.find((s) => s.id === thread.sessionId)
          : undefined;
        clearThreadLaunched(threadId);
        try {
          // A live shell is hosting the old (tool-less) claude — the launch
          // line cannot be typed INTO a running TUI, so the PTY is restarted
          // in place (the existing generation-guarded machinery). An exited
          // shell needs nothing: revive's bound branch restarts it itself.
          if (bound && bound.status !== "exited") await handleRestartSession(bound.id);
        } catch (err) {
          log.error(`Relaunch restart failed id=${threadId}: ${err}`);
        }
        void handleReviveThread(threadId);
      };
      if (isThreadLaunched(threadId)) {
        setConfirmState({
          open: true,
          title: "Restart this thread's claude with page tools?",
          confirmLabel: "Restart claude",
          enterConfirms: false,
          message:
            (threadPrepared(threadId)?.prepared === false && (threadPrepared(threadId) as { dropped?: boolean }).dropped
              ? `This thread's page tools stopped answering mid-session. Typing /mcp in claude may reconnect them without a restart.\n\n`
              : `This thread's claude launched without page tools (an empty ✦ page tab, no page/view/post/backlog).\n\n`) +
            `Restarting relaunches claude with them. The conversation resumes via --resume — nothing on disk is lost — but anything mid-flight in the terminal right now is interrupted.`,
          onConfirm: () => {
            closeConfirm();
            void restart();
          },
        });
      } else {
        void restart();
      }
    },
    [handleRestartSession, handleReviveThread, closeConfirm]
  );

  const handleOpenThread = useCallback(
    (threadId: string) => {
      const thread = getThreadById(threadId);
      if (!thread) return;
      if (thread.sessionId && sessionsRef.current.some((s) => s.id === thread.sessionId)) {
        switchToSession(thread.sessionId);
      } else {
        void handleReviveThread(threadId);
      }
    },
    [switchToSession, handleReviveThread]
  );

  // Ctrl+1–9 (SWIT-45): jump to the Nth THREAD in side-menu order. The rail
  // draws menuThreadRows — flat (live first, then recency) in bare mode, the
  // SWIT-46 project grouping flattened in full mode, where GROUPING REORDERS
  // rows whenever projects interleave — so the chord asks the SAME selector
  // with the SAME mode (review finding 3: a chord list that disagreed with
  // the visible rows). A dead thread revives, exactly like clicking its row.
  const handleJumpToThread = useCallback(
    (index: number) => {
      const rows = menuThreadRows(getThreads(), getThreadsView().launched, !isBare());
      const thread = rows[index];
      if (thread) handleOpenThread(thread.id);
    },
    [handleOpenThread]
  );

  const handleDeleteThread = useCallback((threadId: string) => {
    log.info(`Delete thread id=${threadId}`);
    deleteThread(threadId);
    pruneThreadScan(threadId);
    clearNextThingOffer(threadId);
    void saveThreadsToDisk();
  }, []);

  // THE delete gate (increment E, Decision 3). ONE dialog, not two stacked
  // ones: sequential confirmations train reflexive clicking and make the
  // second meaningless. Its safety comes from two things instead —
  //
  //   · `enterConfirms: false`, so the destructive button is unreachable by
  //     reflex (Cancel holds focus; Enter and Esc are both harmless);
  //   · copy that says precisely what IS and IS NOT lost. claude's own
  //     transcript on disk is not deleted and never has been; what goes is
  //     Switchboard's record of the conversation's id, which is the only thing
  //     the revive affordance runs on. That distinction belongs in the dialog,
  //     not in a comment — a user deciding here cannot read this file.
  //
  // The last line names the reversible alternative, because a user who is
  // hesitating usually wants archive.
  const handleConfirmDeleteThread = useCallback(
    (threadId: string) => {
      const thread = getThreadById(threadId);
      if (!thread) return;
      setConfirmState({
        open: true,
        title: `Delete “${thread.title}”?`,
        confirmLabel: "Delete thread",
        enterConfirms: false,
        message:
          `This deletes Switchboard's RECORD of the thread — its row, and the conversation id that "revive" needs. That cannot be undone.\n\n` +
          `claude's own transcript on disk is NOT deleted. Nothing under ~/.claude is touched; Switchboard just stops knowing how to reach it.\n\n` +
          `The thread's terminal tab, if one is open, keeps running.\n\n` +
          `To put the thread away without losing any of that, archive it instead.`,
        onConfirm: () => {
          closeConfirm();
          handleDeleteThread(threadId);
        },
      });
    },
    [closeConfirm, handleDeleteThread]
  );

  // Rename (Decision 4) and archive (Decision 5) both mutate the record and
  // must survive a restart, so both flush the disk mirror exactly like the
  // other critical mutations — the 30s periodic save is not a durability
  // guarantee for something the user just typed.
  // The other half of the one-name rule (see handleRenameTab): renaming from a
  // thread row renames the TAB it is bound to. Read the record back AFTER the
  // rename rather than trusting the typed string — an emptied box falls back to
  // the derived default (`lodestar · Jul 31`), and the tab must show that, not
  // become blank.
  const handleRenameThread = useCallback((threadId: string, title: string) => {
    renameThread(threadId, title);
    void saveThreadsToDisk();
    const thread = getThreadById(threadId);
    if (thread?.sessionId) {
      renameSessionLocal(thread.sessionId, thread.title);
      renameSession(thread.sessionId, thread.title).catch(console.error);
    }
  }, [renameSessionLocal]);

  const handleSetThreadArchived = useCallback((threadId: string, archived: boolean) => {
    log.info(`${archived ? "Archive" : "Unarchive"} thread id=${threadId}`);
    setThreadArchived(threadId, archived);
    void saveThreadsToDisk();
  }, []);

  // ── Lanes (SWIT-108) ───────────────────────────────────────────────────────
  // The row menu's `lane…`, the lane page's rename / archive and its `+
  // Thread in this lane`. Every rule is lanes.ts's; these apply it and flush
  // the disk mirror at once (the MCP server reads threads.json to learn its
  // lane — a 30s wait would hand the agent a stale answer).

  /** Put a thread in a lane of ITS project, or take it out (null). Refused
   *  with the reason for a bad name or a thread in no registry project. */
  const handleSetThreadLane = useCallback((threadId: string, name: string | null): string | null => {
    const thread = getThreadById(threadId);
    if (!thread) return "that thread is gone";
    if (name === null || name.trim().length === 0) {
      log.info(`Thread id=${threadId} leaves its lane (user)`);
      setThreadLane(threadId, null, "user");
      void saveThreadsToDisk();
      return null;
    }
    const n = normalizeLaneName(name);
    if (!n.ok) return n.reason;
    const projects = registryProjectsRef.current;
    // SWIT-108 review #4: a thread already in a lane stays in THAT lane's
    // project (frozen when the lane was set) — re-committing a name never
    // moves it to a same-named lane of another project.
    const project = laneEditProject(thread, projects ? projectKeyForDir(projects, thread.workingDir) : null);
    if (!project) {
      return projects === null
        ? "the project registry has not loaded yet — try again in a moment"
        : "this thread's folder is in no registry project, and a lane belongs to a project";
    }
    const lane = { project, name: canonicalLaneName(getThreads(), project, n.name) };
    log.info(`Thread id=${threadId} joins lane ${lane.project}/${lane.name} (user)`);
    setThreadLane(threadId, lane, "user");
    void saveThreadsToDisk();
    return null;
  }, []);

  const handleRenameLane = useCallback((lane: LaneRef, to: string): string | null => {
    const plan = planLaneRename(getThreads(), lane.project, lane.name, to);
    if (!plan.ok) return plan.reason;
    log.info(`Rename lane ${lane.project}/${lane.name} -> ${plan.name}`);
    renameLaneInStore(lane, plan.name);
    void saveThreadsToDisk();
    // The lane page follows its lane rather than landing on a name that no
    // longer exists.
    const route = getNavState().route;
    // REPLACED, not pushed (review of ec319c7, #5): back must not land on
    // the old name (a former name still finds the lane — lanes.findLane).
    if (route.screen === "lane" && route.project === lane.project && isInLane({ lane: route.lane, laneProject: route.project }, lane)) {
      replaceRoute({ screen: "lane", project: lane.project, lane: plan.name });
    }
    return null;
  }, []);

  const handleSetLaneArchived = useCallback((lane: LaneRef, archived: boolean) => {
    log.info(`${archived ? "Archive" : "Restore"} lane ${lane.project}/${lane.name}`);
    setLaneArchived(lane, archived);
    void saveThreadsToDisk();
  }, []);

  // The composer's `@thread …` form (SWIT-52): resolve the target by title
  // among ACTIVE threads (self excluded), then deliver through the app-side
  // inbox writer. Delivery to the target TERMINAL happens on the inbox poll
  // below — one delivery path whether the post came from an agent or from
  // Eric. Rejects with a human sentence the composer prints as-is.
  const handlePostToThread = useCallback(
    async (fromSessionId: string | null, targetQuery: string, body: string): Promise<string> => {
      const fromThread = fromSessionId ? findThreadBySessionId(fromSessionId) : undefined;
      const resolved = resolveThreadByQuery(getThreads(), targetQuery, fromThread?.id ?? null);
      if ("error" in resolved) throw new Error(resolved.error);
      await writeThreadPost(
        resolved.thread.id,
        fromThread?.title ?? "you",
        fromThread?.id ?? "user",
        "request",
        body
      );
      log.info(`Cross-thread post -> "${resolved.thread.title}" (${resolved.thread.id})`);
      return `posted to "${resolved.thread.title}"`;
    },
    []
  );

  // Bridge App's handlers to ThreadsSection (module singleton — see
  // threadStore.ThreadActions).
  useEffect(() => {
    registerThreadActions({
      openThread: handleOpenThread,
      reviveThread: (id) => void handleReviveThread(id),
      newThread: () => setNewThreadDialogOpen(true),
      createThreadNow: (target) => void handleCreateThreadNow(target),
      openBacklogItemInThread: (itemId) => void handleOpenBacklogItemInThread(itemId),
      relaunchWithPageTools: (threadId) => void handleRelaunchThreadWithPageTools(threadId),
      confirmDeleteThread: handleConfirmDeleteThread,
      renameThread: handleRenameThread,
      setThreadArchived: handleSetThreadArchived,
      postToThread: handlePostToThread,
      setThreadLane: handleSetThreadLane,
      createThreadInLane: handleCreateThreadInLane,
      renameLane: handleRenameLane,
      setLaneArchived: handleSetLaneArchived,
    });
    return () => registerThreadActions(null);
  }, [
    handleSetThreadLane,
    handleCreateThreadInLane,
    handleRenameLane,
    handleSetLaneArchived,
    handleOpenThread,
    handleReviveThread,
    handleRelaunchThreadWithPageTools,
    handleConfirmDeleteThread,
    handleCreateThreadNow,
    handleOpenBacklogItemInThread,
    handleRenameThread,
    handleSetThreadArchived,
    handlePostToThread,
  ]);

  // ── Inbox delivery (SWIT-52) ───────────────────────────────────────────────
  // One 5s pass over every ACTIVE thread's inbox: unread counts for the rail
  // chips (`↓ N` vs the device-local seen stamp — the ACTIVE thread is marked
  // seen as it goes, its reference is in the terminal you are watching), and
  // the TYPED delivery: a post not seen this app session goes into the target
  // thread's LIVE terminal through the `→ thread` seam — sanitized, single
  // line, NO trailing CR (decided Q2: immediately; it sits in the input box
  // until the agent's next turn). The first listing per thread is a baseline
  // (old posts are on the page and the chip; re-typing them each restart
  // would be spam). No auto-forwarding is STRUCTURAL: delivery types a
  // reference and nothing else — no path from here back to a post.
  const deliveredPostsRef = useRef(new Map<string, Set<string>>());
  // H3 (hygiene): the pass is STAMP-GATED. One `thread_files_stamp` stat per
  // thread per tick replaces three unconditional reads: when the max mtime of
  // page.json / answers.json / inbox.json is unchanged since the last pass,
  // the reads (and the delivery scan — an unchanged inbox.json holds no new
  // post) are skipped and the cached entry stands in. Compared by INEQUALITY,
  // and a failed stat caches stamp -1, which never matches. The entry caches
  // what the FILES said — the question count and the inbox's post TIMES —
  // and the unread count is re-derived every tick against the seen stamp
  // (`pageStore.nextPassEntry`), because seen is device-local state, not one
  // of the stamped files: a cached count lied for a tick after a tab switch.
  const threadPassCacheRef = useRef(new Map<string, ThreadPassEntry>());
  // SWIT-113: per live thread, when its tools server started reading gone.
  const toolsWatchRef = useRef(new Map<string, ToolsWatch>());
  // SWIT-108 review #1: each read thread's page brief (null = none), filled
  // on a re-read like the entry above — what the lane brief cache is fed.
  const briefByThreadRef = useRef(new Map<string, PageBrief | null>());
  // SWIT-105 — A THREAD NAMES ITSELF. A thread the user never named is
  // `New thread` until someone types a title; the agent's first page THEME
  // already says what it is about. So the pass that reads page.json (stamp
  // moved) hands the theme here: `threadStore.autoThreadTitle` is the rule
  // (null unless the title is EXACTLY the default — a user's name, or a
  // cleared box's `repo · date`, is never touched), applied at most ONCE per
  // thread per app session, through the PRIMITIVES (renameThread +
  // renameSessionLocal + the session IPC — the one-name rule's own calls, so
  // the tab follows and there is no handler ping-pong).
  const autoTitledRef = useRef(new Set<string>());
  // The apply step both automatic names share: the rename primitives, the
  // disk write, and the tab following the thread.
  const applyAutoTitle = useCallback(
    (threadId: string, title: string, source: string) => {
      autoTitledRef.current.add(threadId);
      log.info(`Thread id=${threadId} named from ${source}: ${title}`);
      renameThread(threadId, title, { keepRenameRequest: true });
      void saveThreadsToDisk();
      const after = getThreadById(threadId);
      if (after?.sessionId) {
        renameSessionLocal(after.sessionId, after.title);
        renameSession(after.sessionId, after.title).catch(console.error);
      }
    },
    [renameSessionLocal]
  );
  const applyThemeTitle = useCallback(
    (threadId: string, theme: string | null) => {
      if (autoTitledRef.current.has(threadId)) return;
      const before = getThreadById(threadId);
      if (!before) return;
      // Review of c178f2f, #7: stand down while a title box is open on this
      // thread or its tab (its Enter/blur would commit `New thread` back —
      // the next page change tries again), and never clear a pending
      // rename-on-create request (the box still opens, holding this title).
      const title = autoThreadTitle(before.title, theme, {
        editorOpen: isTitleEditorOpen(threadId, before.sessionId),
      });
      if (title === null) return;
      applyAutoTitle(threadId, title, "its page theme");
    },
    [applyAutoTitle]
  );
  // The first message sent through the composer names the thread (Ky's rule,
  // 60 characters). The composer's own send path is the only one heard: a
  // prompt typed into the raw terminal never reaches this. Not gated by
  // autoTitledRef — the rule itself fires only for the first send of a thread
  // no turn has happened in, so a skipped first reply ("yes") leaves the
  // thread to its theme and a later message never names it.
  useEffect(
    () =>
      onComposerSend((sessionId, text, ordinal) => {
        // A `@thread …` post is addressed to another thread, not said in this one.
        if (parseThreadPost(text)) return;
        const thread = findThreadBySessionId(sessionId);
        if (!thread) return;
        // The composer marks the thread started AFTER this runs, so
        // `chatStarted` here is whether a real turn came before this message.
        const title = titleFromFirstMessage(thread.title, text, {
          sendOrdinal: ordinal,
          chatStarted: thread.chatStarted,
          editorOpen: isTitleEditorOpen(thread.id, thread.sessionId),
        });
        if (title === null) return;
        applyAutoTitle(thread.id, title, "its first message");
      }),
    [applyAutoTitle]
  );
  // SWIT-108 — THE AGENT'S LANE. `page.lane` (the server's file) is a
  // suggestion; `lanes.laneFromPage` is the rule (no lane on the record yet,
  // the user did not take it out of one, the thread has a project), and the
  // thread takes the lane as the project already spells it. Returns "retry"
  // while the registry has not answered (no project can be named yet).
  const applyPageLane = useCallback((threadId: string, pageLane: string | null): "retry" | "done" => {
    if (!pageLane) return "done";
    const thread = getThreadById(threadId);
    if (!thread || threadLane(thread) !== null || thread.laneSetBy === "user") return "done";
    const projects = registryProjectsRef.current;
    // A registry that FAILED will not answer on a later tick either — no
    // project can be named, so no lane (never a read every 5s forever).
    if (projects === null) return registryFailedRef.current ? "done" : "retry";
    const next = laneFromPage(thread, pageLane, projectKeyForDir(projects, thread.workingDir), getThreads());
    if (next === null) return "done";
    log.info(`Thread id=${threadId} joins lane ${next.project}/${next.name} (the agent's page)`);
    setThreadLane(threadId, next, "agent");
    void saveThreadsToDisk();
    return "done";
  }, []);
  useEffect(() => {
    let cancelled = false;
    let busy = false;
    const tick = async () => {
      if (busy) return;
      busy = true;
      try {
        // SWIT-64: the agent's backlog inbox rides the same pass — one take,
        // folded into backlog.json by the app (the file's only writer).
        await drainBacklogInbox();
        // SWIT-109: the jobs inbox + the jobs snapshot ride the same pass —
        // the agents' start/stop requests go to Rust (a refusal comes back as
        // one inbox line), the snapshot is published for the ✦ page and Home,
        // and a job that ended owes its thread ONE line (posted before this
        // pass's thread loop, so the delivery below types it on this tick).
        await runJobsPass(
          {
            takeInbox: takeJobsInbox,
            start: jobStart,
            stop: jobStop,
            snapshot: jobsSnapshot,
            notify: jobNotify,
            post: jobsPost,
            // SWIT-110: watches ride the same tick — due runs start here.
            watch: watchSet,
            unwatch: (threadId, name) => watchRemove(threadId, name),
            readWatches: watchesRead,
            runWatch: watchRun,
            recordWatch: watchRecord,
          },
          Date.now(),
          (msg) => log.warn(msg)
        );
        // SWIT-108: every active thread, plus an ARCHIVED one that is in a
        // lane — archived is not gone (principle 4): its open questions and
        // unsent answers still count toward its lane's `· N` in the side menu.
        const threads = rollupThreads(getThreads(), getLaneRecords());
        const unread: Record<string, number> = {};
        // SWIT-69: open-question counts ride the same pass — the rail row's
        // dim `· N` marker (the filled `?` chip is retired; words, not glyphs).
        // SWIT-77 review fix: decided-but-UNSENT answers are counted on the
        // same read of the same three files (page.json, answers.json and —
        // SWIT-105 — retracted.json's dismissals), so an unsent batch shows from the
        // rail and from Home, not only on the page.
        const questions: Record<string, number> = {};
        const unsent: Record<string, number> = {};
        // SWIT-108 review #8: what else a lane waits on — requests and items
        // of Eric's, per thread (lanes.laneWaitingFromCounts is the rule).
        const requests: Record<string, number> = {};
        const items: Record<string, number> = {};
        for (const t of threads) {
          const sessionId = t.sessionId;
          const live =
            sessionId !== null &&
            isThreadLaunched(t.id) &&
            sessionsRef.current.some((s) => s.id === sessionId && s.status !== "exited");
          // SWIT-66: the evidence scrollback scan rides the same pass — a
          // live thread's terminal buffer, as plain text, scanned for ticket
          // keys / PR URLs / doc+file paths. Union, add-only, runtime-only;
          // no new timer, and a thread with no live terminal keeps what it
          // already has (the scan never removes). Gated on OUTPUT since the
          // last scan (the registry's per-session write counter) so an idle
          // terminal costs zero buffer walks.
          // SWIT-113: is this live thread's page-tools server still there?
          // One file read + one process handle per LIVE thread whose launch
          // prepared; the rule (lib/toolsHealth) only claims after 30s of a
          // gone/ended server that belongs to THIS launch.
          if (live) {
            const prep = threadPrepared(t.id);
            const launchedAt = healthLaunchAt(prep);
            if (prep && launchedAt !== null) {
              try {
                const reading = await threadMcpHealth(t.id);
                if (cancelled) return;
                // A relaunch or an exit may have rewritten the record during
                // the IPC — act only on the record the reading was taken for.
                if (threadPrepared(t.id) === prep) {
                  const watch = toolsWatchRef.current.get(t.id) ?? { badSince: null };
                  const verdict = nextToolsVerdict(prep, launchedAt, reading, watch, Date.now());
                  toolsWatchRef.current.set(t.id, verdict.watch);
                  if (verdict.kind === "dropped") {
                    log.warn(`Thread id=${t.id}: page tools server ${reading.state} — chip shows`);
                    setThreadPrepared(t.id, { prepared: false, reason: TOOLS_DROPPED_REASON, dropped: true, at: launchedAt });
                  } else if (verdict.kind === "recovered") {
                    log.info(`Thread id=${t.id}: page tools server back`);
                    setThreadPrepared(t.id, { prepared: true, at: launchedAt });
                  }
                }
              } catch (err) {
                log.warn(`Thread id=${t.id}: tools health unreadable: ${err}`);
              }
            }
          } else {
            toolsWatchRef.current.delete(t.id);
          }
          if (live && sessionId !== null && noteScanWriteCount(t.id, getSessionWriteCount(sessionId))) {
            const text = plainTextTerminal(sessionId);
            if (text !== null) scanThreadTranscript(t.id, text);
          }
          // H3: the stamp gate — one stat per thread; when none of the three
          // files moved since the last pass, republish the cached counts and
          // skip the reads (an unchanged inbox.json holds no new post, so the
          // delivery scan is skipped with them). A failed stat reads as
          // before: stamp -1 never matches a cache entry.
          let stamp = -1;
          try {
            stamp = await threadFilesStamp(t.id);
          } catch {
            // stat failed — fall through to the reads
          }
          if (cancelled) return;
          const isActiveThread =
            findThreadBySessionId(activeIdRef.current ?? "")?.id === t.id;
          const decision = nextPassEntry(threadPassCacheRef.current.get(t.id), stamp, loadInboxSeen(t.id));
          if (!decision.reread) {
            // Opening the thread still clears its chip without a file change:
            // seen is device-local state, not one of the stamped files, which
            // is why the unread count above came from the stamp as it is NOW.
            let unreadNow = decision.unread;
            if (isActiveThread && unreadNow > 0) {
              markInboxSeen(t.id);
              unreadNow = 0;
            }
            if (decision.questions > 0) questions[t.id] = decision.questions;
            if (decision.unsent > 0) unsent[t.id] = decision.unsent;
            if (decision.items > 0) items[t.id] = decision.items;
            if (decision.requests > 0) requests[t.id] = decision.requests;
            if (unreadNow > 0) unread[t.id] = unreadNow;
            continue;
          }
          const entry: ThreadPassEntry = { stamp, questions: 0, unsent: 0, postsAt: [] };
          threadPassCacheRef.current.set(t.id, entry);
          try {
            const [pageRaw, answersRaw, retractedRaw] = await Promise.all([
              readThreadFile(t.id, "page.json"),
              readThreadFile(t.id, "answers.json"),
              // SWIT-105: a dismissed question (`question:<id>` in the app's
              // retracted.json — one of the stamped files, so a dismissal
              // moves the stamp and lands here) is not open either.
              readThreadFile(t.id, "retracted.json"),
            ]);
            if (cancelled) return;
            const pageFile = parsePageFile(pageRaw);
            // SWIT-105: a thread still titled `New thread` takes its name
            // from the first page theme — once, and never over a user's name.
            applyThemeTitle(t.id, pageFile.theme);
            // SWIT-108: the agent's `page` op `lane` — copied onto the record
            // only when the record has no lane (the user's choice wins). An
            // unanswered registry is a retry, not a no: the stamp is left
            // unmatched so the next tick reads again.
            if (applyPageLane(t.id, pageFile.lane) === "retry") entry.stamp = -1;
            // SWIT-77: an agent-resolved question is not open either; an
            // answered one with no (or a stale) sentAt is unsent.
            const counts = countQuestionStates(pageFile.questions, parseAnswersFile(answersRaw), parseRetractedFile(retractedRaw));
            entry.questions = counts.open;
            entry.unsent = counts.unsent;
            if (counts.open > 0) questions[t.id] = counts.open;
            if (counts.unsent > 0) unsent[t.id] = counts.unsent;
            entry.items = pageFile.items.filter((i) => isOpenItem(i) && isWaitingOnUser(i)).length;
            if (entry.items > 0) items[t.id] = entry.items;
            // SWIT-108 review #1: the brief this thread holds, for the lane
            // brief cache below.
            briefByThreadRef.current.set(t.id, pageFile.brief);
          } catch {
            // a real read error (missing resolves to "") — retry next tick
            entry.stamp = -1;
          }
          let posts;
          try {
            posts = parseInboxFile(await readThreadFile(t.id, "inbox.json"));
          } catch {
            entry.stamp = -1;
            continue;
          }
          if (cancelled) return;
          entry.requests = posts.filter((p) => p.kind === "request").length;
          if (entry.requests > 0) requests[t.id] = entry.requests;
          if (posts.length === 0) continue;
          if (isActiveThread) markInboxSeen(t.id);
          entry.postsAt = postTimes(posts);
          const n = countUnreadTimes(entry.postsAt, loadInboxSeen(t.id));
          if (n > 0) unread[t.id] = n;
          let delivered = deliveredPostsRef.current.get(t.id);
          if (!delivered) {
            deliveredPostsRef.current.set(t.id, new Set(posts.map((p) => p.id)));
            continue;
          }
          for (const post of posts) {
            if (delivered.has(post.id)) continue;
            delivered.add(post.id);
            if (!live || sessionId === null) continue; // page + chip carry it
            // SWIT-109: the app's own lines (a job ended) say `[switchboard]`.
            const line = sanitizeForTypedLine(inboxTypedLine(post), 600);
            if (line.length === 0) continue;
            log.info(`Inbox delivery: post=${post.id} -> thread=${t.id}`);
            // Queued behind any composed send in flight (SWIT-99): typed in
            // the gap before that message's Enter, this line would be
            // submitted as part of it.
            afterPendingSends(sessionId, () => writeToSession(sessionId, line)).catch((err) =>
              log.warn(`Inbox typed delivery failed thread=${t.id}: ${err}`)
            );
          }
        }
        // A deleted/archived thread's cache entry goes with it.
        const known = new Set(threads.map((t) => t.id));
        for (const id of [...threadPassCacheRef.current.keys()]) {
          if (!known.has(id)) threadPassCacheRef.current.delete(id);
        }
        for (const id of [...briefByThreadRef.current.keys()]) {
          if (!known.has(id)) briefByThreadRef.current.delete(id);
        }
        // SWIT-108 review #1: THE LANE BRIEF CACHE. The newest brief a thread
        // wrote FOR a lane, when newer than the one the lane record holds,
        // is copied into the record (threads.json's `lanes` — the app's
        // file; a cache of what a thread wrote, nothing typed in), so the
        // lane keeps its brief when that thread moves away or is deleted.
        const all = getThreads();
        const cached = nextLaneBriefCaches(getLaneRecords(), deriveLanes(all, getLaneRecords()), all, (id) => briefByThreadRef.current.get(id));
        if (cached !== getLaneRecords()) {
          replaceLaneRecords(cached);
          void saveThreadsToDisk();
        }
        if (!cancelled) {
          publishThreadUnread(unread);
          publishThreadQuestions(questions, unsent, requests, items);
        }
      } finally {
        busy = false;
      }
    };
    void tick();
    const id = window.setInterval(() => void tick(), 5_000);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, []);

  // Opening a thread marks its inbox seen — the reference was typed into the
  // terminal now on screen; the chip clears on the next poll tick.
  useEffect(() => {
    if (!activeSessionId) return;
    const thread = findThreadBySessionId(activeSessionId);
    if (thread) markInboxSeen(thread.id);
  }, [activeSessionId, sessions]);

  // ── Tab/thread parity (increment C) ────────────────────────────────────────
  // A conversation started by typing `claude` into a plain tab used to be
  // ORPHANED: no thread row, no revive chip, unrecoverable after a restart.
  // This interval notices it and promotes the tab to a real thread.
  //
  // OBSERVE-ONLY, by construction: the pass calls discoverClaudeSessions
  // (a process snapshot + JSON reads in Rust) and claudeSessionExists (a stat).
  // There is no writeToSession anywhere on this path — the standing
  // never-mutate-a-live-shell rule is not a review note here, it is the reason
  // discovery reads process trees instead of asking the shell anything.
  //
  // Cadence is deliberately lazy (PROMOTION_POLL_MS), and a tick where every
  // tab already has a thread costs ZERO IPC (shouldRunPromotionPass). Reads go
  // through refs/getters rather than the deps array so the interval is
  // installed exactly once and never restarts on a session change.
  useEffect(() => {
    let running = false;
    // When a pass last actually ran. Drives the BOUND SWEEP: with every tab
    // bound the gate would otherwise never fire again, and a `claude` restarted
    // inside the one open tab would never be noticed (increment E's supersede
    // unreachable in its commonest shape). See promotionPassReason.
    let lastPassAt = 0;
    const tick = () => {
      // A pass is async; overlapping passes could plan two records from one
      // discovery. One at a time.
      if (running) return;
      const reason = promotionPassReason(
        sessionsRef.current.map((s) => s.id),
        getThreads(),
        Date.now(),
        lastPassAt
      );
      if (!reason) return;
      lastPassAt = Date.now();
      if (reason === "sweep") {
        log.debug("Promotion sweep — every tab is bound, re-checking for a restarted claude");
      }
      running = true;
      void runPromotionPass({
        liveSessionIds: () => sessionsRef.current.map((s) => s.id),
        threads: () => getThreads(),
        discover: discoverClaudeSessions,
        chatStartedOnDisk: claudeSessionExists,
        createThread: (args) => promoteThreadRecord(args).id, // startedAt → createdAt
        bindThread: (threadId, sessionId) => {
          bindThreadSession(threadId, sessionId);
          // SWIT-47: a shell promoted on `claude` carries its strip into the
          // thread — the transient panel key moves to the thread key.
          notePanelThreadBinding(sessionId);
          // SWIT-48: the promoted thread's strip leads with its ✦ page.
          ensurePageTab(sessionId);
        },
        // Decision 1: a restarted claude does not overwrite the old record's
        // uuid — the old thread is released (still revivable) and the pass
        // creates a new one through the SAME createThread above.
        unbindThread,
        // SWIT-65: a discovered conversation never went through prep — it has
        // no page tools, and the header chip should say so. Fill-if-missing:
        // a conversation WE launched re-detected under the same uuid keeps the
        // record its own launch wrote.
        markLaunched: (threadId) => {
          markThreadLaunched(threadId);
          noteThreadPreparedOutside(threadId);
        },
        persist: () => void saveThreadsToDisk(),
        defaultTitle: (repoName) => defaultThreadTitle(repoName),
        repoName: threadRepoName,
        log: (message) => log.info(message),
      }, reason).finally(() => {
        running = false;
      });
    };
    const id = window.setInterval(tick, PROMOTION_POLL_MS);
    return () => window.clearInterval(id);
  }, []);

  // ── View intents (SWIT-50) ─────────────────────────────────────────────────
  // How an agent's `view show` becomes a panel tab with no push channel: the
  // ACTIVE thread's views/ dir is polled at the pins cadence, and an id not
  // seen before opens INTO THE PREVIEW SLOT (SWIT-69: agent-driven opens
  // replace the one preview, never append). The FIRST listing per thread is a
  // BASELINE (marked seen, nothing opened): a revived thread's old views are
  // scratch surfaces that were gone by design, and re-opening them all on
  // revive would be the billion-tabs failure wearing a new hat. Per-thread
  // seen sets live for the app session only, in a ref.
  //
  // KNOWN SOFT EDGE (review): the deps don't subscribe to threadStore, so a
  // promotion binding a thread to the ALREADY-ACTIVE tab starts polling on
  // the next `sessions` churn (status flips land within seconds) rather than
  // instantly. Deliberate: a threadStore subscription here would re-render
  // App on every thread bump for a seconds-level win.
  // SWIT-67: questions no longer open a tab — the ✦ page's Open questions
  // section is the answering surface (the `question` artifact kind stays in
  // the build for restored workspaces; nothing creates it any more).
  const seenViewsRef = useRef(new Map<string, Set<string>>());
  // SWIT-79: when this poll last opened something per thread — the turn-end
  // next-thing hook stands down for INTENT_GRACE_MS after it (the agent's
  // own `show` wins the one preview slot).
  const lastIntentOpenRef = useRef(new Map<string, number>());
  const INTENT_GRACE_MS = 10_000;
  // SWIT-79: the agent's SETS (`view show` with `set:`) ride the same poll —
  // `sets.json` in the thread dir, read beside the views/ listing, the same
  // baseline rule, an unseen set id opening ONE set tab of those views.
  const seenSetsRef = useRef(new Map<string, Set<string>>());
  // SWIT-102: the agent's SHOWS (`page` op `show {address}`) ride the same
  // poll — `shows.json` in the thread dir, the same baseline rule (nothing
  // replays after a restart), an unseen show opening the doc / file / page /
  // view it names in the preview slot, FOCUSED: an explicit request, unlike
  // the turn-end hook's open-behind. The address goes through the resolver
  // the Evidence rows and nextThingFor use (showIntent.showTargetFor →
  // nextThing.resolveAddress), inside kb.resolveWithFreshKbDocs so a KB doc
  // written seconds ago is found (SWIT-101). An address nothing resolves
  // opens nothing — the tool result already said so.
  const seenShowsRef = useRef(new Map<string, Set<string>>());
  useEffect(() => {
    if (route.screen !== "terminal" || !activeSessionId) return;
    const thread = findThreadBySessionId(activeSessionId);
    if (!thread) return;
    const threadId = thread.id;
    const workingDir = thread.workingDir;
    const sessionId = activeSessionId;
    let cancelled = false;
    let busy = false;
    const tick = async () => {
      if (busy) return;
      busy = true;
      try {
        const [ids, setsRaw, showsRaw] = await Promise.all([
          listThreadViews(threadId),
          readThreadFile(threadId, "sets.json"),
          // Its own catch: a failed shows read must never take the views and
          // sets down with it — and it is NULL, not "": a failed read is no
          // listing at all, so it can never become the baseline (review of
          // 49ebb20, #2 — an empty baseline replayed every stored show on
          // the next good tick). showsPass skips the block for this tick.
          readThreadFile(threadId, "shows.json").catch(() => null),
        ]);
        if (cancelled) return;
        let seen = seenViewsRef.current.get(threadId);
        if (!seen) {
          // Baseline: everything already on disk is old news.
          seenViewsRef.current.set(threadId, new Set(ids));
        } else {
          for (const viewId of ids) {
            if (seen.has(viewId)) continue;
            seen.add(viewId);
            log.info(`View intent: thread=${threadId} view=${viewId} — opening in the preview slot`);
            // THE TAB BUDGET (SWIT-69, Eric: "only one or two tabs open"):
            // an AGENT-driven open takes the ONE preview slot, replacing what
            // was there — never a pinned append. A view Eric pins (double-
            // click) stays pinned; every view stays reachable from the page's
            // Evidence `views` group.
            lastIntentOpenRef.current.set(threadId, Date.now());
            openInPanel(sessionId, { kind: "view", threadId, viewId }, { preview: true });
          }
        }
        const sets = parseSetsFile(setsRaw);
        let seenSets = seenSetsRef.current.get(threadId);
        if (!seenSets) {
          seenSetsRef.current.set(threadId, new Set(sets.map((s) => s.id)));
        } else {
          // Oldest unseen first, so a burst lands with the newest as the preview.
          for (const set of [...sets].reverse()) {
            if (seenSets.has(set.id)) continue;
            seenSets.add(set.id);
            log.info(`Set intent: thread=${threadId} set=${set.id} (${set.ids.length}) — opening as one tab`);
            lastIntentOpenRef.current.set(threadId, Date.now());
            openInPanel(sessionId, setArtifactFor(threadId, set), { preview: true });
          }
        }
        const pass = showsPass(seenShowsRef.current.get(threadId), showsRaw);
        if (pass.kind === "baseline") {
          seenShowsRef.current.set(threadId, new Set(pass.ids));
        } else if (pass.kind === "open" && pass.shows.length > 0) {
          const seenShows = seenShowsRef.current.get(threadId)!;
          // The agent's path is relative to the THREAD'S working directory
          // (that is what the server checked); a repo file is addressed from
          // the project root — `place.prefix` is the difference.
          let place: { key: string; prefix: string } | null = null;
          try {
            place = projectPlaceForDir(await explorerProjects(), workingDir);
          } catch {
            // no registry — a repo path opens nothing; the rest still resolves
          }
          for (const show of pass.shows) {
            if (seenShows.has(show.id)) continue;
            const hit = await resolveWithFreshKbDocs((kbDocs, onKbMiss) =>
              showTargetFor(
                show.address,
                {
                  threadId,
                  kbDocs,
                  projectKey: place?.key ?? null,
                  pathPrefix: place?.prefix ?? "",
                  kbRoot: getKbRootForContext(),
                  workingDir,
                  onKbMiss,
                },
                show.where
              )
            );
            // A repo path resolves SYNTACTICALLY (the Evidence rule) — for a
            // show that is not enough: a file the viewer cannot render (not
            // there, a folder, binary, over explorer_read's cap) must open
            // nothing, not an error card in front of the user. The test is
            // the viewer's own read.
            const readable =
              hit === null ||
              hit.artifact.kind !== "repo-file" ||
              (await repoFileOpens(() => {
                const a = hit.artifact as Extract<Artifact, { kind: "repo-file" }>;
                return explorerRead(a.project, a.path);
              }));
            // Marked seen only AFTER the awaits: a tick cancelled mid-resolve
            // (this effect re-runs on every session churn) leaves the show
            // unseen, and the next tick takes it — never dropped, never twice.
            if (cancelled) return;
            seenShows.add(show.id);
            if (!hit || !readable) {
              log.info(`Show intent: thread=${threadId} show=${show.id} ${show.address} — nothing resolves, nothing opened`);
              continue;
            }
            log.info(`Show intent: thread=${threadId} show=${show.id} ${show.address} — opening in the preview slot, focused`);
            lastIntentOpenRef.current.set(threadId, Date.now());
            if (hit.artifact.kind === "view" && hit.anchor) {
              requestReportAnchor(viewOwnerKey(hit.artifact), hit.artifact.viewId, hit.anchor);
            }
            openInPanel(sessionId, hit.artifact, { preview: true });
          }
        }
      } catch {
        // A failed listing is a quiet tick — the next one retries.
      } finally {
        busy = false;
      }
    };
    void tick();
    const id = window.setInterval(() => void tick(), 2_500);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [route.screen, activeSessionId, sessions]);

  // Bridge "open terminal here" (Explorer project rows) to the SAME creation
  // path the repo picker uses — handleCreateSession → doCreateSession →
  // createSession(name, repo, workingDir) → addSession → pane focus, plus
  // doCreateSession's reveal of the terminal screen. Not a fork of it: the
  // affordance is a repo-picker choice made from the tree instead of the
  // dialog, and it must behave identically.
  //
  // NEVER-MUTATE GUARANTEE: this path only SPAWNS. There is no
  // writeToSession, no `cd`, no keystroke aimed at an existing terminal —
  // every existing shell (mid-command, running claude, or in a REPL) is
  // untouched. Decision 2 keeps the useful half and drops the risky one.
  //
  // Double-submit guard: the dialog path is protected by closing itself on
  // select, but `>_` stays under the cursor, and a session spawn is a slow
  // async call — a double-click would otherwise create two sessions in the
  // same repo. A ref, not state: the affordance unmounts when hover ends, so
  // component-local state would forget the in-flight spawn.
  useEffect(() => {
    registerExplorerActions({
      openTerminalHere: (name, workingDir) => {
        if (openTerminalBusyRef.current) return;
        openTerminalBusyRef.current = true;
        void handleCreateSession(name, name, workingDir).finally(() => {
          openTerminalBusyRef.current = false;
        });
      },
      // A `terminals` row in the Projects section (SWIT-31) is a plain tab
      // switch — the same intent as a tab click or a toast, through the same
      // path (it also lands on the terminal screen). A PANEL-OWNED session is
      // refused outright: the tree already filters them, and this is the
      // structural backstop — switchToSession would leave the tab alone but
      // still swap a pane onto the id, which is the second-live-view case.
      showSession: (id) => {
        if (isPanelOwnedSession(id)) return;
        switchToSession(id);
      },
    });
    return () => registerExplorerActions(null);
  }, [handleCreateSession, switchToSession]);

  // Publish session statuses + active session so thread rows can render live
  // status dots (statusConfig colors) and the active-row highlight.
  useEffect(() => {
    const statuses: Record<string, AgentStatus> = {};
    for (const s of sessions) statuses[s.id] = s.status;
    publishSessionStatuses(statuses, effectiveActiveSessionId);
    // TAB sessions only (panel-owned already filtered out of tabSessions) —
    // the menu's `shells` group derives from these minus thread-bound ones
    // (threadStore.selectShellSessions), so a promotion moves the row without
    // a second publication. Skip-if-unchanged lives in the store.
    publishMenuSessions(
      tabSessions.map((s) => ({
        id: s.id,
        name: s.name,
        workingDir: s.working_dir,
        status: s.status,
      }))
    );
    // SWIT-48 backstop for bindings the three explicit sites cannot see (a
    // RESTORED bound tab, a revive into the bound tab): the active thread's
    // strip leads with its page. Idempotent, so re-running costs nothing.
    if (activeSessionId) ensurePageTab(activeSessionId);
  }, [sessions, tabSessions, activeSessionId, effectiveActiveSessionId]);

  // The same publication, one layer over, for the PANEL (increment H): a
  // `session` artifact carries an id and nothing else, so the tab strip, the
  // header and the `+` picker read the name + live status from here. Separate
  // from the thread bridge above because it carries the NAME too, and because
  // panelStore must not import threadStore to get it.
  useEffect(() => {
    const labels = new Map<string, SessionLabel>();
    for (const s of sessions) {
      labels.set(s.id, { name: s.name, status: s.status, workingDir: s.working_dir });
    }
    publishSessionLabels(labels);
  }, [sessions]);

  // ── The next thing after a turn (SWIT-79, Ky's settleSurfaceAfterTurn) ────
  // THE SEAM: statusDetector's RUNNING → not-running transition per session,
  // delivered through this very handler (the funnel every emit path takes —
  // hidden panes included, since the registry dispatches the hook regardless
  // of mount). No timer: a turn ends when the detector says the agent stopped
  // producing, and that is the moment the page is worth re-reading. A
  // `waiting` mid-turn (a permission prompt) settles too — the page is then
  // unchanged and the once-per-key rule makes it a no-op.
  //
  // The page is reloaded FIRST (Ky's rule: a stale copy with no questions
  // would miss the block the agent just wrote), then lib/nextThing's rule:
  // the turn's reviewFirst → opened BEHIND the page when it is openable; else
  // open questions → the page's decisions block, in front (no new tab); else
  // the first To do row with an openable address → opened BEHIND the page in
  // the preview slot; else nothing. Offered ONCE per key (lib/nextThing).
  // TWO STAND-DOWNS, neither recorded (so the next settle may still offer):
  // (1) the preview is the strip's ACTIVE tab — an open-behind would REPLACE
  // the thing being read, in front (`isPreviewActive`); (2) a view the agent
  // showed in the same turn is the intent poll's to open, and it wins for
  // INTENT_GRACE_MS (a view, a set, or a `show`). The KB doc list is loaded
  // when the cache is cold and REFRESHED ONCE when an address that could be
  // a KB doc misses it (SWIT-101) — but only AFTER every stand-down and the
  // offer-once check (nextThing.decideTurnSettle), so a settle that opens
  // nothing costs no `kb_list` — and a KB doc the agent wrote this turn is
  // still never mis-read as a repo file.
  const prevStatusRef = useRef(new Map<string, AgentStatus>());
  const settleTurn = useCallback(async (sessionId: string) => {
    const thread = findThreadBySessionId(sessionId);
    if (!thread) return;
    const threadId = thread.id;
    try {
      const [pageRaw, answersRaw, inboxRaw, retractedRaw] = await Promise.all([
        readThreadFile(threadId, "page.json"),
        readThreadFile(threadId, "answers.json"),
        readThreadFile(threadId, "inbox.json"),
        readThreadFile(threadId, "retracted.json"),
      ]);
      const page = mergePage(
        parsePageFile(pageRaw),
        parseAnswersFile(answersRaw),
        parseInboxFile(inboxRaw),
        parseRetractedFile(retractedRaw)
      );
      // ONE resolver (review of 49ebb20, #7): the thread's place in its
      // project — key AND the cwd→project re-base — exactly as the page's
      // rows and the agent's `show` resolve.
      let place: { key: string; prefix: string } | null = null;
      try {
        place = projectPlaceForDir(await explorerProjects(), thread.workingDir);
      } catch {
        // no registry — a repo path stays plain text, the rest still resolves
      }
      // The thread's session may have moved under the awaits (a revive).
      const hostNow = () =>
        findThreadBySessionId(sessionId)?.id === threadId ? sessionId : getThreadById(threadId)?.sessionId ?? null;
      // FIRST against the CACHED list — no IPC (review of 49ebb20, #5: the
      // fresh-list resolve ran on nearly every settle, before the checks
      // that make most settles a no-op). A cold cache is loaded once; the
      // one refresh happens inside decideTurnSettle, after the stand-downs,
      // and only for a real KB miss that fell back to a repo file.
      let kbDocs = getCachedDocList();
      if (kbDocs === null) kbDocs = await refreshDocList().catch(() => null);
      const decision = await decideTurnSettle(page, {
        ctx: { threadId, projectKey: place?.key ?? null, pathPrefix: place?.prefix ?? "" },
        kbDocs,
        refreshKbDocs: () => refreshDocList(),
        previewActive: () => {
          const h = hostNow();
          return h !== null && isPreviewActive(h);
        },
        intentRecent: () => Date.now() - (lastIntentOpenRef.current.get(threadId) ?? 0) < INTENT_GRACE_MS,
      });
      if (decision.act === "none") {
        clearNextThingOffer(threadId);
        return;
      }
      const host = hostNow();
      if (!host) return;
      if (decision.act === "questions") {
        if (!offerNextThing(threadId, decision.next.offerKey)) return;
        log.info(`Next thing: thread=${threadId} — ${decision.next.label}`);
        requestPageFocus(threadId, "decisions");
        activatePageTab(host);
        return;
      }
      if (decision.act === "stand-down") {
        // A reviewFirst that names nothing openable (a ticket key) is the
        // page's line to print; there is nothing for the hook to open.
        if (decision.reason === "preview") {
          log.info(`Next thing: thread=${threadId} — ${decision.next.label} (stood down: the preview is being read)`);
        }
        return;
      }
      const next = decision.next;
      if (!offerNextThing(threadId, next.offerKey)) return;
      log.info(`Next thing: thread=${threadId} — ${next.label} (opened behind the page)`);
      if (next.artifact.kind === "view" && next.anchor) {
        requestReportAnchor(viewOwnerKey(next.artifact), next.artifact.viewId, next.anchor);
      }
      openInPanel(host, next.artifact, { preview: true, focus: false });
    } catch (err) {
      log.warn(`Next thing failed thread=${threadId}: ${err}`);
    }
  }, []);

  const handleStatusChange = useCallback(
    (sessionId: string, status: AgentStatus) => {
      updateSessionStatus(sessionId, status);
      const prev = prevStatusRef.current.get(sessionId);
      prevStatusRef.current.set(sessionId, status);
      if (prev === "running" && status !== "running" && status !== "exited") {
        void settleTurn(sessionId);
      }
      if (status === "waiting" && sessionId !== effectiveActiveIdRef.current) {
        const session = sessionsRef.current.find((s) => s.id === sessionId);
        if (session) {
          addToast(sessionId, session.name, "Needs your input", true);
        }
      } else if (status !== "waiting") {
        // Session left waiting state — dismiss any lingering toasts for it
        dismissBySessionId(sessionId);
      }

      // Desktop notifications: fire when window is unfocused OR when a
      // non-active session needs attention (user is looking at another tab)
      const isBackground = !document.hasFocus();
      const isDifferentTab = sessionId !== effectiveActiveIdRef.current;
      if ((status === "waiting" || status === "error") && (isBackground || isDifferentTab)) {
        // Taskbar flash only when window is unfocused (no effect if already focused)
        if (isBackground) {
          flashTaskbar();
        }

        // Throttle: don't re-notify the same session within 30s
        const now = Date.now();
        const lastTime = lastNotifyRef.current.get(sessionId) ?? 0;
        if (now - lastTime > 30_000) {
          lastNotifyRef.current.set(sessionId, now);
          const session = sessionsRef.current.find((s) => s.id === sessionId);
          const name = session?.name ?? "Session";
          if (status === "waiting") {
            notify("Session needs input", `${name} is waiting for your response`);
          } else {
            notify("Session error", `${name} encountered an error`);
          }
        }
      }
    },
    [updateSessionStatus, addToast, dismissBySessionId, settleTurn]
  );

  // (Tab reorder/move retired with the tab strip — SWIT-45. Session ORDER
  // still exists in state for Ctrl+[ ] cycling, it just has no drag surface.)

  // ONE NAME, TWO SURFACES (2026-08-02). A tab and the thread bound to it are
  // the same conversation seen from the tab bar and from the side menu, and
  // they START synced — handleCreateThread passes one title to both. Only
  // RENAME forked them: renaming the tab left the thread row saying the old
  // thing, so Eric had to type the name twice and the two lists disagreed
  // about what he was working on.
  //
  // Both directions go through the PRIMITIVES (renameThread /
  // renameSessionLocal), never through each other's handler, so there is no
  // ping-pong to guard against; `renameThread` also returns early when the
  // title is unchanged. A tab with no thread is unaffected — a `Ctrl+T` shell
  // has no record to keep in step (see the promote-on-claude rule).
  const handleRenameTab = useCallback(
    (id: string, newName: string) => {
      renameSessionLocal(id, newName);
      renameSession(id, newName).catch(console.error);
      const thread = findThreadBySessionId(id);
      if (thread) {
        renameThread(thread.id, newName);
        void saveThreadsToDisk();
      }
    },
    [renameSessionLocal]
  );

  const handleAutoTask = useCallback(
    (task: { text: string; fingerprint: string; priority: "high" | "med" | "low"; category: string }, sessionId: string) => {
      const session = sessionsRef.current.find((s) => s.id === sessionId);
      addAutoTask(task, sessionId, session?.repo);
    },
    [addAutoTask]
  );

  const handleExport = useCallback(async () => {
    const id = effectiveActiveIdRef.current;
    if (!id) return;
    const session = sessionsRef.current.find((s) => s.id === id);
    if (!session) return;
    try {
      const { exportSessionOutput } = await import("./lib/export");
      await exportSessionOutput(id, session.name);
    } catch (err) {
      log.error(`Export failed: ${err}`);
    }
  }, []);

  const toggleSearch = useCallback(() => {
    setSearchOpen((prev) => !prev);
  }, []);

  // Wire (or rewire) the PiP router for a given session. Tears down any
  // existing router first. Used both on initial open and on session switch
  // from PiP's tab strip.
  const setupPipRouter = useCallback(async (sessionId: string) => {
    pipRouterCleanupRef.current?.();
    pipRouterCleanupRef.current = null;

    let isReady = false;
    let snapshotSent = false;
    const unlistenPipReady = await onPipReady((payload) => {
      if (payload.sessionId !== sessionId || snapshotSent) return;
      const snapshot = serializeForPip(sessionId);
      const text = snapshot?.text ?? "";
      // The pinned grid when there is no terminal to ask (SWIT-103) — the
      // mirror is created at the same constants, so it must not be told 80×24.
      const cols = snapshot?.cols ?? TERMINAL_COLS;
      const rows = snapshot?.rows ?? TERMINAL_ROWS;
      log.info(`PiP ready id=${sessionId}, sending snapshot length=${text.length} cols=${cols} rows=${rows}`);
      void sendPipOutput(sessionId, { type: "snapshot", text, cols, rows }).catch((e) =>
        log.warn(`PiP snapshot send failed: ${e}`)
      );
      snapshotSent = true;
      // Order matters: flip isReady AFTER the snapshot is queued so any PTY
      // chunk that fires next on main's session:output handler is forwarded
      // strictly after the snapshot in PiP's event queue.
      isReady = true;
    });
    const unlistenPty = await onSessionOutput(sessionId, (b64data: string, gen: number) => {
      if (!isReady) return; // pre-snapshot chunks are already in the snapshot
      // Mirror the registry's stale-generation drop: after an in-place
      // restart, the dying old reader's chunks are filtered from main's
      // terminal — PiP must not render bytes main never shows.
      if (gen !== getSessionGeneration(sessionId)) return;
      void sendPipOutput(sessionId, { type: "pty", data: b64data }).catch((e) =>
        log.warn(`PiP pty forward failed: ${e}`)
      );
    });
    pipRouterCleanupRef.current = () => {
      unlistenPipReady();
      unlistenPty();
    };
  }, []);

  const handleTogglePip = useCallback(async () => {
    const isOpen = await isPipWindowOpen().catch(() => false);
    if (isOpen) {
      try {
        await closePipWindow();
      } catch (e) {
        log.warn(`Failed to close PiP window: ${e}`);
      }
      pipRouterCleanupRef.current?.();
      pipRouterCleanupRef.current = null;
      setPipSessionId(null);
      // The window may have been hosting an ARTIFACT rather than a terminal
      // (increment F) — closing it returns that artifact to the panel, exactly
      // as the window's own × does.
      clearPoppedOutArtifact();
      return;
    }
    const sessionId = effectiveActiveIdRef.current;
    if (!sessionId) return;

    // Wire the PiP router BEFORE opening the window. Listeners must be live
    // before pip:ready can arrive, otherwise the snapshot is never sent and
    // the first burst of PTY chunks is dropped on the floor.
    await setupPipRouter(sessionId);

    try {
      await openPipWindow(sessionId);
      setPipSessionId(sessionId);
    } catch (e) {
      log.warn(`Failed to open PiP window: ${e}`);
      pipRouterCleanupRef.current?.();
      pipRouterCleanupRef.current = null;
    }
  }, [setupPipRouter]);

  // ── Artifact panel (workstation v2) ──
  // Panel state is per-TAB (Decision 1), so everything here keys on
  // `activeSessionId` — the TAB — and deliberately NOT on
  // effectiveActiveSessionId, which follows the focused PANE in a split.
  // Requirements: a split terminal + panel "just shares the width"; moving
  // pane focus must not swap or blank the panel, and persistence must not
  // fork one binding per pane.
  //
  // Ctrl+Shift+P is a TRUE toggle now that A3's routing gives the panel an
  // open path: it hides the WHOLE panel — the entire tab strip, since one
  // session can now hold many artifacts (panelStore remembers the strip per
  // tab) — and restores it on the next press. The status-bar chip is shown
  // ONLY when the chord would actually do something, so it never advertises a
  // no-op. Closing ONE artifact is the strip's own `×`, not this chord.
  const handleTogglePanel = useCallback(() => {
    const sessionId = activeIdRef.current;
    // A genuinely dead chord stays dead — no panel and no memory means no
    // screen change either (the StatusBar chip is hidden in that state, so
    // this only guards the raw keystroke).
    if (!panelToggleAvailableFor(sessionId)) return;
    // Content first, screen second — exactly applyOpenDecision's order. The
    // panel renders ONLY on the terminal screen while the chord and the chip
    // are live on every screen, so without this reveal a press from KB /
    // Explorer opens or closes a surface the user cannot see and reads as a
    // no-op: the same "advertising a dead chord" lie the chip gate exists to
    // prevent, just from the other direction.
    togglePanel(sessionId);
    if (getNavState().route.screen !== "terminal") navigate({ screen: "terminal" });
  }, []);

  // The THREAD HEADER's panel chevron (the capsule at the header's right end).
  // It is NOT a plain alias for the chord: a toggle on a tab
  // that has never opened anything would do nothing at all, and a button that
  // visibly does nothing is the dead affordance we have now fixed twice. So:
  //
  //   · panel open, or hidden-but-remembered → toggle it (exactly the chord);
  //   · nothing ever opened here → open the `+` PICKER, which is the manual
  //     "open an artifact" flow the button is really promising.
  //
  // Same content-first-screen-second order as the chord, and for the same
  // reason: the panel and its picker live on the terminal screen, so acting
  // from KB/Explorer without revealing it would read as a no-op.
  const handlePanelButton = useCallback(() => {
    const sessionId = activeIdRef.current;
    if (!sessionId) return;
    if (panelToggleAvailableFor(sessionId)) togglePanel(sessionId);
    else openArtifactPicker(sessionId);
    if (getNavState().route.screen !== "terminal") navigate({ screen: "terminal" });
  }, []);

  // ── Composer (increment D) ──
  // Ctrl+Shift+M toggles the composer on the FOCUSED PANE's session, not the
  // tab's — deliberately the opposite of the panel above, and for the same
  // underlying reason. The panel is per-TAB because a split "just shares the
  // width"; the composer is per-PANE because it TYPES INTO A SESSION, and in a
  // split the session your keystrokes reach is the focused pane's (Decision 2).
  // Same target `handleSendToThread` writes to.
  //
  // The terminal screen is revealed first, mirroring handleTogglePanel: the
  // composer renders only there, so toggling from KB/Explorer would otherwise
  // flip a surface the user cannot see.
  const handleToggleComposer = useCallback(() => {
    const sessionId = effectiveActiveIdRef.current ?? activeIdRef.current;
    if (!sessionId) return;
    toggleComposer(sessionId);
    if (getNavState().route.screen !== "terminal") navigate({ screen: "terminal" });
  }, []);

  // The KB root never changes while the app runs — fetch it once so T8's
  // builders can emit ABSOLUTE doc paths (a thread's cwd is a repo; a
  // KB-relative path is not resolvable from inside the conversation). On
  // failure the refs stay KB-relative, which is weaker but still honest.
  useEffect(() => {
    kbRoot()
      .then(setKbRootForContext)
      .catch((err) => log.warn(`kb_root unavailable — agent refs stay KB-relative: ${err}`));
    // Same shape, same reason, for PANEL TERMINALS: a live shell's ref is its
    // transcript file, which needs the mirror directory's absolute path. On
    // failure a session artifact simply has no ref, which is the behaviour that
    // shipped before the linkage existed — degraded, never wrong.
    scrollbackRoot()
      .then(setScrollbackRootForContext)
      .catch((err) =>
        log.warn(`scrollback_root unavailable — panel terminals stay unreferenceable: ${err}`)
      );
    // And the per-thread data root (SWIT-48): what lets a thread's page be
    // NAMED to an agent as a file. Unset = a page has no ref — degraded.
    threadsRoot()
      .then(setThreadsRootForContext)
      .catch((err) => log.warn(`threads_root unavailable — pages stay unreferenceable: ${err}`));
    // SWIT-64: the backlog, loaded once. A failed read leaves the store
    // unloaded — no write can then clobber a file we could not read.
    void initBacklog();
  }, []);

  // T8 seam 2 — send-to-thread. TYPES the reference into the terminal and
  // STOPS: no trailing \r, because pressing Enter for the user is exactly the
  // dishonesty this feature refuses. He reads it, edits it, sends it.
  //
  // Target = the FOCUSED session (the pane his keystrokes actually go to),
  // falling back to the tab's own session; in the common unsplit case they are
  // the same id. The terminal screen is revealed first — typing into a surface
  // he cannot see would read as a no-op — and the terminal is focused after
  // the write so the very next key lands in the composer.
  //
  // NOTE (verified against terminalRegistry): this write is IPC, not xterm
  // onData, so it does NOT feed the chatStarted detector — see the comment on
  // armChatStartDetector. The user's Enter DOES reach the detector, but with
  // `hasContent` still false (the detector never saw our text), so a bare
  // Enter on a send-to-thread line does not flip the hint. Harmless by
  // design: chatStarted is a UI hint only and revive decides from disk ground
  // truth (claude_session_exists), which re-syncs the hint on the next launch.
  const handleSendToThread = useCallback((text: string) => {
    const sessionId = effectiveActiveIdRef.current ?? activeIdRef.current;
    if (!sessionId || text.length === 0) return;
    if (getNavState().route.screen !== "terminal") navigate({ screen: "terminal" });
    log.info(`Send to thread session=${sessionId}: ${text}`);
    // SWIT-117: under the chat view the reference goes into the COMPOSER (the
    // input you can see), still unsent — the Enter stays the user's.
    if (isChatShownFor(sessionId) && insertIntoComposer(sessionId, text)) return;
    // Queued behind any composed send in flight (SWIT-99) — typed before that
    // message's Enter, the reference would be submitted with it, and this
    // seam's rule is that the Enter is the user's.
    afterPendingSends(sessionId, () => writeToSession(sessionId, text))
      .then(() => getTerminal(sessionId)?.terminal.focus())
      .catch((err) => log.error(`Failed to type reference into session=${sessionId}: ${err}`));
  }, []);

  // SUBMIT a composed message (SWIT-75 — the deck's `send N notes → thread`):
  // the message goes through the composer's wire format here (composeSend →
  // deliverComposed: one bracketed paste, then the one Enter as its own
  // write — SWIT-99) and the outcome is RETURNED, so the caller marks its
  // notes sent only when both PTY writes succeeded. THE TARGET IS THE THREAD'S OWN SESSION, not the active tab
  // (review #1): the first cut targeted whatever shell owned the active tab,
  // and with claude exited there the batch ran as PowerShell commands while
  // the write "succeeded" and the notes were stamped sent. So the session is
  // resolved from the deck's threadId through `batchSendTarget` — launched
  // (the composer's own signal, cleared by markThreadSessionExited) AND the
  // session still in our list and not exited (ground truth here; the button
  // reads the published statuses for the same rule) — and a miss REJECTS
  // with the reason, writing nothing. No tab switch: the deck must stay on
  // screen for its `sent` line, and the thread's tab is normally this one.
  //
  // SWIT-77 review fix (F4): a submit is a REAL user turn exactly as a
  // composer send is, so it marks `chatStarted` the same explicit way
  // (writeToSession bypasses the input detector on purpose — Composer's
  // Decision 4) with the same critical-field flush; the notes batch (SWIT-75)
  // rides the same seam and gets the fix for free. (F6): the batch's
  // `convention` answers are appended to conventions.md HERE, after the
  // write succeeded — the decision is final when it goes, never on each
  // save (pick A → change → pick B used to write two lines). SECONDARY to
  // the message, which the agent already has: a failed append is logged and
  // toasted, never thrown.
  const submittingThreadsRef = useRef(new Set<string>());
  const handleSubmitToThread = useCallback(
    async (threadId: string, message: string, opts?: { conventions?: readonly ConventionEntry[] }) => {
      const thread = getThreadById(threadId);
      const live =
        !!thread?.sessionId &&
        sessionsRef.current.some((s) => s.id === thread.sessionId && s.status !== "exited");
      const target = batchSendTarget(thread, isThreadLaunched(threadId), live);
      if (target.sessionId === null) throw new Error(target.reason);
      const sessionId = target.sessionId;
      // The composer's wire format (SWIT-99): the text, a settle wait, then
      // the Enter as its own write — resolved only once the Enter went.
      const composed = composeSend(message);
      if (!composed) return;
      // One batch per thread at a time. The caller's own `sending` flag is
      // component state and a remount (a deck step) resets it while this
      // send is still waiting out its settle — a second click would type
      // the same batch twice.
      if (submittingThreadsRef.current.has(threadId)) throw new Error("already sending");
      submittingThreadsRef.current.add(threadId);
      if (getNavState().route.screen !== "terminal") navigate({ screen: "terminal" });
      log.info(`Submit to thread=${threadId} session=${sessionId}: ${composed.body.length} bytes`);
      try {
        // A TypedNotSentError (text in, Enter failed) reaches the caller with
        // its own wording — "typed, but the Enter failed" — so a retry is not
        // mistaken for the first attempt.
        await deliverComposed((data) => writeToSession(sessionId, data), composed, { key: sessionId });
      } finally {
        submittingThreadsRef.current.delete(threadId);
      }
      if (thread && !thread.chatStarted) {
        log.info(`Batch submit — chatStarted id=${threadId}`);
        markChatStarted(threadId);
        // Same critical-field flush as the detector and composer paths:
        // losing chatStarted to a crash inside the 30s periodic window
        // would relaunch instead of resume.
        void saveThreadsToDisk();
      }
      if ((effectiveActiveIdRef.current ?? activeIdRef.current) === sessionId) {
        if (!(isChatShownFor(sessionId) && focusComposerFor(sessionId))) getTerminal(sessionId)?.terminal.focus();
      }
      for (const c of opts?.conventions ?? []) {
        // SWIT-58: a standing rule is written down where the next agent (and
        // the next mock) reads it — by the APP, through the fixed-path append
        // in Rust; the agent never edits conventions.md for this.
        try {
          await appendConvention(conventionLine(c.question, c.answer, thread?.title ?? null));
          log.info(`Convention recorded question=${c.questionId} thread=${threadId}`);
        } catch (err) {
          log.error(`Convention append failed question=${c.questionId} thread=${threadId}: ${err}`);
          addToast(NO_SESSION, "Convention not recorded", String(err));
        }
      }
    },
    [addToast]
  );

  // POP OUT (increment F, Decision 2) — hand the panel's active artifact to
  // the FLOATING window, which is the same window Ctrl+Shift+O mirrors a
  // terminal into. One window lifecycle, two host modes:
  //
  //   · window already open (terminal mirror or another artifact) → RE-AIM it
  //     over `pip:host`. Closing and recreating a window that is already on
  //     screen would flash and would lose its position and size.
  //   · window closed → open it straight into artifact mode via the URL.
  //
  // The store is only told AFTER the window actually has it: a failed open must
  // not leave the panel showing "it's in the floating window" for a window that
  // does not exist. The terminal router is torn down either way — the window is
  // no longer mirroring a shell, and leaving the forwarder live would keep
  // pushing PTY bytes at a page with no terminal to write them to.
  const handlePopOutArtifact = useCallback(
    async (artifact: Artifact) => {
      const sessionId = activeIdRef.current;
      const json = JSON.stringify(artifact);
      const wasOpen = await isPipWindowOpen().catch(() => false);
      try {
        if (wasOpen) {
          await sendPipHost(json);
        } else {
          // `sessionId` still rides along so the window can fall back to a
          // terminal mirror if the artifact is ever taken away from it.
          await openPipWindow(sessionId ?? "", json);
        }
      } catch (e) {
        log.warn(`Failed to pop artifact out to the floating window: ${e}`);
        return;
      }
      pipRouterCleanupRef.current?.();
      pipRouterCleanupRef.current = null;
      setPipSessionId(null);
      if (sessionId) setPoppedOutArtifact(sessionId, artifact);
    },
    []
  );

  // ── PANEL TERMINALS (increment H) ────────────────────────────────────────
  // A shell that lives in the panel instead of a pane. Three actions, all of
  // them App's because they touch sessions, the pane layout or the confirm
  // dialog — the panel owns only the artifact record.

  /** `+ → new terminal` is in flight (double-submit guard). Its own ref, not
   *  the Explorer's: a spawn from the tree must not silently swallow a `+`. */
  const panelTerminalBusyRef = useRef(false);

  // CREATE — through App's EXISTING creation path (doCreateSession), never a
  // fork of it, then open the result as a `session` artifact in the tab that
  // asked. The three store writes after the await are SYNCHRONOUS and
  // deliberately so: `addSession` makes the new session active and (for that
  // instant) a tab-bar candidate, and React 18 batches all of it into ONE
  // commit — so the session is already panel-owned by the time anything
  // renders, and the active tab never visibly moves.
  const handleCreatePanelTerminal = useCallback(
    (tabSessionId: string, target: NewPanelTerminal) => {
      if (panelTerminalBusyRef.current) return;
      panelTerminalBusyRef.current = true;
      void (async () => {
        try {
          const info = await doCreateSession(
            target.name,
            target.repo,
            target.workingDir,
            target.repoColor,
            target.group
          );
          log.info(`Panel terminal created id=${info.id} tab=${tabSessionId} dir=${target.workingDir}`);
          openInPanel(tabSessionId, { kind: "session", sessionId: info.id });
          switchToSessionDirect(tabSessionId);
        } catch (err) {
          log.error(`Failed to create panel terminal: ${err}`);
          addToast(NO_SESSION, `Cannot open ${target.name}`, String(err));
        } finally {
          panelTerminalBusyRef.current = false;
        }
      })();
    },
    [doCreateSession, switchToSessionDirect, addToast]
  );

  // FLUSH — write a session's buffer to its AGENT-FACING transcript, now.
  //
  // This is the whole of the panel-terminal → agent linkage on App's side. A
  // running shell is not something claude can attach to, but its output is
  // text, and text is a file claude can Read. Two things make that honest:
  //
  //  · PLAIN TEXT, not the restore mirror. `<id>.txt` is an xterm serialize
  //    (SGR runs, absolute cursor moves) because restore and PiP write it back
  //    into a terminal; an agent handed that is being handed noise. So this
  //    writes `<id>.transcript.txt` from `plainTextTerminal`.
  //  · FRESHNESS. Nothing writes the transcript on a timer, so it is produced
  //    HERE, at the moment a reference to it is built — a reference typed a
  //    second after `pnpm dev` failed must point at a file that contains the
  //    failure, not at whatever a background save last happened to catch.
  //
  // Never rejects: a failed flush leaves an older (or absent) file, and the
  // reference is still worth typing — its wording already tells the agent the
  // file is a snapshot to re-read.
  const handleFlushTerminalTranscript = useCallback(async (sessionId: string) => {
    const text = plainTextTerminal(sessionId);
    if (text === null) return;
    try {
      await saveTranscript(sessionId, text);
    } catch (err) {
      log.warn(`Transcript flush failed id=${sessionId} — the agent gets an older file: ${err}`);
    }
  }, []);

  // PROMOTE — MOVE the session to the tab bar. ONE LIVE VIEW ACROSS THE MOVE,
  // guaranteed by taking two commits instead of one:
  //
  //   1. PARK inside flushSync. The artifact leaves the strip, so the panel
  //      UNMOUNTS its TerminalPane — the instance parks in the keep-alive root
  //      and keeps consuming PTY output. Ownership is RETAINED, so the pane
  //      tree cannot mount it in this commit. flushSync is what makes the
  //      unmount happen here rather than whenever React next renders.
  //   2. RELEASE + place. Ownership ends and the tab bar / pane tree take it;
  //      the single-pane branch mounts it and `acquireTerminal` ADOPTS the
  //      parked instance (scrollback intact, nothing replayed).
  //
  // No steal can fire: at the moment acquireTerminal runs, the panel's mount
  // has already released the instance, so `adopt` sees no owner.
  const handlePromotePanelTerminal = useCallback(
    (sessionId: string) => {
      const session = sessionsRef.current.find((s) => s.id === sessionId);
      if (!session) {
        // Nothing to promote — just stop claiming it.
        releasePanelSession(sessionId);
        return;
      }
      log.info(`Promoting panel terminal to tab id=${sessionId}`);
      // Both halves are tagged `promote-move` so the removal audit reads as a
      // MOVE rather than as two unexplained drops (see panelStore's audit).
      flushSync(() => parkPanelSession(sessionId, "promote-move"));
      releasePanelSession(sessionId, "promote-move");
      if (!paneLayout.root) paneLayout.initLayout(sessionId);
      switchToSession(sessionId);
    },
    [paneLayout, switchToSession]
  );

  // CLOSE — and ASK when the process is alive. A dev server dying because a
  // tab closed is exactly the surprise this app should not have, so the guard
  // states what each outcome does instead of hiding two of them behind one
  // button. Enter is unbound (increment E's rule for a destructive default):
  // Cancel holds focus, and the destructive button here would end a process.
  const handleClosePanelTerminal = useCallback(
    (_tabSessionId: string, sessionId: string) => {
      const session = sessionsRef.current.find((s) => s.id === sessionId);
      // Nothing alive to protect: the record is gone, or the shell already
      // exited (its buffer is the only thing left, and closing the tab is what
      // the user just asked for). Even here the view is taken away FIRST —
      // releasing ownership before `removeSession` lands would leave one commit
      // in which the pane tree could mount a session that is being disposed.
      if (!session) {
        releasePanelSession(sessionId);
        return;
      }
      if (session.status === "exited") {
        flushSync(() => parkPanelSession(sessionId));
        void destroySession(sessionId);
        return;
      }
      const name = session.name;
      setConfirmState({
        open: true,
        title: "This terminal is still running",
        message:
          `"${name}" has a live process in this panel tab.\n\n` +
          `Keep it running — closes the tab only. The shell keeps going with no view; ` +
          `reopen it from the panel's + under "running terminals" (this app session only — ` +
          `a restart respawns it as an ordinary tab).\n\n` +
          `Promote to tab — moves it to the tab bar, scrollback intact, still one live terminal.\n\n` +
          `Kill it — ends the process and closes the session. Its scrollback goes with it.`,
        confirmLabel: "Kill it",
        enterConfirms: false,
        extraActions: [
          {
            label: "Keep it running",
            onClick: () => {
              closeConfirm();
              parkPanelSession(sessionId);
            },
          },
          {
            label: "Promote to tab",
            onClick: () => {
              closeConfirm();
              handlePromotePanelTerminal(sessionId);
            },
          },
        ],
        onConfirm: () => {
          closeConfirm();
          // Take the view away FIRST (park + commit), then kill: the pane tree
          // must never mount a session that is being disposed, and
          // destroySession's own `releasePanelSession` ends ownership in the
          // same batch as `removeSession`.
          flushSync(() => parkPanelSession(sessionId));
          void destroySession(sessionId);
        },
      });
    },
    [closeConfirm, destroySession, handlePromotePanelTerminal]
  );

  // ── ANSWER a page question (SWIT-51; SWIT-77 the batch) — Home calls it too ──
  // Answering SAVES, never sends: the answer is written to answers.json (the
  // app's file) and NOTHING is typed — the agent hears every answer at once,
  // as ONE "Decisions:" message, when Eric presses `Send decisions` on the
  // page (PageView's DecisionsBlock → submitToThread, the 0.10.0 seam). A
  // rejection here = the write failed; the view keeps the text in the box.
  // A `convention` answer is appended to conventions.md at SEND, not here
  // (handleSubmitToThread — the decision is final when it goes).
  const handleAnswerQuestion = useCallback(
    async (threadId: string, questionId: string, answerText: string): Promise<"saved"> => {
      await writeThreadAnswer(threadId, questionId, answerText); // throws → the view keeps the text
      log.info(`Question answered id=${questionId} thread=${threadId} — saved on the page (unsent)`);
      return "saved";
    },
    []
  );

  // THE ONE LIVE VIEW of a panel terminal. Handed to ArtifactPanel, which
  // renders it in exactly one place (the body of the active tab of the active
  // tab's panel) and nowhere else — ArtifactSurface deliberately refuses to
  // draw a terminal, so no other host can become a second view.
  //
  // A plain function, not a useCallback: ArtifactPanel is not memoized, so it
  // re-renders with App and this closure is always current.
  const renderPanelSession = (panelSessionId: string): ReactNode => {
    const session = sessions.find((s) => s.id === panelSessionId);
    if (!session) {
      // The artifact outlived its session (a failed restore, or a race with a
      // close). Say so rather than painting an empty black column.
      return (
        <div
          style={{
            flex: 1,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 24,
            textAlign: "center",
            fontSize: 11,
            color: "var(--text-dim)",
          }}
        >
          This terminal's session is gone.
        </div>
      );
    }
    return (
      <>
        {/* THE OFFER, FOR A SHELL THAT HAS NO HEADER (2026-08-02). Detection
            already ran here — `noteDevServerOutput` hangs off the registry's
            per-session output hook, so a `pnpm dev` in the panel was noticed
            whether or not anything was mounted — but the chip lives on
            SessionHeader, which a panel terminal does not render. The offer was
            therefore recorded and INVISIBLE: reachable only if you thought to
            open `+` and read the detected-URL list. Since the panel is exactly
            where Eric runs dev servers, that was the common case failing.

            Rendered as a SIBLING above TerminalPane (whose root is `flex: 1`
            inside the panel's column), so it costs no layout while there is no
            offer and, when one appears, the resulting height change is a pane
            move over the pinned terminal grid like any other (SWIT-103 —
            nothing resizes). Same component, same rules, same wording —
            not a second implementation that could drift. */}
        <DevServerOffer session={session} compact={false} framed />
        <TerminalPane
        key={session.id}
        session={session}
        // The panel only renders on the terminal screen at all, so this is the
        // same condition every other panel body gets — and it drives the same
        // show/hide + WebGL path a pane's does. `isFocused` is FALSE: mounting
        // a panel terminal must not steal the keyboard from the pane Eric is
        // typing in. Clicking it focuses it, exactly like any terminal.
        visible={route.screen === "terminal"}
        searchOpen={false}
        onCloseSearch={() => setSearchOpen(false)}
        onExited={handleSessionExited}
        onStatusChange={handleStatusChange}
        onAutoTask={handleAutoTask}
        onResolveTask={resolveByFingerprint}
        onRestart={handleRestartSession}
        isFocused={false}
        />
      </>
    );
  };

  // Bridge them to the panel header + the wireframe pin rail (module singleton —
  // see panelStore.PanelActions).
  //
  // REGISTERED ONCE, THROUGH A REF — load-bearing, not tidiness.
  // `registerPanelActions` calls the store's `bump()`, which re-renders every
  // panelStore subscriber, App among them (`usePanelIdentity`,
  // `usePanelOwnedSessions`, …). An effect keyed on the HANDLERS' identities
  // therefore closes a feedback loop the moment any one of them is unstable —
  // and `handlePromotePanelTerminal` depends on `paneLayout`, which
  // `usePaneLayout` rebuilds as a fresh object literal every render (it
  // memoizes its fields, not the bag), with `handleClosePanelTerminal`
  // inheriting the instability through its own dep list. Increment H shipped
  // exactly that: render → new handler → effect → bump → render, until React
  // gave up with "Maximum update depth exceeded" and threw it out of <App>,
  // ABOVE every ScreenErrorBoundary — the tree unmounted and the app booted to
  // a BLACK WINDOW. Registering identity-independently makes that loop
  // impossible rather than merely absent for today's dep arrays; the ref keeps
  // the forwarded closures current without ever re-registering.
  const panelActionsRef = useRef<PanelActions | null>(null);
  panelActionsRef.current = {
    sendToThread: handleSendToThread,
    submitToThread: handleSubmitToThread,
    answerQuestion: handleAnswerQuestion,
    popOutArtifact: (artifact) => void handlePopOutArtifact(artifact),
    createPanelTerminal: handleCreatePanelTerminal,
    promotePanelTerminal: handlePromotePanelTerminal,
    closePanelTerminal: handleClosePanelTerminal,
    flushTerminalTranscript: handleFlushTerminalTranscript,
  };
  useEffect(() => {
    registerPanelActions({
      sendToThread: (text) => panelActionsRef.current?.sendToThread(text),
      submitToThread: (threadId, message, opts) =>
        panelActionsRef.current?.submitToThread?.(threadId, message, opts) ??
        Promise.reject(new Error("the app is not ready to send")),
      answerQuestion: (threadId, questionId, answerText) =>
        panelActionsRef.current?.answerQuestion(threadId, questionId, answerText) ??
        Promise.reject(new Error("the app is not ready to answer")),
      popOutArtifact: (artifact) => panelActionsRef.current?.popOutArtifact(artifact),
      createPanelTerminal: (tabSessionId, target) =>
        panelActionsRef.current?.createPanelTerminal(tabSessionId, target),
      promotePanelTerminal: (sessionId) =>
        panelActionsRef.current?.promotePanelTerminal(sessionId),
      closePanelTerminal: (tabSessionId, sessionId) =>
        panelActionsRef.current?.closePanelTerminal(tabSessionId, sessionId),
      flushTerminalTranscript: (sessionId) =>
        panelActionsRef.current?.flushTerminalTranscript(sessionId) ?? Promise.resolve(),
    });
    return () => registerPanelActions(null);
  }, []);

  // "Bring it back" (the panel's `↙ back`, and the placeholder's button) —
  // clearing the record is the panel's half; the WINDOW is App's, so it closes
  // here. Subscribing to the identity is how App notices the store-side clear.
  const poppedOutIdentity = usePoppedOutIdentity();
  const hadPoppedOutRef = useRef(false);
  useEffect(() => {
    const has = poppedOutIdentity !== "";
    const had = hadPoppedOutRef.current;
    hadPoppedOutRef.current = has;
    // Only the had→!has transition closes the window: the !had→has direction is
    // the pop-out itself (which just opened it), and a same-to-same render must
    // not touch a window the user is using.
    if (had && !has) {
      void closePipWindow().catch((e) => log.warn(`Failed to close floating window: ${e}`));
    }
  }, [poppedOutIdentity]);

  // Publish the active TAB to panelStore so the side-menu trees know which
  // session would host a panel (and which artifact to highlight) without a
  // prop threaded through SideMenu — the same bridge ThreadsSection uses.
  // The TAB, deliberately, not the focused pane: see the per-TAB note above.
  useEffect(() => {
    publishActiveTabSession(activeSessionId);
  }, [activeSessionId]);

  // Narrow subscription (panelStore#usePanelIdentity) — App must NOT re-render
  // on every divider-drag frame; only the panel itself does. Doubles as the
  // panel boundary's reset key, so a crash card clears when the artifact
  // changes or the panel closes.
  const activePanelIdentity = usePanelIdentity(activeSessionId);
  // Chip gate: a panel is open OR this tab remembers one — i.e. the chord has
  // something to do. Boolean snapshot, so it costs one re-render per real
  // change and none per drag frame.
  const panelToggleAvailable = usePanelToggleAvailable(activeSessionId);

  useKeyboardShortcuts(
    {
      onNewTab: handleNewTab,
      onCloseTab: handleCloseTab,
      onPrevTab: () => switchRelative(-1),
      onNextTab: () => switchRelative(1),
      onSwitchToIndex: handleJumpToThread,
      onToggleSidebar: cycleSidebar,
      onSearch: toggleSearch,
      onClosePane: handleClosePane,
      onExport: handleExport,
      onTogglePip: handleTogglePip,
      onToggleSideMenu: toggleSideMenu,
      onTogglePanel: handleTogglePanel,
      onToggleComposer: handleToggleComposer,
      // Ctrl+Shift+F — panel FULL VIEW (SWIT-54). Per-TAB like the panel
      // itself; the store refuses when the tab has no open panel, so the
      // chord is never a surprise on an empty tab.
      // The closure is fresh every render (the hook reads through a ref), so
      // `activeSessionId` here is the live TAB — per-TAB like the panel itself.
      onTogglePanelMaximize: () => {
        if (activeSessionId) togglePanelMaximized(activeSessionId);
      },
    },
    effectiveActiveSessionId
  );

  // Defensive: if the app unmounts (page reload) with PiP open, close it so
  // the floating window doesn't outlive its parent and tear down the router.
  useEffect(() => {
    return () => {
      pipRouterCleanupRef.current?.();
      pipRouterCleanupRef.current = null;
      void closePipWindow().catch(() => {});
    };
  }, []);

  // PiP tab strip: listen for session switches from the floating window and
  // rewire main's router to the new session. PiP fires pip:ready right after
  // its inner terminal remounts, which feeds into setupPipRouter's listener.
  useEffect(() => {
    let cancelled = false;
    let unlisten: (() => void) | undefined;
    onPipSwitchSession((payload) => {
      log.info(`PiP requested session switch to id=${payload.sessionId}`);
      void setupPipRouter(payload.sessionId).catch((e) =>
        log.warn(`PiP router rewire failed: ${e}`)
      );
      setPipSessionId(payload.sessionId);
    }).then((fn) => {
      if (cancelled) {
        fn();
        return;
      }
      unlisten = fn;
    });
    return () => {
      cancelled = true;
      unlisten?.();
    };
  }, [setupPipRouter]);

  // Broadcast the session list to PiP whenever it changes (and PiP is open).
  // PiP's tab strip uses this to render tabs and reflect status updates.
  useEffect(() => {
    if (!pipSessionId) return;
    const minimal = sessions.map((s) => ({ id: s.id, name: s.name, status: s.status }));
    void broadcastPipSessions(minimal).catch(() => {});
  }, [pipSessionId, sessions]);

  // PiP X button → tear down router + clear state. Without this the router
  // would stay subscribed (harmlessly forwarding to a dead listener) until
  // Ctrl+Shift+O toggled and reset things.
  useEffect(() => {
    let cancelled = false;
    let unlisten: (() => void) | undefined;
    onPipClosing(() => {
      log.info(`PiP closing notification received`);
      pipRouterCleanupRef.current?.();
      pipRouterCleanupRef.current = null;
      setPipSessionId(null);
      // CLOSING RETURNS IT TO THE PANEL (increment F, acceptance 4). The
      // artifact was never moved, only hidden behind a placeholder, so this is
      // the whole of "returns": the panel renders it again on the next frame.
      clearPoppedOutArtifact();
    }).then((fn) => {
      if (cancelled) {
        fn();
        return;
      }
      unlisten = fn;
    });
    return () => {
      cancelled = true;
      unlisten?.();
    };
  }, []);

  // Listen for native clipboard-paste events (from hidden menu accelerator).
  // This handles Ctrl+V at the OS level, which catches simulated keystrokes
  // from tools like Wispr Flow that don't propagate through the webview.
  useEffect(() => {
    const unlisten = listen<string>("clipboard-paste", (event) => {
      const text = event.payload;
      if (!text) return;

      log.debug(`Clipboard paste received, length=${text.length}`);

      // If a non-terminal input is focused (e.g., dialog), paste into it
      const active = document.activeElement;
      const isTerminalTextarea = active?.classList.contains("xterm-helper-textarea");
      const isFormInput =
        active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement;

      if (isFormInput && !isTerminalTextarea) {
        document.execCommand("insertText", false, text);
        return;
      }

      // Paste into the focused terminal session (respects bracketed paste
      // mode; held while a turn-end rewrite is parsing — SWIT-103) — unless
      // the chat view covers it (SWIT-117): then the paste goes to the
      // composer, never into a terminal nobody can see.
      const sessionId = effectiveActiveIdRef.current;
      if (sessionId && isChatShownFor(sessionId) && insertIntoComposer(sessionId, text)) return;
      if (sessionId) pasteIntoTerminal(sessionId, text);
    });

    return () => {
      unlisten.then((fn) => fn());
    };
  }, []);

  // Tauri intercepts the OS close request so we can prompt for confirmation
  // before the app exits. If no session needs confirmation, exit immediately.
  useEffect(() => {
    const exitApp = async () => {
      // Close PiP first so the floating window doesn't outlive its parent
      try {
        await closePipWindow();
      } catch { /* may not be open; ignore */ }
      await confirmAppClose();
    };

    const unlisten = listen("app-close-requested", () => {
      const sessions = sessionsRef.current;
      const needsConfirm = sessions.some((s) => shouldConfirmSessionClose(s));

      // Unsaved EDIT buffers are flushed to their draft mirror before anything
      // else — a close must not race the 400ms debounce. They are preserved,
      // not lost, so they never BLOCK the close; the dialog (when one appears
      // for another reason) says so rather than staying silent about them.
      flushDrafts();
      const drafts = dirtyCount();

      if (!needsConfirm) {
        void exitApp();
        return;
      }

      const activeCount = sessions.filter(
        (s) => s.status === "running" || s.status === "waiting"
      ).length;
      const draftNote =
        drafts > 0
          ? `\n\n${drafts} unsaved document edit${drafts === 1 ? "" : "s"} will be kept as a draft and restored next time.`
          : "";
      const message =
        (activeCount > 0
          ? `${activeCount} session${activeCount === 1 ? " is" : "s are"} still active. Closing Switchboard will end ${activeCount === 1 ? "it" : "them"} and lose any in-progress work.`
          : `${sessions.length} session${sessions.length === 1 ? " has" : "s have"} unsaved output. Close anyway?`) +
        draftNote;

      setConfirmState({
        open: true,
        title: "Close Switchboard?",
        message,
        onConfirm: () => {
          closeConfirm();
          void exitApp();
        },
      });
    });

    return () => {
      unlisten.then((fn) => fn());
    };
  }, [closeConfirm]);

  // The OS-level paste route's IMAGE half (SWIT-59; routing widened for
  // 0.5.2). The global Ctrl+V hotkey consumes the keystroke before WebView2
  // sees it, so a screenshot on the clipboard never reaches the composer as a
  // paste EVENT; lib.rs reads the clipboard image instead, encodes it as PNG
  // and emits it here. ROUTING: (a) a composer textarea holding focus
  // (`data-composer-session`) takes it, as always; else (b) the FOCUSED
  // PANE's session takes it IF its composer is currently visible — Eric
  // snips with focus in the xterm, and requiring the textarea meant "I had
  // to press it a few times before the first one even went in" — and that
  // composer's textarea is FOCUSED so the staged chip and the next paste are
  // both visible in the same box. With no visible composer (plain shell,
  // composer hidden) the image is dropped as before, but the log says why.
  useEffect(() => {
    const unlisten = listen<{ dataBase64: string; byteLength: number }>(
      "clipboard-paste-image",
      (event) => {
        const active = document.activeElement;
        let sessionId =
          active instanceof HTMLTextAreaElement ? active.dataset.composerSession : undefined;
        if (!sessionId) {
          const paneId = effectiveActiveIdRef.current;
          if (!paneId || !isComposerVisible(paneId)) {
            log.warn(
              `Clipboard image paste dropped: ${paneId ? "the focused pane's composer is not visible" : "no focused pane"}`
            );
            return;
          }
          sessionId = paneId;
          document
            .querySelector<HTMLTextAreaElement>(`textarea[data-composer-session="${paneId}"]`)
            ?.focus();
        }
        const { dataBase64, byteLength } = event.payload;
        log.debug(`Clipboard image paste received, bytes=${byteLength} session=${sessionId}`);
        void stagePastedBase64(sessionId, dataBase64, "png", byteLength).then((result) => {
          if (result.error) {
            log.error(`Clipboard image paste session=${sessionId}: ${result.error}`);
            addToast(sessionId, "composer", result.error);
          }
        });
      }
    );
    return () => {
      unlisten.then((fn) => fn());
    };
  }, [addToast]);

  // Listen for file drop events — paste file paths into the active terminal.
  // A beat later, not at once: the composer's drop zone sees the SAME drop
  // through the webview's drag-drop event and CLAIMS it when the cursor was
  // over a composer (lib/attachments.consumeDropClaim); a claimed drop is a
  // chip, not a paste, and the order of the two events is not something to
  // rely on.
  useEffect(() => {
    const unlisten = listen<string[]>("file-drop", (event) => {
      const paths = event.payload;
      if (!paths || paths.length === 0) return;

      setTimeout(() => {
        if (consumeDropClaim(paths)) return;

        // Quote paths containing spaces, join with space separator
        const formatted = paths
          .map((p) => (p.includes(" ") ? `"${p}"` : p))
          .join(" ");

        const sessionId = effectiveActiveIdRef.current;
        if (sessionId) pasteIntoTerminal(sessionId, formatted);
      }, DROP_CLAIM_DEFER_MS);
    });

    return () => {
      unlisten.then((fn) => fn());
    };
  }, []);

  // Refs for periodic save to access latest state without re-creating the interval
  const sessionsRef2 = useRef(sessions);
  sessionsRef2.current = sessions;
  const activeIdRef2 = useRef(activeSessionId);
  activeIdRef2.current = activeSessionId;
  const paneLayoutRef = useRef(paneLayout);
  paneLayoutRef.current = paneLayout;

  // Restore workspace or create fresh session on mount
  const didInit = useRef(false);
  useEffect(() => {
    if (didInit.current) return;
    didInit.current = true;

    (async () => {
      // Initialize logger first so all subsequent logs are captured
      await initLogger();
      log.info("Switchboard starting");
      // Resolve home directory before creating any sessions
      try {
        homeDirRef.current = await getHomeDir();
      } catch {
        homeDirRef.current = "";
      }

      const savedWorkspace = loadWorkspaceFromStorage();

      // T5: seed the thread store. Disk mirror WINS over the localStorage
      // copy whenever it exists (disk survives webview storage clears; both
      // are written on the same cadence). Bindings are remapped through the
      // restore idMap below — and since even a restored session is a FRESH
      // shell (the claude process died with the app), the transient launched
      // set starts empty: after any app restart, every thread shows revive.
      let diskThreads: Thread[] | null = null;
      // SWIT-108: the archived-lane records ride the same file and the same
      // rule — disk wins exactly when it wins for the threads.
      let diskLanes: LaneRecord[] | null = null;
      try {
        const raw = await loadThreads();
        diskThreads = parseThreadsFromDisk(raw);
        diskLanes = diskThreads !== null ? parseLanesFromDisk(raw) : null;
      } catch (e) {
        log.warn(`Failed to load threads disk mirror: ${e}`);
      }
      initThreadStore(
        mergeThreads(diskThreads, savedWorkspace?.threads ?? []),
        diskThreads !== null ? (diskLanes ?? []) : (savedWorkspace?.lanes ?? [])
      );

      // A1: seed the panel store from the SAME blob (no disk mirror — a panel
      // binding is machine-local UI state keyed by a session id). Seeded here,
      // remapped through the restore idMap below exactly like threads; every
      // path below calls remapPanelSessions, so bindings whose tab did not
      // come back are dropped rather than left pointing at nothing.
      initPanelStore(savedWorkspace?.panels ?? {}, savedWorkspace?.panelWidth);
      initPanelSides(savedWorkspace?.panelSides);

      // Detection asks the panel store "is this already framed?" before it
      // offers. Wired AFTER initPanelStore so a restored preview counts on the
      // very first banner a restarted dev server prints.
      setPreviewOpenCheck(isLocalhostUrlOpen);

      if (savedWorkspace && savedWorkspace.sessions.length > 0) {
        log.info(`Restoring workspace with ${savedWorkspace.sessions.length} sessions`);
        const idMap = new Map<string, string>();
        const newSessions: import("./types").Session[] = [];
        const restoredCounter = savedWorkspace.sessionCounter;

        for (const saved of savedWorkspace.sessions) {
          try {
            const info = await createSession(saved.name, saved.repo, saved.working_dir);
            log.info(`Restored session "${saved.name}" old=${saved.id} -> new=${info.id}`);
            idMap.set(saved.id, info.id);
            newSessions.push({
              ...info,
              status: "idle",
              repoColor: saved.repoColor,
              group: saved.group,
              restoredFromId: saved.id,
            });
            initTaskDetector(info.id);
          } catch (err) {
            log.error(`Failed to restore session ${saved.name}: ${err}`);
          }
        }

        if (newSessions.length === 0) {
          // All restores failed — fall back to fresh session. Every thread
          // binding is severed (no session survived to point at) and every
          // panel binding is dropped for the same reason.
          remapThreadSessionsInStore(new Map());
          remapPanelSessions(new Map(), new Set(getThreads().map((t) => t.id)));
          sessionCounterRef.current++;
          const name = `Shell ${sessionCounterRef.current}`;
          try {
            const info = await createSession(name, "", homeDirRef.current);
            addSession({ ...info, status: "idle" });
            initTaskDetector(info.id);
            paneLayout.initLayout(info.id);
          } catch (e) {
            log.error(`Failed to create session: ${e}`);
          }
          return;
        }

        // Panels follow the same idMap, but an unmapped panel is DROPPED, not
        // severed — a panel binding without its tab is meaningless. Done HERE,
        // before the layout and active-tab decisions below, because increment H
        // made those decisions depend on it: a restored PANEL TERMINAL must not
        // be handed to the pane tree or made the active tab, and
        // `isPanelOwnedSession` can only answer that once the remap has landed.
        remapPanelSessions(idMap, new Set(getThreads().map((t) => t.id)));
        /** Restored sessions the TAB BAR can hold (i.e. not panel terminals). */
        const restoredTabSessions = newSessions.filter((s) => !isPanelOwnedSession(s.id));

        // Remap pane layout IDs
        sessionCounterRef.current = restoredCounter;
        const savedPaneLayout = savedWorkspace.paneLayout as PaneNode | null;
        let restoredRoot: PaneNode | null = null;
        let restoredFocusedPaneId: string | null = null;

        if (savedPaneLayout) {
          restoredRoot = remapSessionIds(savedPaneLayout, idMap);
          setPaneIdCounter(getMaxPaneIdNumber(restoredRoot));
          restoredFocusedPaneId = savedWorkspace.focusedPaneId;
        }

        // Determine active session. A panel terminal is never it: the tab bar
        // does not hold one, so making it active would show an empty workspace.
        const fallbackActive = restoredTabSessions[0]?.id ?? null;
        const savedActive = savedWorkspace.activeSessionId
          ? idMap.get(savedWorkspace.activeSessionId) ?? null
          : null;
        const remappedActiveId =
          savedActive && !isPanelOwnedSession(savedActive) ? savedActive : fallbackActive;

        // Bulk-set sessions and pane layout
        bulkSetSessions(newSessions, remappedActiveId);

        if (restoredRoot) {
          paneLayout.setRoot(restoredRoot);
          if (restoredFocusedPaneId) {
            paneLayout.focusPane(restoredFocusedPaneId);
          }
        } else if (fallbackActive) {
          paneLayout.initLayout(fallbackActive);
        }

        // Threads whose sessions restored keep their tab binding (remapped to
        // the new session ids); the rest are severed → dead → revivable.
        remapThreadSessionsInStore(idMap);
      } else {
        // Fresh start — no sessions restored, so no thread or panel binding
        // can hold.
        remapThreadSessionsInStore(new Map());
        remapPanelSessions(new Map(), new Set(getThreads().map((t) => t.id)));
        // A threads-only workspace (sessions expired by staleness, threads
        // durable) still lands here: keep its session counter so fresh
        // "Shell N" names don't restart from 1.
        if (savedWorkspace) sessionCounterRef.current = savedWorkspace.sessionCounter;
        log.info("No saved workspace sessions, creating fresh session");
        sessionCounterRef.current++;
        const name = `Shell ${sessionCounterRef.current}`;
        try {
          const info = await createSession(name, "", homeDirRef.current);
          addSession({ ...info, status: "idle" });
          initTaskDetector(info.id);
          paneLayout.initLayout(info.id);
        } catch (err) {
          log.error(`Failed to create session: ${err}`);
        }
      }

      // Start the self-update loop after workspace init (non-blocking):
      // checks now + every 6h; an available update surfaces as a status-bar
      // chip and installs only on click (see lib/updater.ts).
      startUpdater();
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Periodic save (every 30s) + beforeunload
  useEffect(() => {
    startPeriodicSave(() => ({
      sessions: sessionsRef2.current,
      activeSessionId: activeIdRef2.current,
      paneLayout: paneLayoutRef.current.root,
      focusedPaneId: paneLayoutRef.current.focusedPaneId,
      sessionCounter: sessionCounterRef.current,
    }));

    const handleBeforeUnload = () => {
      log.info(`beforeunload: saving workspace with ${sessionsRef2.current.length} sessions`);
      const state = {
        sessions: sessionsRef2.current,
        activeSessionId: activeIdRef2.current,
        paneLayout: paneLayoutRef.current.root,
        focusedPaneId: paneLayoutRef.current.focusedPaneId,
        sessionCounter: sessionCounterRef.current,
      };
      if (state.sessions.length > 0) {
        const workspace = buildSavedWorkspace(
          state.sessions,
          state.activeSessionId,
          state.paneLayout,
          state.focusedPaneId,
          state.sessionCounter
        );
        saveWorkspaceToStorage(workspace);
        // Fire-and-forget scrollback saves (can't await in beforeunload)
        saveAllScrollbacks(state.sessions).catch(() => {});
      }
      // Threads mirror regardless of open sessions — a thread with no open
      // tab is exactly the durable state that must survive.
      saveThreadsToDisk().catch(() => {});
      // Same reasoning for unsaved DOCUMENT edits: synchronous localStorage,
      // so the 400ms debounce can never swallow the last few keystrokes on the
      // way out (increment G, acceptance 6). An F5 reload lands here too.
      flushDrafts();
      // SWIT-64: an owed backlog write goes out now (IPC, fire-and-forget —
      // the 400ms debounce must not swallow the last edit on the way out).
      void flushBacklogWrites();
      // SWIT-75: the deck notes' own 400ms debounce, same reasoning.
      flushAllViewNotes();
    };

    window.addEventListener("beforeunload", handleBeforeUnload);

    const GPU_SETTLE_MS = 2_000; // wait for GPU after wake

    // Shared helpers for sleep/wake (used by both native events and heartbeat fallback)
    const saveWorkspaceNow = () => {
      const state = {
        sessions: sessionsRef2.current,
        activeSessionId: activeIdRef2.current,
        paneLayout: paneLayoutRef.current.root,
        focusedPaneId: paneLayoutRef.current.focusedPaneId,
        sessionCounter: sessionCounterRef.current,
      };
      if (state.sessions.length > 0) {
        const workspace = buildSavedWorkspace(
          state.sessions,
          state.activeSessionId,
          state.paneLayout,
          state.focusedPaneId,
          state.sessionCounter
        );
        saveWorkspaceToStorage(workspace);
        saveAllScrollbacks(state.sessions).catch(() => {});
      }
      saveThreadsToDisk().catch(() => {});
    };

    // Updater pre-relaunch flush (review gate): relaunch() restarts the
    // process without reliable beforeunload delivery, so the installer
    // AWAITS this — the same saves as handleBeforeUnload, but with the disk
    // writes (scrollbacks, threads) awaited instead of fire-and-forget.
    registerPreRelaunchFlush(async () => {
      const state = {
        sessions: sessionsRef2.current,
        activeSessionId: activeIdRef2.current,
        paneLayout: paneLayoutRef.current.root,
        focusedPaneId: paneLayoutRef.current.focusedPaneId,
        sessionCounter: sessionCounterRef.current,
      };
      if (state.sessions.length > 0) {
        const workspace = buildSavedWorkspace(
          state.sessions,
          state.activeSessionId,
          state.paneLayout,
          state.focusedPaneId,
          state.sessionCounter
        );
        saveWorkspaceToStorage(workspace);
        await saveAllScrollbacks(state.sessions);
      }
      await saveThreadsToDisk();
    });

    const recoverFromWake = () => {
      // Clear corrupt texture atlases (cheap, safe)
      clearAllTextureAtlases();

      // Re-enable lost WebGL contexts after GPU settles, then repaint every
      // showing terminal and re-measure its scroll range. No fit: the grid is
      // pinned (SWIT-103), so a wake resizes nothing — but the display scaling
      // can have changed while asleep (dock → undock), and the re-sync is what
      // re-points xterm's scroller at the fresh renderer's row height.
      setTimeout(() => {
        recoverAllWebGL();
        refreshAllTerminalViews("wake");
      }, GPU_SETTLE_MS);
    };

    // --- Visibility change (alt-tab back) ---
    // WebView2 may discard GPU-rendered content when backgrounded.
    // Unlike sleep/wake, the WebGL context isn't lost — just the render surface is stale.
    // Nothing is saved on the way out any more: the reader's place is buffer
    // state (viewportY), nothing resizes or reflows while the window is away,
    // and the re-sync on the way back writes the DOM scroller FROM the buffer.
    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") return;
      log.info(`Window became visible, refreshing ${getAllTerminalIds().length} terminals`);
      clearAllTextureAtlases();
      refreshAllTerminalViews("visibility");
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);

    // --- Native power events (Win32 WM_POWERBROADCAST) ---
    // These fire reliably even when the JS event loop was frozen during sleep.
    const unlistenSuspend = listen("power:suspend", () => {
      log.info("Power suspend detected (native)");
      saveWorkspaceNow();
    });

    const unlistenResume = listen("power:resume", () => {
      log.info("Power resume detected (native)");
      recoverFromWake();
    });

    // --- Heartbeat fallback for non-native wake detection ---
    //
    // Neither visibilitychange nor window.blur fire reliably in
    // Tauri/WebView2 on Windows (see tauri#10592, WebView2Feedback#4626).
    // The heartbeat catches wake events the native path might miss
    // (e.g., VM pause, platforms without WM_POWERBROADCAST).
    const HEARTBEAT_MS = 10_000;       // 10s heartbeat
    const SLEEP_THRESHOLD_MS = 15_000; // 15s gap = definitely slept
    let lastHeartbeat = Date.now();

    const heartbeatTimer = setInterval(() => {
      const now = Date.now();
      if (now - lastHeartbeat > SLEEP_THRESHOLD_MS) {
        log.info(`System wake detected via heartbeat fallback (gap=${Math.round((now - lastHeartbeat) / 1000)}s)`);
        saveWorkspaceNow();
        recoverFromWake();
      }
      lastHeartbeat = now;
    }, HEARTBEAT_MS);

    return () => {
      stopPeriodicSave();
      clearInterval(heartbeatTimer);
      registerPreRelaunchFlush(null);
      window.removeEventListener("beforeunload", handleBeforeUnload);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      unlistenSuspend.then((fn) => fn());
      unlistenResume.then((fn) => fn());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // THE THREAD HEADER's panel chevron. Per-TAB, like everything else about
  // the panel: activeSessionId, not the focused pane. `""` from
  // panelIdentityFor means "no panel open".
  const threadHeaderPanel: ThreadHeaderPanel | undefined = activeSessionId
    ? {
        open: activePanelIdentity !== "",
        side: panelSide,
        toggles: panelToggleAvailable,
        onToggle: handlePanelButton,
      }
    : undefined;
  const threadHeaderLane = (sessionId: string): LaneRef | null => {
    const t = findThreadBySessionId(sessionId);
    return t ? threadLane(t) : null;
  };

  return (
    <div
      style={{
        width: "100%",
        height: "100vh",
        display: "flex",
        flexDirection: "column",
        // The window is the wash; the side menu, the thread and the panel are
        // sheets laid on it, 8px in from its edge and 8px apart.
        background: "var(--wash)",
        color: "var(--text-primary)",
        overflow: "hidden",
      }}
    >
      {newSessionDialogOpen && repoPickerAvailable && (
        <NewSessionDialogLazy
          repos={config.repos}
          onCreateSession={handleCreateSession}
          onClose={() => setNewSessionDialogOpen(false)}
        />
      )}

      {newThreadDialogOpen && (
        <NewThreadDialog
          repos={config.repos}
          onCreate={handleCreateThread}
          onClose={() => setNewThreadDialogOpen(false)}
        />
      )}

      <div style={{ display: "flex", flex: 1, minHeight: 0, padding: 8, gap: 8, overflow: "hidden" }}>
        {sideMenuVisible && (
          <SideMenu
            route={route}
            repos={config.repos}
            waitingCount={waitingCount}
            onToggleSideMenu={toggleSideMenu}
          />
        )}

        {/* The CONTENT column: the top bar over it, the screens under it. */}
        <div style={{ display: "flex", flexDirection: "column", flex: 1, minWidth: 0, minHeight: 0 }}>
      <TopBar
        route={route}
        // The FOCUSED pane's session — the breadcrumb names what you are
        // typing in, exactly as the tab highlight used to.
        activeSession={sessions.find((s) => s.id === effectiveActiveSessionId) ?? null}
        isThread={
          effectiveActiveSessionId ? findThreadBySessionId(effectiveActiveSessionId) !== undefined : false
        }
        // SWIT-108: the focused thread's lane — `<lane> /` links to its page.
        lane={(() => {
          const t = effectiveActiveSessionId ? findThreadBySessionId(effectiveActiveSessionId) : undefined;
          return t ? threadLane(t) : null;
        })()}
        waitingCount={waitingCount}
        sideMenuVisible={sideMenuVisible}
        onToggleSideMenu={toggleSideMenu}
        onRename={handleRenameTab}
        // SWIT-64: quick-add defaults to the ACTIVE thread's project (its
        // working dir matched against the registry); the tag cycles the
        // registry's live project keys.
        backlogDefaultProject={backlogDefaultProject}
        backlogProjects={backlogProjects}
      />

      <div style={{ display: "flex", flex: 1, minHeight: 0, gap: 8, overflow: "hidden" }}>
        {/* ── Screen switching (T4) ──
            Every screen is keep-alive: KEEP_ALIVE_SCREENS mount on their
            first visit and never unmount — inactive ones sit at display:none
            so their React state (and for the terminal screen, the live
            xterm/pane tree) survives. A future screen whose params are
            per-navigation identity would instead render fresh outside this
            cache (threads ended up as tab bindings, not a screen, so none
            exist today). Every screen gets its own ErrorBoundary so a crash
            in one — even a hidden one — can't take down the shell or the
            terminals. */}

        {/* Terminal — the default screen. Always mounted (pre-seeded in the
            activation cache), so screen switches never unmount panes: the T2
            registry's adopt path doesn't even fire on a switch back. */}
        <div
          style={{
            display: route.screen === "terminal" ? "flex" : "none",
            flex: 1,
            minWidth: 0,
            gap: 8,
            overflow: "hidden",
          }}
        >
          <ScreenErrorBoundary resetKey="terminal">
        {/* WORKSPACE (A2) — `[pane tree | divider | artifact panel]`.
            The TaskSidebar is deliberately OUTSIDE this container: it is a
            sibling utility rail, not part of the pane/panel geometry. The
            panel measures THIS element, so (a) the divider tracks the cursor
            regardless of sidebar state, (b) the MIN_TERMINAL_WIDTH floor is
            computed against space the pane tree can actually occupy, and (c)
            overlay mode's `right: 0` lands on the pane tree's right edge
            instead of covering the sidebar. `position: relative` is the
            containing block that makes (c) true by construction.

            FULL VIEW (SWIT-54) rides the same containing block: a maximized
            panel pins to BOTH edges of THIS container (the TaskSidebar stays
            uncovered, by the same nesting), and the panel's phantom spacer
            keeps the pane tree's flex width byte-identical while the overlay
            floats above it — THE TERMINAL NEVER REFITS, which is the point of
            the feature. */}
        <div
          className="shell-ws"
          style={{
            flex: 1,
            minWidth: 0,
            display: "flex",
            // The thread sheet and the panel sheet are SHELL_GAP apart (the
            // panel's divider sits in that gap); panelStore counts the pane
            // tree's width from the same constants.
            gap: SHELL_GAP,
            // PANEL SIDE (SWIT-33): the panel renders AFTER the pane tree in
            // this row; a left-side tab reverses the row, so `[divider][aside]`
            // lands as aside | divider | panes with no re-ordering of children.
            flexDirection: panelSide === "left" ? "row-reverse" : "row",
            overflow: "hidden",
            position: "relative",
          }}
        >
        {/* THE THREAD SHEET: the pane tree (or the unsplit terminal stack),
            laid on the wash as one rounded sheet. A plain wrapper — the
            terminals inside are mounted exactly as before. */}
        <div className="ksheet" style={{ flex: 1, minWidth: 0, display: "flex" }}>
        {paneLayout.root ? (
          paneLayout.isSplit ? (
            // A split keeps each pane's compact header and puts the thread
            // header (the focused pane's session) above the panes, so the
            // panel chevron and the `…` menu are still one click away.
            <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column" }}>
              {(() => {
                const focused = sessions.find((s) => s.id === effectiveActiveSessionId);
                return focused ? (
                  <SessionHeader
                    session={focused}
                    lane={threadHeaderLane(focused.id)}
                    onRename={handleRenameTab}
                    onFloat={handleTogglePip}
                    panel={threadHeaderPanel}
                  />
                ) : null;
              })()}
              <PaneContainer
                root={paneLayout.root}
                sessions={sessions}
                focusedPaneId={paneLayout.focusedPaneId}
                searchOpen={searchOpen}
                onCloseSearch={() => setSearchOpen(false)}
                onFocusPane={paneLayout.focusPane}
                onResize={paneLayout.resize}
                onExited={handleSessionExited}
                onStatusChange={handleStatusChange}
                onAutoTask={handleAutoTask}
                onResolveTask={resolveByFingerprint}
                onRestart={handleRestartSession}
                isSplit
              />
            </div>
          ) : (
            // Single pane — render ALL TAB sessions, toggle visibility via CSS.
            // Keeps xterm instances mounted in the DOM so tab switches don't
            // trigger detach/reattach (which resets scroll position).
            //
            // `tabSessions`, NOT `sessions` (increment H): this branch mounts
            // every session it is handed, so a panel-owned one here would be a
            // SECOND mount of a terminal the panel is already showing — the
            // steal case. The filter is the enforcement.
            tabSessions.length > 0 ? (
              tabSessions.map((s) => {
                const isActive = s.id === effectiveActiveSessionId;
                return (
                  <div
                    key={s.id}
                    style={{
                      display: isActive ? "flex" : "none",
                      flexDirection: "column",
                      flex: 1,
                      minWidth: 0,
                    }}
                  >
                    <SessionHeader
                      session={s}
                      lane={threadHeaderLane(s.id)}
                      onRename={handleRenameTab}
                      onFloat={handleTogglePip}
                      panel={threadHeaderPanel}
                    />
                    <TerminalPane
                      session={s}
                      visible={isActive}
                      searchOpen={isActive ? searchOpen : false}
                      onCloseSearch={() => setSearchOpen(false)}
                      onExited={handleSessionExited}
                      onStatusChange={handleStatusChange}
                      onAutoTask={handleAutoTask}
                      onResolveTask={resolveByFingerprint}
                      onRestart={handleRestartSession}
                    />
                  </div>
                );
              })
            ) : (
              // Every session the workspace has is a PANEL terminal — the pane
              // tree really is empty, and saying so beats a black rectangle.
              <EmptyWorkspaceNote />
            )
          )
        ) : (
          <EmptyWorkspaceNote />
        )}
        </div>

        {/* Artifact panel (workstation v2) — a SIBLING of the pane tree inside
            the workspace, never a wrapper: it renders a divider + a
            fixed-width column (or an absolute overlay on narrow workspaces)
            and leaves every pane node untouched. Terminal-screen-only,
            per-TAB content (keyed on activeSessionId, NOT the focused pane —
            a split "just shares the width", Decision 1).

            Its own error boundary, because untrusted doc content must never
            take the live shell down. The fallback is width-boxed (it stands in
            for the panel, so it must not claim flex:1 and crush the terminal),
            and the resetKey carries the ARTIFACT identity so opening a
            different doc — or closing the panel — clears a stale crash card
            instead of stranding it until the next tab switch.

            `active` mirrors how the KB screen computes its own: the panel only
            ever shows the ACTIVE tab's artifact, so "tab active" is structural
            and the remaining condition is "terminal screen visible" — which
            pauses DocView's poll exactly like the keep-alive screens pause
            theirs.

            SPLIT-MODE CONTRACT — three surfaces key off three DIFFERENT ids on
            purpose, and each one is correct for what it means:
              · TabBar highlight  → effectiveActiveSessionId (the FOCUSED PANE)
                — the tab strip names the session you are typing in.
              · this panel        → activeSessionId (the TAB) — Decision 1:
                a split "just shares the width", so moving pane focus must not
                swap or blank the panel, and persistence must not fork one
                binding per pane.
              · `→ thread` send   → effectiveActiveIdRef (the FOCUSED PANE) —
                text has to land in the terminal his keystrokes reach.
            In the unsplit case (almost always) all three are the same id. Do
            NOT unify them for consistency: each divergence is load-bearing,
            and aligning any one of them breaks the rule above it. */}
        <ScreenErrorBoundary
          resetKey={`panel:${activeSessionId ?? "none"}:${activePanelIdentity}`}
          fallbackStyle={{
            flex: "none",
            width: getPanelWidth(),
            // The hairline sits on the edge that meets the pane tree — which
            // side that is follows the tab's panel side (SWIT-33).
            ...(panelSide === "left"
              ? { borderRight: "1px solid var(--border-subtle)" }
              : { borderLeft: "1px solid var(--border-subtle)" }),
            // Same surface as the live panel (increment B) — a crash card must
            // not read as a hole in the terminal side.
            background: "var(--bg-elevated)",
          }}
        >
          <ArtifactPanel
            sessionId={activeSessionId}
            active={route.screen === "terminal"}
            repos={config.repos}
            renderSession={renderPanelSession}
          />
        </ScreenErrorBoundary>
        </div>

        {/* Terminal-screen-only BY DESIGN — the approved workstation
            wireframe shows no right task sidebar on the KB/Explorer screens.
            Sits OUTSIDE the workspace container above, so its width is never
            part of the panel's geometry. */}
        <TaskSidebar
          state={sidebarState}
          activeTasks={activeTasks}
          completedTasks={completedTasks}
          onToggle={toggleTask}
          onRemove={removeTask}
          onAdd={addTask}
          onClearCompleted={clearCompleted}
          onClearAll={clearAll}
          onClearAutoTasks={clearAutoTasks}
          onExpand={cycleSidebar}
          onSwitchToSession={switchToSession}
        />
          </ScreenErrorBoundary>
        </div>

        {/* Keep-alive screens — mounted on first visit only. */}
        {activatedScreens.has("home") && (
          <div
            className="ksheet"
            style={{
              display: route.screen === "home" ? "flex" : "none",
              flex: 1,
              minWidth: 0,
            }}
          >
            <ScreenErrorBoundary resetKey="home">
              <Home active={route.screen === "home"} backlogProjects={backlogProjects} />
            </ScreenErrorBoundary>
          </div>
        )}
        {activatedScreens.has("kb") && (
          <div
            className="ksheet"
            style={{
              display: route.screen === "kb" ? "flex" : "none",
              flex: 1,
              minWidth: 0,
            }}
          >
            <ScreenErrorBoundary resetKey="kb">
              <KnowledgeBaseScreen active={route.screen === "kb"} doc={kbDoc} menuHidden={!sideMenuVisible} />
            </ScreenErrorBoundary>
          </div>
        )}
        {activatedScreens.has("explorer") && (
          <div
            className="ksheet"
            style={{
              display: route.screen === "explorer" ? "flex" : "none",
              flex: 1,
              minWidth: 0,
            }}
          >
            <ScreenErrorBoundary resetKey="explorer">
              <ExplorerScreen menuHidden={!sideMenuVisible} />
            </ScreenErrorBoundary>
          </div>
        )}
        {/* Thread history (increment C) — the side menu's `See all (N)`
            destination, and a deep-linkable route in its own right
            (?screen=threads), so it is reachable with the menu hidden. */}
        {activatedScreens.has("threads") && (
          <div
            className="ksheet"
            style={{
              display: route.screen === "threads" ? "flex" : "none",
              flex: 1,
              minWidth: 0,
            }}
          >
            <ScreenErrorBoundary resetKey="threads">
              <ThreadsScreen
                active={route.screen === "threads"}
                menuHidden={!sideMenuVisible}
              />
            </ScreenErrorBoundary>
          </div>
        )}
        {/* A project PAGE full width (SWIT-30) — the "open full" of a surface
            artifact. Keep-alive like the others; the surface inside is keyed
            on (project, page) so switching pages remounts only the page. */}
        {/* A LANE's page (SWIT-108) — keep-alive like the project screen:
            route-driven while active, the last lane route while hidden. */}
        {activatedScreens.has("lane") && (
          <div
            className="ksheet"
            style={{
              display: route.screen === "lane" ? "flex" : "none",
              flex: 1,
              minWidth: 0,
            }}
          >
            <ScreenErrorBoundary resetKey="lane">
              <LaneScreen />
            </ScreenErrorBoundary>
          </div>
        )}
        {activatedScreens.has("project") && (
          <div
            className="ksheet"
            style={{
              display: route.screen === "project" ? "flex" : "none",
              flex: 1,
              minWidth: 0,
            }}
          >
            <ScreenErrorBoundary resetKey="project">
              <ProjectScreen menuHidden={!sideMenuVisible} />
            </ScreenErrorBoundary>
          </div>
        )}

      </div>
        </div>
      </div>

      <ToastStack
        toasts={toasts}
        onDismiss={dismissToast}
        // Guarded: a toast can outlive its session (it closed while the toast
        // was up) and a spawn-failure toast never had one (NO_SESSION).
        // switchToSession would navigate AND swap the focused pane to a dead
        // id, blanking it — so only switch to a session that still exists.
        onClickToast={(sessionId) => {
          if (sessions.some((s) => s.id === sessionId)) switchToSession(sessionId);
        }}
      />

      <StatusBar
        sessions={sessions}
        taskCount={activeTasks.length}
        onToggleSidebar={cycleSidebar}
        onToggleSideMenu={toggleSideMenu}
        onTogglePanel={panelToggleAvailable ? handleTogglePanel : undefined}
        onToggleComposer={effectiveActiveSessionId ? handleToggleComposer : undefined}
        onTogglePip={effectiveActiveSessionId ? handleTogglePip : undefined}
      />

      <ConfirmDialog
        open={confirmState.open}
        title={confirmState.title}
        message={confirmState.message}
        confirmLabel={confirmState.confirmLabel}
        enterConfirms={confirmState.enterConfirms}
        extraActions={confirmState.extraActions}
        onConfirm={confirmState.onConfirm}
        onCancel={closeConfirm}
      />
    </div>
  );
}

/** The pane tree with nothing in it. Two states reach it: no sessions at all,
 *  and (increment H) a workspace whose only shells are panel terminals. */
function EmptyWorkspaceNote() {
  return (
    <div
      style={{
        flex: 1,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        flexDirection: "column",
        gap: 16,
      }}
    >
      <span style={{ fontSize: 14, color: "var(--text-dim)" }}>
        No sessions open
      </span>
      <span style={{ fontSize: 12, color: "var(--text-faint)" }}>
        Press Ctrl+T to open a new terminal
      </span>
    </div>
  );
}

// Lazy wrapper for NewSessionDialog
const NewSessionDialogComponent = lazy(() =>
  import("./components/NewSessionDialog").then((m) => ({ default: m.NewSessionDialog }))
);

function NewSessionDialogLazy({
  repos,
  onCreateSession,
  onClose,
}: {
  repos: RepoConfig[];
  onCreateSession: (name: string, repo: string, workingDir: string, repoColor?: string, group?: string) => void;
  onClose: () => void;
}) {
  return (
    <Suspense fallback={null}>
      <NewSessionDialogComponent
        repos={repos}
        onCreateSession={onCreateSession}
        onClose={onClose}
      />
    </Suspense>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Workstation screen switching (T4)
// ─────────────────────────────────────────────────────────────────────────────

/** Param-less nav destinations kept mounted after first visit (inactive =
 *  display:none). New param-less screens APPEND here; a screen whose params
 *  are per-navigation identity would instead render fresh (re-mount per
 *  navigation) outside the activation cache — none exist today. ("threads"
 *  joined in increment C: the thread HISTORY is a param-less screen, while a
 *  thread itself is still a tab binding on the terminal screen.) */
// "project" (SWIT-30) joins as a keep-alive screen even though its params ARE
// identity: ProjectScreen keys the host on (project, page), so a different
// page remounts the SURFACE while the screen shell stays put — the same
// prop-stability trick ExplorerScreen plays with lastByScreen.
// "lane" (SWIT-108) joins the same way: its params are identity, LaneScreen
// holds the last lane route while hidden.
const KEEP_ALIVE_SCREENS = ["home", "terminal", "kb", "explorer", "threads", "project", "lane"] as const satisfies readonly ScreenId[];
const KEEP_ALIVE_SET: ReadonlySet<ScreenId> = new Set(KEEP_ALIVE_SCREENS);

function isKeepAliveScreen(screen: ScreenId): boolean {
  return KEEP_ALIVE_SET.has(screen);
}

type BoundaryProps = {
  resetKey: string;
  /** Overrides the fallback card's box. Screens want the default `flex: 1`
   *  (they OWN the row); a boundary standing in for a fixed-width surface —
   *  the artifact panel — must pass `flex: "none"` + a width, or the crash
   *  card grows into the space the live terminal was using. */
  fallbackStyle?: CSSProperties;
  children: ReactNode;
};
type BoundaryState = { error: Error | null };

/** Per-screen crash isolation (T4): a throwing screen — even a hidden one —
 *  renders a local fallback instead of unmounting the shell, so the terminal
 *  screen and its live PTYs survive. A resetKey change clears the error. */
class ScreenErrorBoundary extends Component<BoundaryProps, BoundaryState> {
  state: BoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): BoundaryState {
    return { error };
  }

  componentDidCatch(error: Error) {
    log.error(`Screen crashed (resetKey=${this.props.resetKey}): ${error}`);
  }

  componentDidUpdate(prev: BoundaryProps) {
    if (prev.resetKey !== this.props.resetKey && this.state.error) {
      // Part of the panel-removal audit (panelStore): a boundary NEVER removes
      // an artifact — it swaps the surface for a crash card and swaps back —
      // but from the screen a crash card can read as "the doc went away", so
      // both edges of that state are on the record.
      log.info(
        `Screen boundary reset ${prev.resetKey} -> ${this.props.resetKey} (crash card cleared)`
      );
      this.setState({ error: null });
    }
  }

  render() {
    if (this.state.error) {
      return (
        <div
          style={{
            flex: 1,
            minWidth: 0,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: 10,
            padding: 12,
            ...this.props.fallbackStyle,
          }}
        >
          <span style={{ fontSize: 13, color: "var(--text-secondary)" }}>
            This screen crashed.
          </span>
          {/* mono: the error text is a literal message */}
          <span style={{ fontFamily: "var(--font-mono)", fontSize: 11, color: "var(--text-dim)", maxWidth: 480, textAlign: "center" }}>
            {String(this.state.error)}
          </span>
          <Button kind="standard" onClick={() => this.setState({ error: null })}>
            Retry
          </Button>
        </div>
      );
    }
    return this.props.children;
  }
}

// (The shared PlaceholderScreen stub chrome was removed with T9 — both
// pre-T6/T9 stubs are now real screens.)

/** The Knowledge Base screen (T6, slimmed 2026-08-01) — breadcrumb header +
 *  full-width reading view over the personal-kb checkout. The doc TREE moved
 *  into the side menu's KNOWLEDGE BASE section (KbTreeSection.tsx — the menu
 *  is the navigator now); this screen renders content only. `active` comes
 *  from the route (App owns it) so DocView pauses its 2.5s doc poll while
 *  this keep-alive screen is hidden. The `doc` route param keeps deep links
 *  and lastByScreen restoration working. */
function KnowledgeBaseScreen({ active, doc, menuHidden }: { active: boolean; doc: string | undefined; menuHidden: boolean }) {
  // ONE breadcrumb rule for the doc, shared with the panel header
  // (panelStore.describeArtifact + ArtifactPanel.CRUMB_TONE): `kb` dim, the kb
  // project emphasized, intermediate ancestors dim, the file bright. The panel
  // used to promise "mirrors the KB screen exactly" in a comment — now the two
  // read the same function and cannot drift.
  const crumbs = doc ? describeArtifact({ kind: "kb-doc", path: doc }).crumbs : [];
  return (
    <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", overflow: "hidden" }}>
      {/* Breadcrumb header per wireframe row 2: 36px, `kb / <project> / … / file.md`. */}
      <div
        style={{
          height: 36,
          flex: "none",
          display: "flex",
          alignItems: "center",
          gap: 6,
          padding: "0 14px",
          borderBottom: "1px solid var(--border)",
          // mono: the breadcrumb is a file path
          fontFamily: "var(--font-mono)",
          fontSize: 11.5,
          color: "var(--text-dim)",
          whiteSpace: "nowrap",
          overflow: "hidden",
        }}
      >
        {/* Back to wherever you came from — including the terminal screen with
            its panel intact (increment G, Decision 5). */}
        <BackButton />
        {crumbs.map((crumb, i) => (
          <Fragment key={`${i}-${crumb.text}`}>
            {i > 0 && <span>/</span>}
            <span style={{ ...CRUMB_TONE[crumb.tone], overflow: "hidden", textOverflow: "ellipsis" }}>
              {crumb.text}
            </span>
          </Fragment>
        ))}
        {crumbs.length === 0 && (
          <>
            <span style={CRUMB_TONE.dim}>kb</span>
            <span>/</span>
          </>
        )}
      </div>
      <div style={{ flex: 1, minHeight: 0, display: "flex" }}>
        {doc ? (
          <DocView path={doc} active={active} />
        ) : (
          <div
            style={{
              flex: 1,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
              fontSize: 11,
              color: "var(--text-dim)",
            }}
          >
            <span>select a doc from the tree</span>
            {menuHidden && (
              <span style={{ color: "var(--text-faint)" }}>
                Ctrl+Shift+B (or click SWITCHBOARD) opens the navigator
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/** The Explorer screen (T9, slimmed 2026-08-01) — file VIEWER only. The
 *  project rail + directory listing moved into the side menu's EXPLORER
 *  section (ExplorerTreeSection.tsx); this screen shows the routed file
 *  ({screen:"explorer", project, path}) under a breadcrumb. Route handling
 *  mirrors the kb screen's kbDoc rule: while this keep-alive screen is
 *  hidden, the last explorer route keeps the props STABLE so the mounted
 *  viewer doesn't reset mid-hide. Reading useRoute()/getNavState() here
 *  (instead of plumbing through App) keeps the wiring confined to this
 *  block; both are safe during render (useRoute subscribes; lastByScreen
 *  only changes on navigation). */
function ExplorerScreen({ menuHidden }: { menuHidden: boolean }) {
  const route = useRoute();
  const active = route.screen === "explorer";
  const lastExplorerRoute = getNavState().lastByScreen.explorer;
  const effective = active
    ? route
    : lastExplorerRoute?.screen === "explorer"
      ? lastExplorerRoute
      : undefined;
  return (
    <ExplorerView
      project={effective?.project}
      path={effective?.path}
      menuHidden={menuHidden}
    />
  );
}

/** The project screen (SWIT-30): route-driven while active, and while hidden
 *  the last project route keeps the props STABLE so the mounted surface (its
 *  filters, open drill-in, backend probe state) survives a trip to another
 *  screen and back. Renders nothing until a project route has ever been
 *  visited — the screen only mounts on its first visit, so that is the
 *  common case. */
function ProjectScreen({ menuHidden }: { menuHidden: boolean }) {
  const route = useRoute();
  const active = route.screen === "project";
  const last = getNavState().lastByScreen.project;
  const effective = active ? route : last?.screen === "project" ? last : undefined;
  if (!effective) return null;
  return (
    <ProjectView
      project={effective.project}
      page={effective.page}
      view={effective.view}
      params={effective.params}
      active={active}
      menuHidden={menuHidden}
    />
  );
}

/** The lane screen (SWIT-108): route-driven while active; while hidden the
 *  last lane route keeps the props stable (ProjectScreen's rule), so the page
 *  stops polling but keeps what it last read. */
function LaneScreen() {
  const route = useRoute();
  const active = route.screen === "lane";
  const last = getNavState().lastByScreen.lane;
  const effective = active ? route : last?.screen === "lane" ? last : undefined;
  if (!effective) return null;
  return <LaneView project={effective.project} lane={effective.lane} active={active} />;
}
