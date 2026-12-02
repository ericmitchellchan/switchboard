// Thread store (T5) — durable agent threads that survive app/machine restarts.
//
// A thread binds a Switchboard session (a tab) to a Claude Code conversation
// through two critical persisted fields: `chatSessionId` (the claude UUID we
// mint) and `chatStarted` (gates `--resume` vs `--session-id`). Everything
// else here is bookkeeping around those two fields.
//
// Layout:
//   1. Pure helpers — unit-tested under Node: record construction/sanitizing,
//      launch-command choice, the bracketed-paste-aware chatStarted detector,
//      restore reconciliation, disk (de)serialization + disk-wins merge, and
//      the SavedWorkspace v1/v2→v3 migration + staleness rules (they live here,
//      not in workspace.ts, so tests can import them without dragging in the
//      xterm-backed terminal facade that workspace.ts depends on).
//   2. Module-level store — same shape as route.ts / terminalRegistry.ts
//      (module singletons + useSyncExternalStore), deliberately not zustand.
//
// Persistence is DOUBLE-WRITTEN: threads ride inside the SavedWorkspace v2
// localStorage blob AND mirror to disk (save_threads/load_threads IPC, wired
// in workspace.ts). On boot, DISK WINS over localStorage when both exist —
// disk survives webview storage clears. Records must stay LEAN (localStorage
// is one shared key; quota overflow silently halts persistence): sanitizeThread
// is the single gate every loaded/merged record passes through.
//
// Ky bug, recorded per the architecture doc: a cloud sync once wiped
// chatSessionId by wholesale record replacement. No sync exists here, but all
// store mutators below update field-by-field on the existing record — never
// bulk-replace a thread with an externally-sourced object.

import { useSyncExternalStore } from "react";
import type { AgentStatus, LaneRecord, SavedSession, SavedWorkspace, Thread } from "../types";
import { parsePanels, parsePanelsV3, parsePanelWidth, parsePanelSides } from "./panelStore";
import { sanitizeForTypedLine, SPAWN_CONTEXT_MAX } from "./agentContext";
import {
  isInLane,
  normalizeLaneName,
  pruneLaneRecords,
  renameLaneRecords,
  sanitizeLaneRecords,
  setLaneArchivedIn,
  type LaneRef,
} from "./lanes";
// Type-only (no runtime edge): explorer.ts imports nothing from this module.
import type { SessionRepoOption } from "./explorer";

// ─────────────────────────────────────────────────────────────────────────────
// Pure helpers
// ─────────────────────────────────────────────────────────────────────────────

/** Mint a v4 uuid (thread ids and claude chat-session ids). */
export function mintUuid(): string {
  const c = globalThis.crypto as Crypto | undefined;
  if (c?.randomUUID) return c.randomUUID();
  // Extremely defensive fallback — every runtime we target has randomUUID.
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (ch) => {
    const r = (Math.random() * 16) | 0;
    return (ch === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

/** Construct a fresh thread record. The chatSessionId is minted HERE — before
 *  claude ever runs — so the conversation UUID is pinned from the start. */
export function newThread(args: {
  title: string;
  workingDir: string;
  now?: number;
}): Thread {
  const now = args.now ?? Date.now();
  return {
    id: mintUuid(),
    title: args.title,
    workingDir: args.workingDir,
    chatSessionId: mintUuid(),
    chatStarted: false,
    sessionId: null,
    createdAt: now,
    lastActivityAt: now,
  };
}

/** The launch line typed into the thread's shell (without the trailing \r).
 *
 *  `resume` is GROUND TRUTH from disk (claude_session_exists: does
 *  ~/.claude/projects/<munged-cwd>/<chatSessionId>.jsonl exist?), NOT the
 *  chatStarted hint. Decision table:
 *
 *    transcript exists | chatStarted | launch
 *    ------------------+-------------+----------------------------------------
 *    true              | true        | --resume
 *    true              | false       | --resume     (heals the PiP bypass:
 *                                      first turn typed in the PiP window
 *                                      never reached the main detector)
 *    false             | true        | --session-id (heals the shell false
 *                                      positive: Ctrl+C claude then `git
 *                                      status⏎` flipped the flag forever)
 *    false             | false       | --session-id
 *
 *  i.e. launch = exists alone; chatStarted is a UI hint only. An unstarted
 *  claude session has nothing on disk to resume — resuming it errors — so it
 *  relaunches fresh under the SAME pinned uuid.
 *
 *  `appendSystemPrompt` (T8/A4, seam 1) is the panel-context one-liner from
 *  agentContext.buildSpawnContext. It is appended as a double-quoted argument
 *  and RE-SANITIZED here — the sanitizer is idempotent, so this costs nothing
 *  and makes it impossible for a future caller to hand this function raw text
 *  that breaks out of the quotes or plants an Enter in the typed line. Null /
 *  empty omits the flag ENTIRELY (never `--append-system-prompt ""`). */
export function launchCommand(args: {
  chatSessionId: string;
  resume: boolean;
  appendSystemPrompt?: string | null;
  /** SWIT-49: absolute path of the per-spawn mcp-config file (Switchboard's
   *  own page-tool server). Regenerated at every spawn; null/empty omits the
   *  flag entirely — the thread runs without page tools, degraded not broken.
   *  Backslashes fold to forward slashes BEFORE the sanitizer (which strips
   *  `\` as a shell metachar) — node and claude accept `/` on Windows. */
  mcpConfig?: string | null;
}): string {
  const base = args.resume
    ? `claude --resume ${args.chatSessionId}`
    : `claude --session-id ${args.chatSessionId}`;
  const mcp = sanitizeForTypedLine((args.mcpConfig ?? "").replace(/\\/g, "/"), 400);
  const withMcp = mcp.length > 0 ? `${base} --mcp-config "${mcp}"` : base;
  const context = sanitizeForTypedLine(args.appendSystemPrompt ?? "", SPAWN_CONTEXT_MAX);
  return context.length > 0 ? `${withMcp} --append-system-prompt "${context}"` : withMcp;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Default thread title: repo name + date ("lodestar · Jul 31"). Since
 *  SWIT-56 this is the PROMOTED thread's default (a discovered conversation
 *  has no name, so it is labelled by where and when it was found) and the
 *  fallback for an emptied rename box (derivedThreadTitle). An EXPLICIT
 *  creation no longer uses it — see NEW_THREAD_TITLE. */
export function defaultThreadTitle(repoName: string, now: Date = new Date()): string {
  return `${repoName} · ${MONTHS[now.getMonth()]} ${now.getDate()}`;
}

/** The title an EXPLICITLY created thread gets when the user typed none —
 *  the header `+` and the dialog with a blank title box alike (SWIT-56, on
 *  Ky's model). A short, editable placeholder rather than `repo · date`: the
 *  row's dim project suffix already says the repo, the `+` puts the title
 *  straight into rename, and tabLabel's de-duplication keeps working because
 *  a title that does not lead with the repo simply keeps its suffix. */
export const NEW_THREAD_TITLE = "New thread";

/** What an explicit creation is titled: what was typed, else NEW_THREAD_TITLE. */
export function explicitThreadTitle(typed: string | undefined | null): string {
  const t = (typed ?? "").trim();
  return t.length > 0 ? t : NEW_THREAD_TITLE;
}

/** SWIT-105: how long a title taken from a page theme may be. */
export const THEME_TITLE_MAX = 40;

/** A thread title cut from its page THEME (SWIT-105): whitespace folded, the
 *  first THEME_TITLE_MAX characters, cut back to a word boundary when one
 *  sits in the last 40% of the cut, trailing punctuation dropped, `…` when
 *  anything was cut (backlogThreadTitle's shape). Counted in code points, so
 *  an emoji is never halved. Empty when the theme is. Pure. */
export function themeThreadTitle(theme: string): string {
  const clean = theme.replace(/\s+/g, " ").trim();
  const points = Array.from(clean);
  if (points.length <= THEME_TITLE_MAX) return clean;
  let cut = points.slice(0, THEME_TITLE_MAX).join("");
  // A cut that already ends on a whole word (the next character is a space)
  // keeps that word; otherwise back up to the last space, if it is near.
  if (points[THEME_TITLE_MAX] !== " ") {
    const space = cut.lastIndexOf(" ");
    if (space >= THEME_TITLE_MAX * 0.6) cut = cut.slice(0, space);
  }
  return `${cut.replace(/[\s,;:.\-–—]+$/, "")}…`;
}

/** A THREAD NAMES ITSELF (SWIT-105): the title a thread should take from its
 *  page theme, or NULL to leave it alone. Only a thread whose title is still
 *  EXACTLY the explicit-creation default (`New thread`) is ever named — a
 *  user's rename always wins and is never overwritten, a box the user
 *  emptied fell back to `repo · date` (derivedThreadTitle) and is not the
 *  default either, and a promoted thread was never `New thread`. Null too
 *  when there is no theme, or the theme yields nothing new. Pure; the caller
 *  applies it once, through the rename primitives. */
export function autoThreadTitle(
  currentTitle: string,
  theme: string | null | undefined,
  opts: { editorOpen?: boolean } = {}
): string | null {
  if (currentTitle !== NEW_THREAD_TITLE) return null;
  // Review of c178f2f, #7b: a title box OPEN on this thread (the rail's
  // inline editor, the breadcrumb's) holds `New thread` as typed-in state;
  // naming the thread under it would be undone by that box's Enter or blur,
  // which commits `New thread` back. The user is naming it right now — wait.
  if (opts.editorOpen === true) return null;
  if (typeof theme !== "string") return null;
  const title = themeThreadTitle(theme);
  return title.length > 0 && title !== NEW_THREAD_TITLE ? title : null;
}

/** How long a title taken from the first message may be, ellipsis included. */
export const MESSAGE_TITLE_MAX = 60;

/** Fewer words than this is a reply to the agent ("yes", "ok go"), not a
 *  description of the work. */
export const MESSAGE_TITLE_MIN_WORDS = 3;

/** The title a composer message gives a thread, or NULL when the message does
 *  not describe the work: its first line, whitespace folded, cut to
 *  MESSAGE_TITLE_MAX code points with `…` when anything was cut. A slash
 *  command, the Decide batch's `Decisions:` / `Note:` lines and a reply of
 *  fewer than MESSAGE_TITLE_MIN_WORDS words give none. Pure. */
export function messageThreadTitle(text: string): string | null {
  const firstLine = text.trimStart().split(/\r?\n/)[0] ?? "";
  const line = firstLine.replace(/\s+/g, " ").trim();
  if (line.length === 0 || line.startsWith("/")) return null;
  if (/^(decisions|note):/i.test(line)) return null;
  if (line.split(" ").length < MESSAGE_TITLE_MIN_WORDS) return null;
  const points = Array.from(line);
  if (points.length <= MESSAGE_TITLE_MAX) return line;
  return `${points.slice(0, MESSAGE_TITLE_MAX - 1).join("").trimEnd()}…`;
}

/** A THREAD NAMES ITSELF FROM WHAT IS SAID IN IT: the title the first
 *  composer message should give, or NULL to leave the thread alone. Same gate
 *  as the theme's (`autoThreadTitle`): only a title that is exactly the
 *  explicit-creation default is ever replaced, so a name the person typed, a
 *  theme's title and a promoted thread's `repo · date` all stand. The theme
 *  stays the fallback for a thread nobody has written to.
 *
 *  Only the FIRST message sent through the composer can name the thread: a
 *  later reply ("ok that looks right") never does, even when the first was
 *  skipped. And only a thread no real turn has happened in: `chatStarted`
 *  (read before this send marks it) is true for an old thread, or one driven
 *  from the raw terminal, and such a thread is not named by what is said next.
 *  Pure; the caller applies it through the rename primitives. */
export function titleFromFirstMessage(
  currentTitle: string,
  text: string,
  opts: {
    /** 1 for the first composer send in this session, 2 for the next, and so on. */
    sendOrdinal: number;
    /** The thread's `chatStarted` before this send. */
    chatStarted: boolean;
    editorOpen?: boolean;
  }
): string | null {
  if (opts.sendOrdinal !== 1 || opts.chatStarted) return null;
  if (currentTitle !== NEW_THREAD_TITLE) return null;
  // A title box open on the thread would commit `New thread` back over this.
  if (opts.editorOpen === true) return null;
  const title = messageThreadTitle(text);
  return title !== null && title !== NEW_THREAD_TITLE ? title : null;
}

/** Do two paths name the same directory? Windows-shaped comparison: separator
 *  style, a trailing separator, the verbatim `\\?\` prefix and CASE are all
 *  insignificant here (NTFS is case-insensitive, and the two strings reach us
 *  from different sources — our own config vs claude's session file).
 *
 *  Used at revive time: a PROMOTED thread's workingDir is CLAUDE's cwd, which
 *  is not necessarily the cwd its tab was spawned in (`Ctrl+T`, `cd`, then
 *  `claude`). Resuming from the wrong directory silently finds no transcript,
 *  because claude locates it by munging its own cwd. */
export function sameWorkingDir(a: string, b: string): boolean {
  const norm = (p: string) => {
    let s = p.replace(/\\/g, "/");
    if (s.startsWith("//?/UNC/")) s = `//${s.slice(8)}`;
    else if (s.startsWith("//?/")) s = s.slice(4);
    return s.replace(/\/+$/, "").toLowerCase();
  };
  return norm(a) === norm(b);
}

/** Cross-platform basename of a thread's workingDir — the repo meta shown in
 *  the side menu and the history screen, and the name a PROMOTED thread's
 *  default title is built from (so promoted and explicit titles read alike). */
export function threadRepoName(workingDir: string): string {
  const parts = workingDir.split(/[/\\]/).filter(Boolean);
  return parts[parts.length - 1] ?? workingDir;
}

/** The title THIS record would have had if it had never been named — repo +
 *  the day the thread was CREATED, not today. Rename falls back to it when the
 *  box is emptied (increment E, Decision 4): recomputing from `new Date()`
 *  would silently re-date a month-old thread to this morning, which is a
 *  different (and false) label. */
export function derivedThreadTitle(thread: Thread): string {
  return defaultThreadTitle(
    threadRepoName(thread.workingDir),
    thread.createdAt > 0 ? new Date(thread.createdAt) : new Date()
  );
}

/** Lean-record gate: rebuild a Thread from unknown input keeping ONLY the
 *  schema fields (drops any scrollback/messages/derived state that might have
 *  leaked into a persisted blob), or reject it. Every load path — localStorage
 *  migration and disk parse — funnels through here. */
export function sanitizeThread(raw: unknown): Thread | null {
  if (!raw || typeof raw !== "object") return null;
  const t = raw as Record<string, unknown>;
  if (
    typeof t.id !== "string" ||
    typeof t.title !== "string" ||
    typeof t.workingDir !== "string" ||
    typeof t.chatSessionId !== "string" ||
    t.id.length === 0 ||
    t.chatSessionId.length === 0
  ) {
    return null;
  }
  const out: Thread = {
    id: t.id,
    title: t.title,
    workingDir: t.workingDir,
    chatSessionId: t.chatSessionId,
    chatStarted: t.chatStarted === true,
    sessionId: typeof t.sessionId === "string" ? t.sessionId : null,
    createdAt: typeof t.createdAt === "number" ? t.createdAt : 0,
    lastActivityAt: typeof t.lastActivityAt === "number" ? t.lastActivityAt : 0,
  };
  // `archivedAt` is OPTIONAL surface (increment E): the key exists only while
  // the thread is actually archived, so an active record serializes byte-for-
  // byte as it did before archiving existed. A non-positive or non-numeric
  // value is not "archived at the epoch", it is not archived.
  if (typeof t.archivedAt === "number" && t.archivedAt > 0) out.archivedAt = t.archivedAt;
  // SWIT-108: the LANE rides the same way — the three keys exist only while
  // the thread is in a lane (or, `laneSetBy: "user"` alone, while the user
  // has taken it OUT of one), so a laneless record serializes byte-for-byte
  // as before. A name that fails the lane rule, or a lane with no project,
  // is no lane; a lane with an unreadable setter is the user's (the
  // conservative reading: the agent never overrides it).
  const laneName = normalizeLaneName(t.lane);
  if (laneName.ok && typeof t.laneProject === "string" && t.laneProject.length > 0) {
    out.lane = laneName.name;
    out.laneProject = t.laneProject;
    out.laneSetBy = t.laneSetBy === "agent" ? "agent" : "user";
  } else if (t.laneSetBy === "user") {
    out.laneSetBy = "user";
  }
  return out;
}

/** Is this thread archived? THE predicate — every surface that hides archived
 *  threads asks this rather than testing the field itself, so "archived" has
 *  one definition (a positive timestamp) in one place. */
export function isThreadArchived(thread: Thread): boolean {
  return typeof thread.archivedAt === "number" && thread.archivedAt > 0;
}

/** The threads every ordinary surface means: side-menu rows, the `See all (N)`
 *  count, the history screen's Active tab. */
export function activeThreads(threads: readonly Thread[]): Thread[] {
  return threads.filter((t) => !isThreadArchived(t));
}

/** The history screen's Archived tab — the ONLY surface archived threads
 *  appear on. */
export function archivedThreads(threads: readonly Thread[]): Thread[] {
  return threads.filter((t) => isThreadArchived(t));
}

function sanitizeThreads(raw: unknown): Thread[] {
  if (!Array.isArray(raw)) return [];
  const out: Thread[] = [];
  for (const item of raw) {
    const t = sanitizeThread(item);
    if (t) out.push(t);
  }
  return out;
}

// ── chatStarted detector ─────────────────────────────────────────────────────

const PASTE_START = "\x1b[200~";
const PASTE_END = "\x1b[201~";

/** Stateful detector for the first REAL user turn: returns true when an Enter
 *  (\r or \n) arrives OUTSIDE a bracketed paste AND some message content has
 *  been seen. Rules:
 *  - Bracketed-paste sequences are stripped before deciding: a paste is NOT
 *    typing and must never flip chatStarted on its own (claude's session file
 *    doesn't exist until a real turn; resuming an unstarted session errors).
 *  - Paste BODY still counts as composer CONTENT — paste text, then press a
 *    real Enter, and that Enter is a real send.
 *  - A bare Enter with an empty composer sends nothing in the TUI, so it does
 *    not flip either (guards against a stray settle-Enter after launch).
 *  - Escape sequences (arrow keys etc.) are skipped, not counted as content.
 *  Feed every onData chunk; state carries across chunks. */
export function createChatStartDetector(): (data: string) => boolean {
  let inPaste = false;
  let hasContent = false;
  return (data: string): boolean => {
    let fired = false;
    let i = 0;
    while (i < data.length) {
      if (!inPaste && data.startsWith(PASTE_START, i)) {
        inPaste = true;
        i += PASTE_START.length;
        continue;
      }
      if (inPaste) {
        if (data.startsWith(PASTE_END, i)) {
          inPaste = false;
          i += PASTE_END.length;
          continue;
        }
        hasContent = true; // pasted text lands in the composer
        i++;
        continue;
      }
      const ch = data[i];
      if (ch === "\r" || ch === "\n") {
        if (hasContent) fired = true;
        i++;
        continue;
      }
      if (ch === "\x1b") {
        // Skip the escape sequence (never content). CSI: ESC [ … final byte
        // in 0x40–0x7E. SS3: ESC O <byte>. Anything else: ESC + one byte
        // (alt-keys).
        if (data[i + 1] === "[") {
          let j = i + 2;
          while (j < data.length) {
            const code = data.charCodeAt(j);
            if (code >= 0x40 && code <= 0x7e) break;
            j++;
          }
          i = j + 1;
        } else if (data[i + 1] === "O") {
          i += 3;
        } else {
          i += 2;
        }
        continue;
      }
      if (ch >= " " && ch !== "\x7f") hasContent = true;
      i++;
    }
    return fired;
  };
}

// ── Shell-ready wait ─────────────────────────────────────────────────────────

export const SHELL_READY_SETTLE_MS = 300;
export const SHELL_READY_FALLBACK_MS = 1500;

/** Wait for a thread's shell session to be ready to receive the typed claude
 *  launch line. Definition: first ACCEPTED PTY output chunk + a short settle
 *  (the first output is the prompt painting — proof the shell spawned and
 *  ConPTY is delivering; the settle lets multi-chunk prompt paints like
 *  oh-my-posh finish so the typed line isn't interleaved mid-paint). A
 *  fallback timer covers the no-output cases: a silent shell profile, and
 *  reviving into an ALREADY-RUNNING restored shell whose prompt painted long
 *  ago — the fallback IS the path there. Never rejects: worst case the line
 *  is typed early and ConPTY buffers it (accepted v1).
 *
 *  Chunks are FILTERED by spawn generation: on revive-into-an-exited-tab the
 *  restart's old reader thread can emit dying chunks stamped with the
 *  previous generation, and those must not satisfy "first output" (they'd
 *  start the settle before the new shell even spawned). `expectedGen()` is
 *  the registry's current expectation; undefined means no registry entry yet
 *  (fresh session whose pane hasn't mounted) — accepted, because a fresh
 *  session id is a brand-new UUID with no stale readers possible (this is
 *  deliberately looser than terminalLifecycle.acceptsGeneration, whose
 *  undefined-rejects rule targets closed sessions).
 *
 *  Dependencies are injected (subscribe = the session's output events,
 *  expectedGen = registry lookup) so this stays pure-testable under Node. */
export function waitForShellReady(opts: {
  subscribe: (cb: (gen: number) => void) => Promise<() => void>;
  expectedGen: () => number | undefined;
  settleMs?: number;
  fallbackMs?: number;
}): Promise<void> {
  const settleMs = opts.settleMs ?? SHELL_READY_SETTLE_MS;
  const fallbackMs = opts.fallbackMs ?? SHELL_READY_FALLBACK_MS;
  return new Promise((resolve) => {
    let settled = false;
    let sawOutput = false;
    let unlisten: (() => void) | undefined;
    const finish = () => {
      if (settled) return;
      settled = true;
      unlisten?.();
      resolve();
    };
    const fallback = setTimeout(finish, fallbackMs);
    opts
      .subscribe((gen) => {
        if (settled || sawOutput) return;
        const expected = opts.expectedGen();
        if (expected !== undefined && gen !== expected) return; // stale spawn's dying chunk
        sawOutput = true;
        clearTimeout(fallback);
        setTimeout(finish, settleMs);
      })
      .then((fn) => {
        if (settled) fn();
        else unlisten = fn;
      });
  });
}

// ── Restore reconciliation ───────────────────────────────────────────────────

/** Remap thread→session bindings through the workspace-restore id map. A
 *  thread whose old sessionId has no restored counterpart is severed
 *  (sessionId=null → revivable). Threads whose sessions DID restore keep the
 *  binding (the row points at the restored tab and its scrollback) — but note
 *  the restored shell is a fresh process: the claude PROCESS is gone either
 *  way, so liveness (the transient `launched` set below) starts empty on boot
 *  and EVERY thread shows revive after an app restart. */
export function remapThreadSessions(
  threads: Thread[],
  idMap: Map<string, string>
): Thread[] {
  return threads.map((t) =>
    t.sessionId ? { ...t, sessionId: idMap.get(t.sessionId) ?? null } : t
  );
}

// ── Thread history selection (increment C) ───────────────────────────────────
// Threads are the LONG history; the side menu is a 236px rail. These pure
// helpers decide what the rail shows and how the See-all screen orders and
// filters. Kept here (not in the components) so the "a live thread is never
// scrolled out of the list" rule is unit-tested rather than eyeballed.

/** Rows the side-menu Threads section shows: every active thread, like Ky's
 *  rail (the list scrolls; archived threads are what `See all` is for). The
 *  `limit` parameters below stay, so a caller can still cap. */
export const MENU_THREAD_LIMIT = Number.POSITIVE_INFINITY;

/** Canonical history order: LIVE threads first, then most-recent activity
 *  first, then newest-created, then id — the last two only so the order is
 *  total and stable (equal timestamps must not reshuffle between renders). */
export function sortThreadsForHistory(
  threads: readonly Thread[],
  live: ReadonlySet<string>
): Thread[] {
  return [...threads].sort((a, b) => {
    const liveDelta = Number(live.has(b.id)) - Number(live.has(a.id));
    if (liveDelta !== 0) return liveDelta;
    if (b.lastActivityAt !== a.lastActivityAt) return b.lastActivityAt - a.lastActivityAt;
    if (b.createdAt !== a.createdAt) return b.createdAt - a.createdAt;
    return a.id.localeCompare(b.id);
  });
}

/** The side menu's rows: every active thread (`limit` defaults to no cap, and
 *  a caller can pass one) — EXCEPT that, under a cap, every LIVE thread is
 *  always present regardless of recency. A live thread scrolled out of the
 *  list would be a bug (you cannot reach the conversation you are having), so
 *  when more than `limit` threads are live the list grows to fit them rather
 *  than truncating. Live threads sort first, so this is a widened slice.
 *
 *  ARCHIVED threads are dropped here, before any of that (increment E): the
 *  rail is the recent-work list and archiving is how you say "not now". The
 *  filter lives INSIDE this function rather than at its two call sites so the
 *  rail and its `See all (N)` count can never disagree about what is on it.
 *  Archiving a thread that is still LIVE is allowed and does hide it — that is
 *  an explicit user act on the record, not the truncation the rule above
 *  guards against, and the thread's TAB is untouched either way. */
export function selectMenuThreads(
  threads: readonly Thread[],
  live: ReadonlySet<string>,
  limit: number = MENU_THREAD_LIMIT
): Thread[] {
  const sorted = sortThreadsForHistory(activeThreads(threads), live);
  let liveCount = 0;
  for (const t of sorted) if (live.has(t.id)) liveCount++;
  return sorted.slice(0, Math.max(limit, liveCount));
}

/** Does this thread wait on the person? Its agent is at a prompt
 *  (`waiting`, only while claude runs), or its page holds an open question, or
 *  a decision was saved and not yet sent. The word on the row is `reply`; this
 *  is the answer to whether it shows, and the tooltip says which. Pure. */
export function threadWaitsOnPerson(args: {
  live: boolean;
  status: AgentStatus | undefined;
  openQuestions: number;
  unsentDecisions: number;
}): boolean {
  return (args.live && args.status === "waiting") || args.openQuestions > 0 || args.unsentDecisions > 0;
}

/** A tab-bar-less session as the menu sees it (SWIT-46): published by App
 *  from its session state (name/status live there, not on any thread
 *  record). Panel-owned sessions are filtered out BEFORE publishing — the
 *  menu must never offer a second live view. */
export type MenuSession = {
  id: string;
  name: string;
  workingDir: string;
  status: AgentStatus;
};

/** One project group of the side-menu Threads band (SWIT-46). */
export type MenuThreadGroup = {
  /** The repo folder name (threadRepoName) — what the group header prints. */
  project: string;
  threads: Thread[];
  /** Live threads in this group — the header's `N ●`. */
  liveCount: number;
};

/** Group the rail's selection by project, preserving selectMenuThreads'
 *  order (live first, then recency) — so groups appear in the order of their
 *  best-ranked thread and live-first holds WITHIN each group by construction.
 *  Selection rules (archived hidden, live never truncated) are unchanged:
 *  this is a fold over selectMenuThreads' output, never a second selection. */
export function groupMenuThreads(
  threads: readonly Thread[],
  live: ReadonlySet<string>,
  limit: number = MENU_THREAD_LIMIT
): MenuThreadGroup[] {
  const shown = selectMenuThreads(threads, live, limit);
  const groups: MenuThreadGroup[] = [];
  const byName = new Map<string, MenuThreadGroup>();
  for (const t of shown) {
    const project = threadRepoName(t.workingDir);
    let group = byName.get(project);
    if (!group) {
      group = { project, threads: [], liveCount: 0 };
      byName.set(project, group);
      groups.push(group);
    }
    group.threads.push(t);
    if (live.has(t.id)) group.liveCount += 1;
  }
  return groups;
}

/** THE rail's rows in the order they are DRAWN — and therefore the order
 *  Ctrl+1–9 counts (SWIT-56). `grouped` (full shell mode) is the SWIT-46
 *  project-grouped rendering flattened; bare mode is the flat selection
 *  itself: live first, then most recent by last activity — every active
 *  thread, unless a caller passes a `limit` (a live thread is never truncated
 *  out of one). Both the
 *  rail and the chord call this, so they cannot disagree (the review finding
 *  that produced App.handleJumpToThread's flatten in the first place). */
export function menuThreadRows(
  threads: readonly Thread[],
  live: ReadonlySet<string>,
  grouped: boolean,
  limit: number = MENU_THREAD_LIMIT
): Thread[] {
  return grouped
    ? groupMenuThreads(threads, live, limit).flatMap((g) => g.threads)
    : selectMenuThreads(threads, live, limit);
}

/** Where the header `+` puts a new thread (SWIT-56): the ACTIVE thread's
 *  directory when the active tab is bound to one, else the directory of the
 *  most recently active thread (the last repo he worked in), else null — the
 *  caller then falls back to explorer.quickThreadTarget (the tab's cwd, else
 *  home). Archived threads count for "most recent": putting a thread away
 *  says nothing about the repo. */
export function quickCreateWorkingDir(
  threads: readonly Thread[],
  activeSessionId: string | null
): string | null {
  if (activeSessionId) {
    const bound = threads.find((t) => t.sessionId === activeSessionId);
    if (bound && bound.workingDir.trim().length > 0) return bound.workingDir;
  }
  const recent = sortThreadsForHistory(threads, new Set()).find(
    (t) => t.workingDir.trim().length > 0
  );
  return recent ? recent.workingDir : null;
}

// ── The header `+` chooser (0.5.2) ───────────────────────────────────────────
// Eric: "Every time I open a new thread, it automatically starts a session in
// switchboard. What if I don't want switchboard?" The `+` drops a small
// chooser instead of creating blindly. This is its ORDER, pure: the current
// default target's repo first (the row Enter selects — zero extra cost over
// the old blind create), then the rest alphabetically (live before archived,
// the way the dialog sinks them), with the component appending its own
// `no repo` row last. When the default dir matches no repo, that trailing row
// IS the default and `defaultIsRepo` says so.

/** What a chooser row asks App to create (ThreadActions.createThreadNow):
 *  a REPO from the merged registry+config list, the QUICK no-repo target
 *  (the tab's cwd, else home), or the DEFAULT resolution — exactly the old
 *  `+` behaviour (active thread's dir → most recent → quick target). */
export type ThreadCreateTarget =
  | { kind: "repo"; name: string; path: string; color: string | undefined; group: string | undefined }
  | { kind: "quick" }
  | { kind: "default" };

export interface ThreadRepoChoices {
  /** Repo rows in draw order — the default first when it is a repo. */
  repos: SessionRepoOption[];
  /** The default target dir matched a repo (repos[0]); false = the caller's
   *  trailing `no repo` row is the default and gets the preselection. */
  defaultIsRepo: boolean;
}

/** Order the chooser's repo rows. `defaultDir` is quickCreateWorkingDir's
 *  answer (null = nothing known); matching is sameWorkingDir's, so a repo
 *  spelled with backslashes still claims its default slot. Pure. */
export function orderThreadRepoChoices(
  options: readonly SessionRepoOption[],
  defaultDir: string | null
): ThreadRepoChoices {
  const def =
    defaultDir !== null && defaultDir.trim().length > 0
      ? options.find((o) => sameWorkingDir(o.path, defaultDir))
      : undefined;
  const alpha = (a: SessionRepoOption, b: SessionRepoOption) =>
    a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
  const rest = options.filter((o) => o !== def);
  const live = rest.filter((o) => !o.archived).sort(alpha);
  const archived = rest.filter((o) => o.archived).sort(alpha);
  return {
    repos: def ? [def, ...live, ...archived] : [...live, ...archived],
    defaultIsRepo: def !== undefined,
  };
}

/** The `shells` group: published sessions no thread record claims (the
 *  promote-on-claude rule defines the set — a plain Ctrl+T shell has no
 *  record until a claude conversation is actually running in it). Derived
 *  from the SAME view as the thread groups, so a promotion moves a row
 *  between groups in one render. */
export function selectShellSessions(
  threads: readonly Thread[],
  sessions: readonly MenuSession[]
): MenuSession[] {
  const bound = new Set<string>();
  for (const t of threads) if (t.sessionId) bound.add(t.sessionId);
  return sessions.filter((s) => !bound.has(s.id));
}

/** Resolve an `@thread` target (SWIT-52): exact id first, else a
 *  case-insensitive TITLE substring matching EXACTLY ONE active thread
 *  (self excluded — a post cannot target its own thread). Pure; errors are
 *  human sentences the composer prints as-is. */
export function resolveThreadByQuery(
  threads: readonly Thread[],
  query: string,
  excludeThreadId: string | null = null
): { thread: Thread } | { error: string } {
  const q = query.trim();
  if (q.length === 0) return { error: "name a thread after the @" };
  const active = activeThreads(threads);
  const byId = active.find((t) => t.id === q);
  if (byId) {
    return byId.id === excludeThreadId ? { error: "that is THIS thread" } : { thread: byId };
  }
  const needle = q.toLowerCase();
  const matches = active.filter(
    (t) => t.title.toLowerCase().includes(needle) && t.id !== excludeThreadId
  );
  if (matches.length === 1) return { thread: matches[0] };
  if (matches.length === 0) return { error: `no thread matches "${q}"` };
  return {
    error: `"${q}" matches ${matches.length} threads (${matches
      .slice(0, 3)
      .map((t) => `"${t.title}"`)
      .join(", ")}${matches.length > 3 ? ", …" : ""}) — be more specific`,
  };
}

/** Free-text filter for the See-all screen: case-insensitive substring over
 *  TITLE + repo name. A blank/whitespace query matches everything. */
export function filterThreads(threads: readonly Thread[], query: string): Thread[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...threads];
  return threads.filter(
    (t) =>
      t.title.toLowerCase().includes(q) ||
      threadRepoName(t.workingDir).toLowerCase().includes(q)
  );
}

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

/** Relative last-activity label ("just now" / "12m ago" / "2h ago" / "3d ago").
 *  A record with no recorded activity reads "—" rather than "56y ago" — an
 *  honest blank beats a wrong number. Future timestamps (clock skew) clamp to
 *  "just now" instead of printing a negative age. */
export function relativeActivity(timestamp: number, now: number = Date.now()): string {
  if (!timestamp) return "—";
  const delta = now - timestamp;
  if (delta < MINUTE_MS) return "just now";
  if (delta < HOUR_MS) return `${Math.floor(delta / MINUTE_MS)}m ago`;
  if (delta < DAY_MS) return `${Math.floor(delta / HOUR_MS)}h ago`;
  return `${Math.floor(delta / DAY_MS)}d ago`;
}

// ── Disk mirror (de)serialization + merge ────────────────────────────────────

export const THREADS_DISK_VERSION = 1;

export function serializeThreadsForDisk(threads: Thread[], lanes: readonly LaneRecord[] = []): string {
  const clean = sanitizeLaneRecords(lanes);
  return JSON.stringify({
    version: THREADS_DISK_VERSION,
    savedAt: Date.now(),
    // Re-sanitize on the way out — the lean invariant holds even if a caller
    // ever hands us decorated records.
    threads: sanitizeThreads(threads),
    // SWIT-108: the archived lanes (the one lane-level fact that is not a
    // thread field) — the key exists only while there is one, so a file
    // with no archived lane is written exactly as before. Additive: an
    // older reader ignores it, and the MCP server reads `threads` alone.
    ...(clean.length > 0 ? { lanes: clean } : {}),
  });
}

/** SWIT-108: the lane records in the disk mirror. Null for "no disk copy"
 *  (the same cases parseThreadsFromDisk calls null), so the boot merge can
 *  let disk win for lanes exactly when it wins for threads. */
export function parseLanesFromDisk(raw: string): LaneRecord[] | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as { version?: unknown; threads?: unknown; lanes?: unknown };
    if (parsed?.version !== THREADS_DISK_VERSION || !Array.isArray(parsed.threads)) return null;
    return sanitizeLaneRecords(parsed.lanes);
  } catch {
    return null;
  }
}

/** Parse the disk mirror. Returns null for "no disk copy" (empty/absent file
 *  or unreadable payload) — DISTINCT from a valid empty list, which is a real
 *  state (user deleted every thread) and must win over localStorage. */
export function parseThreadsFromDisk(raw: string): Thread[] | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as { version?: unknown; threads?: unknown };
    if (parsed?.version !== THREADS_DISK_VERSION || !Array.isArray(parsed.threads)) {
      return null;
    }
    return sanitizeThreads(parsed.threads);
  } catch {
    return null;
  }
}

/** Boot merge rule: DISK WINS over the localStorage copy whenever a disk
 *  mirror exists (disk survives webview storage clears; both are written on
 *  the same cadence so they only diverge when one side was wiped). */
export function mergeThreads(
  diskThreads: Thread[] | null,
  localThreads: Thread[]
): Thread[] {
  return diskThreads ?? localThreads;
}

// ── SavedWorkspace v1/v2/v3/v4 → v5 migration + staleness ────────────────────

/** Migrate a raw parsed workspace blob to v5. Additive per version — each new
 *  schema EXTENDS this table rather than forking a second migrator:
 *
 *  | from | sessions/layout | threads             | panels                       |
 *  |------|-----------------|---------------------|------------------------------|
 *  | v1   | preserved       | `[]`                | `{}`                         |
 *  | v2   | preserved       | sanitized           | `{}`                         |
 *  | v3   | preserved       | sanitized           | `Artifact` → one-tab strip   |
 *  | v4   | preserved       | sanitized           | tolerant-parsed strips       |
 *  | v5   | preserved       | sanitized           | tolerant-parsed strips       |
 *
 *  v4 → v5 (increment H) is LOSSLESS AND SHAPELESS: a strip may now hold a
 *  `session` artifact, which a v4 blob simply never contained, so the parse is
 *  identical and a v4 payload is already a valid v5 one. The number still moves
 *  because the CONTENT changed meaning — a v5 blob read by v4 code would drop
 *  those entries silently, and the version is what makes that legible.
 *
 *  The width is clamped from whatever is present at every version (it has
 *  existed since v3 and is not session-bound). Anything else is rejected. */
/** Re-key a ≤v5 record (keyed by SAVED session id) onto thread ids via the
 *  blob's own thread records (SWIT-47): an entry whose session a thread
 *  claims follows that thread; the rest were SHELL panels, transient by the
 *  new rule, and are dropped. Pure; shared by the panels and panelSides
 *  migrations. */
function rekeyBySavedThreads<V>(
  record: Record<string, V>,
  threads: readonly Thread[]
): Record<string, V> {
  const threadBySession = new Map<string, string>();
  for (const t of threads) if (t.sessionId) threadBySession.set(t.sessionId, t.id);
  const out: Record<string, V> = {};
  for (const [sessionId, value] of Object.entries(record)) {
    const threadId = threadBySession.get(sessionId);
    if (threadId) out[threadId] = value;
  }
  return out;
}

export function migrateSavedWorkspace(raw: unknown): SavedWorkspace | null {
  if (!raw || typeof raw !== "object") return null;
  const ws = raw as Record<string, unknown>;
  const version = ws.version;
  if (
    version !== 1 &&
    version !== 2 &&
    version !== 3 &&
    version !== 4 &&
    version !== 5 &&
    version !== 6 &&
    version !== 7
  ) {
    return null;
  }
  if (!Array.isArray(ws.sessions)) return null;
  const threads = version === 1 ? [] : sanitizeThreads(ws.threads);
  // v6 (SWIT-47): panels + panelSides are keyed by THREAD id. A ≤v5 blob keys
  // them by saved session id — re-keyed here through the blob's own thread
  // records, so a thread's panel survives the version bump and a shell's is
  // dropped (transient by the new rule).
  const rawPanels =
    version >= 4 ? parsePanels(ws.panels) : version === 3 ? parsePanelsV3(ws.panels) : {};
  const panels = version >= 6 ? rawPanels : rekeyBySavedThreads(rawPanels, threads);
  const keyedSides = parsePanelSides(ws.panelSides);
  const rekeyedSides = version >= 6 ? keyedSides : rekeyBySavedThreads(keyedSides, threads);
  // v7 (SWIT-90 review fix, 2026-09-22): every `"left"` in a ≤v6 blob is
  // DROPPED once. Between 2026-09-02 and 09-09 left was the default and a
  // surface opening into a never-set tab WROTE `"left"` into this record —
  // an auto-write that is indistinguishable from a user's ⇄ and that would
  // have kept exactly the threads Eric complained about on the left after
  // the default moved back to right. A user's own left from before 09-02 is
  // lost with them (one ⇄ restores it, and that toggle is recorded as v7).
  // `"right"` entries are always a user's and survive.
  const panelSides =
    version === 7
      ? rekeyedSides
      : Object.fromEntries(Object.entries(rekeyedSides).filter(([, side]) => side === "right"));
  return {
    version: 7,
    sessions: ws.sessions as SavedSession[],
    activeSessionId: typeof ws.activeSessionId === "string" ? ws.activeSessionId : null,
    paneLayout: ws.paneLayout ?? null,
    focusedPaneId: typeof ws.focusedPaneId === "string" ? ws.focusedPaneId : null,
    sessionCounter: typeof ws.sessionCounter === "number" ? ws.sessionCounter : 0,
    savedAt: typeof ws.savedAt === "number" ? ws.savedAt : 0,
    threads,
    panels,
    panelWidth: parsePanelWidth(ws.panelWidth),
    panelSides,
    // SWIT-108: optional and additive at every version (no bump).
    lanes: sanitizeLaneRecords(ws.lanes),
  };
}

/** 7-day staleness applies to SESSIONS only: a stale workspace loses its
 *  sessions/layout, but threads are durable by definition and survive — and
 *  since v6 keys panels by THREAD id, a thread's panel survives WITH it
 *  (SWIT-47: "a strip whose thread exists is kept"). The session artifacts
 *  inside those strips are dropped at restore (their sessions are gone); the
 *  global panelWidth is not session-bound and survives. */
export function applyWorkspaceStaleness(
  ws: SavedWorkspace,
  now: number,
  maxAgeMs: number
): SavedWorkspace {
  if (now - ws.savedAt <= maxAgeMs) return ws;
  return {
    ...ws,
    sessions: [],
    activeSessionId: null,
    paneLayout: null,
    focusedPaneId: null,
  };
}

// ── Page-tool prep outcome (SWIT-65) ─────────────────────────────────────────
// `prepare_thread_launch` writes the per-spawn mcp-config; when it rejects the
// thread launches as a PLAIN SHELL — no page/view/post/backlog tools, no ✦
// page tab — and until now nothing said so. These pure rules decide what is
// recorded and when the header chip shows; the map itself lives in the store
// below, transient like `launched`.

export type ThreadPrepared =
  /** `at` (SWIT-113): when this launch was recorded — what lets the
   *  mid-session health rule (lib/toolsHealth) tell this launch's tools
   *  server from the previous one. */
  | { prepared: true; at?: number }
  /** `dropped` (SWIT-113): the launch prepared, and its tools server went
   *  away mid-session — the chip says `page tools dropped`, and the rule may
   *  clear it again when a reconnect brings the server back. */
  | { prepared: false; reason: string; dropped?: boolean; at?: number };

/** The honest reason for a conversation the promotion pass discovered: it was
 *  typed as a plain `claude`, so prep never ran and no flag was passed. */
export const OUTSIDE_SWITCHBOARD_REASON = "started outside Switchboard";

/** Cap on a recorded prep-failure reason — it becomes a chip `title`, and an
 *  IPC error can carry a whole stack. */
export const PREP_REASON_MAX = 200;

/** Fold an unknown rejection into a chip-titleable one-liner: message over
 *  Error-toString, control chars and newlines collapsed, capped. Never
 *  empty — an unreadable reason still has to say something. */
export function prepFailureReason(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err ?? "");
  // eslint-disable-next-line no-control-regex
  const clean = raw.replace(/[\x00-\x1f\x7f]+/g, " ").replace(/\s+/g, " ").trim();
  const s = clean.length > 0 ? clean : "unknown error";
  return s.length > PREP_REASON_MAX ? `${s.slice(0, PREP_REASON_MAX - 1)}…` : s;
}

/** THE chip rule (pure, over view pieces): the header shows `no page — plain
 *  shell` for a session that is bound to a THREAD (plain shells have no
 *  record, so they can never chip), whose claude is LIVE in this app run
 *  (`launched` — a dead row's dot already says everything), and whose last
 *  launch recorded `prepared: false`. No entry = no claim = no chip. */
export function unpreparedThreadReason(
  sessionId: string,
  threads: readonly Thread[],
  launched: ReadonlySet<string>,
  prepared: ReadonlyMap<string, ThreadPrepared>
): { threadId: string; reason: string; dropped: boolean } | null {
  const t = threads.find((x) => x.sessionId === sessionId);
  if (!t || !launched.has(t.id)) return null;
  const p = prepared.get(t.id);
  if (!p || p.prepared) return null;
  return { threadId: t.id, reason: p.reason, dropped: p.dropped === true };
}

// ─────────────────────────────────────────────────────────────────────────────
// Store
// ─────────────────────────────────────────────────────────────────────────────

/** Snapshot consumed by ThreadsSection (useSyncExternalStore). */
export type ThreadsView = {
  threads: readonly Thread[];
  /** Threads whose claude process was launched in THIS app run (create or
   *  revive). Transient on purpose: empty on boot, so an app restart shows
   *  every thread as revivable — the claude processes are gone.
   *
   *  KNOWN v1 BOUNDARY: claude exiting INSIDE a live shell (/exit, double
   *  Ctrl+C) leaves the shell running, so nothing clears this flag — the row
   *  keeps showing live until the tab closes / the app restarts. Detecting
   *  that would mean parsing claude's output (out of scope v1). It is
   *  SELF-HEALING though: revive is ground-truth (claude_session_exists
   *  decides --resume vs --session-id from the transcript on disk), so
   *  reviving such a thread later still does the right thing. */
  launched: ReadonlySet<string>;
  /** Threads in the ~10s revive-boot window (MCP/tool reload). */
  booting: ReadonlySet<string>;
  /** Per-thread page-tool prep outcome for THIS app run (SWIT-65). Recorded
   *  by the launch path at every spawn (`prepare_thread_launch` succeeded or
   *  not) and by the promotion pass for conversations it discovers (those
   *  never went through prep — "started outside Switchboard"). Transient like
   *  `launched`, and for the same reason: a revive re-runs prep, so runtime
   *  is the honest scope. A thread with NO entry draws nothing — we only
   *  claim what a launch actually told us. */
  prepared: ReadonlyMap<string, ThreadPrepared>;
  sessionStatuses: Readonly<Record<string, AgentStatus>>;
  activeSessionId: string | null;
  /** Tab-bar-less sessions (SWIT-46) — App publishes its TAB sessions here so
   *  the menu's `shells` group can be derived (selectShellSessions) in the
   *  same view as the thread groups. Transient, like sessionStatuses. */
  menuSessions: readonly MenuSession[];
  /** Unread cross-thread posts per thread id — the `↓ N` chip. RENDER-SIDE
   *  ONLY until SWIT-52 publishes real counts; empty means no chip. */
  unreadPosts: Readonly<Record<string, number>>;
  /** OPEN page questions per thread id (SWIT-69 — words, not glyphs): the
   *  rail's dim `· N` count with its worded tooltip, published by App's 5s
   *  page pass. Empty = no marker. */
  openQuestions: Readonly<Record<string, number>>;
  /** Decided-but-UNSENT answers per thread id (SWIT-77 review fix): the
   *  same marker counts them (`· N` = open + unsent, the tooltip says which
   *  — `pageStore.questionMarkerTitle`), published by the same pass. An
   *  unsent batch must be visible from the rail, not only on the page. */
  unsentDecisions: Readonly<Record<string, number>>;
  /** SWIT-108 review: requests from other threads and to-do items waiting on
   *  the user, per thread — what else a LANE waits on (the side menu's lane
   *  `· N` reads the same rule Home's pill does: lanes.laneWaitingFromCounts). */
  pendingRequests: Readonly<Record<string, number>>;
  waitingItems: Readonly<Record<string, number>>;
  /** A thread whose title should be in INLINE RENAME the moment its row
   *  renders (SWIT-56: the header `+` creates first and asks for the name
   *  second). Consumed — cleared — by the row that honours it; ALSO cleared
   *  by a rename, an archive, a delete, and by the view itself when the
   *  thread is no longer in `threads` (a request must never outlive its
   *  thread and pop on some later row). Transient. */
  renameRequest: string | null;
  /** SWIT-108: the ARCHIVED lanes (lanes.ts's records) — every other fact
   *  about a lane is read off `threads`. Persisted with them. */
  laneRecords: readonly LaneRecord[];
};

let threads: Thread[] = [];
let laneRecords: readonly LaneRecord[] = [];
const launched = new Set<string>();
const booting = new Set<string>();
const prepared = new Map<string, ThreadPrepared>();
let sessionStatuses: Record<string, AgentStatus> = {};
let activeSessionId: string | null = null;
let menuSessions: readonly MenuSession[] = [];
let unreadPosts: Record<string, number> = {};
let openQuestions: Record<string, number> = {};
let unsentDecisions: Record<string, number> = {};
let pendingRequests: Record<string, number> = {};
let waitingItems: Record<string, number> = {};
let renameRequest: string | null = null;

const listeners = new Set<() => void>();
let cachedView: ThreadsView | null = null;

function bump(): void {
  cachedView = null;
  for (const l of listeners) l();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Raw store subscription for DERIVED views that live in other modules (the
 *  composer's visibility is a fact about `threads` + `launched`, not a second
 *  detector — see lib/composer.composerAutoVisible). Exported rather than
 *  re-implemented so there is exactly one notify channel. */
export const subscribeThreads = subscribe;

export function getThreadsView(): ThreadsView {
  if (!cachedView) {
    // A request whose thread is gone (deleted, or never made it into the
    // list) is dropped here rather than left dangling for a future row.
    if (renameRequest !== null && !threads.some((t) => t.id === renameRequest)) {
      renameRequest = null;
    }
    cachedView = {
      threads,
      launched: new Set(launched),
      booting: new Set(booting),
      prepared: new Map(prepared),
      sessionStatuses,
      activeSessionId,
      menuSessions,
      unreadPosts,
      openQuestions,
      unsentDecisions,
      pendingRequests,
      waitingItems,
      renameRequest,
      laneRecords,
    };
  }
  return cachedView;
}

/** Ask the rail to open `threadId`'s title in inline rename on its next
 *  render (SWIT-56). One request at a time — a second replaces the first. */
export function requestThreadRename(threadId: string): void {
  if (renameRequest === threadId) return;
  renameRequest = threadId;
  bump();
}

/** The row honouring a request clears it, so a re-render (or a second mount
 *  of the rail) does not re-open the box. A stale id clears nothing. */
export function clearThreadRenameRequest(threadId: string): void {
  if (renameRequest !== threadId) return;
  renameRequest = null;
  bump();
}

/** The title box a `+` opened must not be closed by the new pane's terminal
 *  taking focus (SWIT-56 review). The box commits on blur, and a terminal
 *  focuses itself from several places (the pane's visibility effect —
 *  `landTerminalView`'s focus when the tab is shown — and xterm's own focus
 *  on mount) — none of them a user
 *  gesture, all of them after the box has opened. So a blur that lands in
 *  xterm's helper textarea, with NO pointer gesture since the box opened and
 *  inside the settle window, is a programmatic steal: the box holds focus
 *  and stays open. A click on the terminal IS a pointer gesture and commits
 *  as before; so does any blur landing anywhere else. The window is a bound,
 *  not a timer the request waits on — it only stops a focus fight if
 *  something ever focused the terminal in a loop. */
export const RENAME_FOCUS_HOLD_MS = 1500;

export function renameEditorHoldsFocus(input: {
  /** The blur's `relatedTarget` is xterm's `.xterm-helper-textarea`. */
  blurredToTerminal: boolean;
  /** A pointerdown happened anywhere since the box opened. */
  pointerSinceOpen: boolean;
  /** Milliseconds since the box opened. */
  ageMs: number;
}): boolean {
  return input.blurredToTerminal && !input.pointerSinceOpen && input.ageMs < RENAME_FOCUS_HOLD_MS;
}

/** React hook: the thread view, re-rendering on any store change. */
export function useThreadsView(): ThreadsView {
  return useSyncExternalStore(subscribe, getThreadsView);
}

export function getThreads(): Thread[] {
  return threads;
}

export function getThreadById(threadId: string): Thread | undefined {
  return threads.find((t) => t.id === threadId);
}

export function findThreadBySessionId(sessionId: string): Thread | undefined {
  return threads.find((t) => t.sessionId === sessionId);
}

export function isThreadLaunched(threadId: string): boolean {
  return launched.has(threadId);
}

/** Seed the store at boot with the merged (disk-wins) thread list — and
 *  (SWIT-108) the archived-lane records that came with it. Transient
 *  liveness resets — nothing is launched yet. */
export function initThreadStore(initial: Thread[], lanes: readonly LaneRecord[] = []): void {
  threads = sanitizeThreads(initial);
  laneRecords = pruneLaneRecords(sanitizeLaneRecords(lanes), threads);
  launched.clear();
  booting.clear();
  prepared.clear();
  bump();
}

/** Remap all thread→session bindings after workspace restore (pass an empty
 *  map on fresh starts to sever every binding). */
export function remapThreadSessionsInStore(idMap: Map<string, string>): void {
  threads = remapThreadSessions(threads, idMap);
  bump();
}

/** Create + insert a fresh thread record and return it. */
export function createThreadRecord(args: { title: string; workingDir: string }): Thread {
  const t = newThread(args);
  threads = [...threads, t];
  bump();
  return t;
}

/** Create + insert a PROMOTED thread: a claude conversation was discovered
 *  running in a plain tab (increment C), so the record adopts the uuid claude
 *  ALREADY chose instead of minting one.
 *
 *  Deliberately built on newThread() rather than forking it — same shape, same
 *  sanitize gate, same disk mirror. Only three fields differ from the explicit
 *  path, and they are exactly the three the discovery knows better than we do:
 *   · chatSessionId — claude's, not ours;
 *   · chatStarted   — from claude_session_exists (a discovered conversation
 *                     with a transcript on disk IS started; the caller passes
 *                     that ground truth in);
 *   · sessionId     — bound at birth, because the tab is right there.
 *  Revive needs no special-casing: it re-reads disk ground truth to choose
 *  --resume vs --session-id, and this uuid is in the same field either way.
 *
 *  `startedAt` (claude's own launch time) becomes createdAt when supplied: the
 *  conversation is as old as ITSELF, not as old as the poll that noticed it,
 *  and history sorts on these timestamps. lastActivityAt stays "now" — being
 *  seen alive IS activity. */
export function promoteThreadRecord(args: {
  title: string;
  workingDir: string;
  chatSessionId: string;
  chatStarted: boolean;
  sessionId: string;
  startedAt?: number;
}): Thread {
  const base = newThread({ title: args.title, workingDir: args.workingDir });
  const t: Thread = {
    ...base,
    chatSessionId: args.chatSessionId,
    chatStarted: args.chatStarted,
    sessionId: args.sessionId,
    createdAt:
      args.startedAt && args.startedAt > 0 && args.startedAt <= base.createdAt
        ? args.startedAt
        : base.createdAt,
  };
  threads = [...threads, t];
  bump();
  return t;
}

/** Sever a thread's tab binding BY THREAD ID, keeping the record whole.
 *
 *  This is Decision 1's half of "a plain `claude` in a bound tab starts a NEW
 *  thread" (increment E, reversing increment C's `adoptChatSession`). Adopting
 *  overwrote the record's chatSessionId with the restarted conversation's,
 *  which silently rebound the row to a fresh empty conversation and FORGOT the
 *  old uuid — the one thing that made the old conversation revivable. Now
 *  thread A simply lets the tab go (uuid intact, still in the history, still
 *  revivable) and the promotion pass creates thread B for that tab.
 *
 *  Same effect on the record as unbindThreadsForSession, keyed by thread
 *  rather than by session because the caller is holding a plan, not an event. */
export function unbindThread(threadId: string): void {
  const t = getThreadById(threadId);
  if (!t) return;
  threads = threads.map((x) => (x.id === threadId ? { ...x, sessionId: null } : x));
  launched.delete(threadId);
  booting.delete(threadId);
  prepared.delete(threadId);
  bump();
}

/** Rename (increment E, Decision 4). LOCAL to Switchboard's record: claude's
 *  session is not touched, has no title of its own, and never learns about
 *  this. An empty/whitespace title falls back to the record's DERIVED default
 *  rather than persisting a blank row. Rides the existing persistence (the
 *  workspace blob + the disk mirror), so it survives a restart. */
export function renameThread(threadId: string, title: string, opts: { keepRenameRequest?: boolean } = {}): void {
  const t = getThreadById(threadId);
  if (!t) return;
  const next = title.trim() || derivedThreadTitle(t);
  // A rename answers the request whether or not the title moved — the box
  // that asked for it has done its job (an untouched `New thread` included).
  // Review of c178f2f, #7a: the AUTO-NAME from a page theme is not that box —
  // it keeps a pending rename-on-create request, so the box still opens
  // (now holding the theme's title, which the user can keep or change).
  const hadRequest = renameRequest === threadId && opts.keepRenameRequest !== true;
  if (hadRequest) renameRequest = null;
  if (next === t.title) {
    if (hadRequest) bump();
    return;
  }
  threads = threads.map((x) => (x.id === threadId ? { ...x, title: next } : x));
  bump();
}

/** Archive / unarchive (increment E, Decision 5). Nothing but the flag moves:
 *  the record, its uuid and its tab binding are untouched, which is what makes
 *  archiving reversible and lossless — the exact opposite of delete. */
export function setThreadArchived(threadId: string, archived: boolean): void {
  const t = getThreadById(threadId);
  if (!t || isThreadArchived(t) === archived) return;
  // An archived row is off the rail; a pending title box for it would pop
  // the moment it came back.
  if (archived && renameRequest === threadId) renameRequest = null;
  threads = threads.map((x) => {
    if (x.id !== threadId) return x;
    if (!archived) {
      const { archivedAt: _dropped, ...rest } = x;
      return rest;
    }
    return { ...x, archivedAt: Date.now() };
  });
  bump();
}

// ── Lanes (SWIT-108) ─────────────────────────────────────────────────────────
// Field-level updates on the existing record, like every mutator here. The
// RULES (the name, who may set what, rename collisions) are lanes.ts's; these
// only apply a decision that was already made.

/** The archived-lane records, for the persistence paths. */
export function getLaneRecords(): readonly LaneRecord[] {
  return laneRecords;
}

/** Put a thread in a lane (`lane`) or take it out (null), recording WHO did
 *  it. Taking a thread out BY THE USER leaves `laneSetBy: "user"` behind, so
 *  the agent's page cannot put it back (lanes.laneFromPage); an agent never
 *  clears one. A thread the USER puts in an archived lane restores that lane
 *  (a lane he is adding work to is not "put away"); an AGENT joining one
 *  places the thread and leaves the lane archived — only Eric un-archives
 *  (review of ec319c7, #2). A lane whose last thread left takes its record
 *  with it. */
export function setThreadLane(threadId: string, lane: LaneRef | null, by: "user" | "agent"): void {
  if (!getThreadById(threadId)) return;
  threads = threads.map((x) => {
    if (x.id !== threadId) return x;
    const { lane: _lane, laneProject: _project, laneSetBy: _by, ...rest } = x;
    if (lane) return { ...rest, lane: lane.name, laneProject: lane.project, laneSetBy: by };
    return by === "user" ? { ...rest, laneSetBy: "user" as const } : rest;
  });
  if (lane && by === "user") laneRecords = setLaneArchivedIn(laneRecords, lane, false, Date.now());
  laneRecords = pruneLaneRecords(laneRecords, threads);
  bump();
}

/** Rename a lane — every thread in it follows, and its archive record moves
 *  with it. The caller has already asked lanes.planLaneRename (a clash is
 *  refused there, never here). */
export function renameLaneInStore(lane: LaneRef, to: string): void {
  if (!threads.some((t) => isInLane(t, lane))) return;
  threads = threads.map((t) => (isInLane(t, lane) ? { ...t, lane: to } : t));
  laneRecords = renameLaneRecords(laneRecords, lane, to);
  bump();
}

/** Replace the lane records wholesale — App's 5s pass hands the brief-cache
 *  update here (lanes.nextLaneBriefCaches decided it). No-op on the same
 *  array. */
export function replaceLaneRecords(next: readonly LaneRecord[]): void {
  if (next === laneRecords) return;
  laneRecords = pruneLaneRecords(sanitizeLaneRecords(next), threads);
  bump();
}

/** Archive or restore a lane (hidden from Home and the side menu, listed
 *  under an `Archived` fold). Its threads are untouched. */
export function setLaneArchived(lane: LaneRef, archived: boolean, now: number = Date.now()): void {
  const next = setLaneArchivedIn(laneRecords, lane, archived, now);
  if (next === laneRecords) return;
  laneRecords = next;
  bump();
}

/** Bind a live Switchboard session (tab) to the thread. */
export function bindThreadSession(threadId: string, sessionId: string): void {
  threads = threads.map((t) =>
    t.id === threadId ? { ...t, sessionId, lastActivityAt: Date.now() } : t
  );
  bump();
}

/** Mark the thread's claude process as launched in this app run.
 *
 *  ALSO UNARCHIVES (increment E): a conversation with a live claude process
 *  behind it is by definition not "not now". Every path that reaches here —
 *  an explicit revive from the Archived tab, the promotion pass binding a
 *  rediscovered conversation — is the user putting the thread back in use, and
 *  leaving it archived would hide a RUNNING conversation from the rail, which
 *  is the one thing selectMenuThreads exists to prevent. This is the single
 *  choke point for "claude is behind this row", so it is the only honest place
 *  to put the rule. (Archiving a live thread by hand still works: that is an
 *  explicit act, not a side effect.) */
export function markThreadLaunched(threadId: string): void {
  launched.add(threadId);
  setThreadArchived(threadId, false);
  bump();
}

/** Roll back a launched mark — the launch line write failed, so no claude
 *  process is behind the row after all (it must show revive again). */
export function clearThreadLaunched(threadId: string): void {
  if (!launched.delete(threadId)) return;
  bump();
}

/** Record the page-tool prep outcome for a launch (SWIT-65). The launch path
 *  calls this at EVERY spawn — success and failure both — so the entry always
 *  describes the claude currently behind the row, never a previous one. */
export function setThreadPrepared(threadId: string, state: ThreadPrepared): void {
  prepared.set(threadId, state);
  bump();
}

/** The prep record for one thread (SWIT-113's health pass reads it). */
export function threadPrepared(threadId: string): ThreadPrepared | undefined {
  return prepared.get(threadId);
}

/** The promotion pass found a conversation it did not launch — prep never ran
 *  for it. Only fills a MISSING entry: the exit/unbind paths clear the map, so
 *  an entry that survives to here was written by OUR launch of this very
 *  claude (idempotent re-detection of the same uuid) and is the truer record. */
export function noteThreadPreparedOutside(threadId: string): void {
  if (prepared.has(threadId)) return;
  prepared.set(threadId, { prepared: false, reason: OUTSIDE_SWITCHBOARD_REASON });
  bump();
}

// ── Revive re-entrancy gate ──────────────────────────────────────────────────
// handleReviveThread awaits session creation before it can bind/mark the
// thread, so a second click in that window would see sessionId=null and
// revive AGAIN — two shells resuming one conversation. This gate is
// SYNCHRONOUS: taken at revive entry before the first await, released on
// completion/failure.

const reviveInFlight = new Set<string>();

/** Take the revive gate for a thread. Returns false (bail) when a revive for
 *  it is already in flight. */
export function tryBeginRevive(threadId: string): boolean {
  if (reviveInFlight.has(threadId)) return false;
  reviveInFlight.add(threadId);
  return true;
}

export function endRevive(threadId: string): void {
  reviveInFlight.delete(threadId);
}

/** Flip chatStarted — the first real user turn happened; from now on revive
 *  uses `--resume`. Field-level update on the existing record (never a bulk
 *  record replace — see the Ky-bug note at the top). */
export function markChatStarted(threadId: string): void {
  threads = threads.map((t) =>
    t.id === threadId && !t.chatStarted
      ? { ...t, chatStarted: true, lastActivityAt: Date.now() }
      : t
  );
  bump();
}

export function setThreadBooting(threadId: string, on: boolean): void {
  const had = booting.has(threadId);
  if (on === had) return;
  if (on) booting.add(threadId);
  else booting.delete(threadId);
  bump();
}

/** The bound session's PTY exited: the thread stays, keeps its tab binding
 *  (the exit tail is still readable there), but is no longer live — the side
 *  menu shows the revive chip. */
export function markThreadSessionExited(sessionId: string): void {
  const t = findThreadBySessionId(sessionId);
  if (!t) return;
  launched.delete(t.id);
  booting.delete(t.id);
  // The process the prep record described is gone; the next launch (any
  // path) records a fresh outcome. Clearing here is also what makes
  // noteThreadPreparedOutside's fill-if-missing guard correct.
  prepared.delete(t.id);
  bump();
}

/** The session was destroyed (tab closed): kill the binding but NOT the
 *  thread — it becomes dead/revivable. */
export function unbindThreadsForSession(sessionId: string): void {
  const t = findThreadBySessionId(sessionId);
  if (!t) return;
  threads = threads.map((x) =>
    x.sessionId === sessionId ? { ...x, sessionId: null } : x
  );
  launched.delete(t.id);
  booting.delete(t.id);
  prepared.delete(t.id);
  bump();
}

/** Explicit thread delete (the row menu's Delete, behind its dialog): removes
 *  the RECORD. The bound session, if any, lives on as a plain tab — a record
 *  and a shell are different things. claude's transcript on disk is untouched
 *  too; what is lost is Switchboard's knowledge of its uuid. */
export function deleteThread(threadId: string): void {
  threads = threads.filter((t) => t.id !== threadId);
  // SWIT-108: the last thread of an archived lane takes the record with it.
  laneRecords = pruneLaneRecords(laneRecords, threads);
  launched.delete(threadId);
  booting.delete(threadId);
  prepared.delete(threadId);
  if (renameRequest === threadId) renameRequest = null;
  bump();
}

/** App publishes session statuses + the active session so thread rows can
 *  show live status dots (statusConfig colors — the only color allowed in the
 *  side menu) and the active-row highlight. Shallow-compared to avoid
 *  notify loops on unrelated renders. */
export function publishSessionStatuses(
  statuses: Record<string, AgentStatus>,
  activeId: string | null
): void {
  const prev = sessionStatuses;
  const prevKeys = Object.keys(prev);
  const nextKeys = Object.keys(statuses);
  const same =
    activeId === activeSessionId &&
    prevKeys.length === nextKeys.length &&
    nextKeys.every((k) => prev[k] === statuses[k]);
  if (same) return;
  sessionStatuses = statuses;
  activeSessionId = activeId;
  bump();
}

/** App publishes its TAB sessions (panel-owned already filtered) so the menu
 *  can derive the `shells` group (SWIT-46). Same skip-if-unchanged shape as
 *  publishSessionStatuses — the effect fires on every session render tick. */
export function publishMenuSessions(sessions: readonly MenuSession[]): void {
  const prev = menuSessions;
  const same =
    prev.length === sessions.length &&
    sessions.every((s, i) => {
      const p = prev[i];
      return (
        p.id === s.id && p.name === s.name && p.workingDir === s.workingDir && p.status === s.status
      );
    });
  if (same) return;
  menuSessions = sessions;
  bump();
}

/** Unread cross-thread posts per thread (`↓ N` chip). Nothing calls this
 *  until SWIT-52 delivers posts; until then the record stays empty and no
 *  chip renders. */
export function publishThreadUnread(counts: Record<string, number>): void {
  unreadPosts = counts;
  bump();
}

/** Open page questions + decided-but-unsent answers per thread (SWIT-69;
 *  SWIT-77 review fix): the rail row's dim `· N` marker and its worded
 *  tooltip. Published together by App's 5s page pass beside the unread
 *  counts — both come from the same two files on the same tick. */
export function publishThreadQuestions(
  open: Record<string, number>,
  unsent: Record<string, number>,
  requests: Record<string, number> = {},
  items: Record<string, number> = {}
): void {
  openQuestions = open;
  unsentDecisions = unsent;
  pendingRequests = requests;
  waitingItems = items;
  bump();
}

// ── Actions bridge ───────────────────────────────────────────────────────────
// App owns session creation/revival; ThreadsSection renders deep inside
// SideMenu. Rather than threading callbacks through SideMenu's props, App
// registers its handlers here (same module-singleton pattern as
// TerminalPane's sessionCallbacks map).

export type ThreadActions = {
  /** Row click on a live thread: show its session tab. */
  openThread: (threadId: string) => void;
  /** Revive chip / dead-row click: spawn + type the launch line. */
  reviveThread: (threadId: string) => void;
  /** Open the repo-picker CREATE DIALOG (NewThreadDialog). No rail row
   *  calls it since SWIT-56 (the header `+` creates directly); kept
   *  registered — the dialog stays built and reachable. */
  newThread: () => void;
  /** The band header's `+` (SWIT-56; a CHOOSER since 0.5.2): create a thread
   *  NOW — titled NEW_THREAD_TITLE, opened, title into inline rename. No
   *  target (or `default`) = the old blind rule (active thread's repo →
   *  last-used repo → the tab's cwd); `repo` = the chosen row; `quick` = the
   *  no-repo row (the tab's cwd, else home). */
  createThreadNow: (target?: ThreadCreateTarget) => void;
  /** SWIT-64, the backlog row's `open in thread`: the createThreadNow path
   *  with the item's project resolved to its repo dir, titled from the item
   *  text, the item as spawn context, and a `thread` link recorded on the
   *  item. No dialog, no question. */
  openBacklogItemInThread: (itemId: string) => void;
  /** The header's `no page — plain shell` chip (SWIT-65): re-run
   *  prepare_thread_launch and, on success, restart the thread's claude
   *  through the revive path (a live session confirms first — the restart
   *  resumes via --resume, but it is still a restart). On another prep
   *  failure the chip stays and its reason updates. */
  relaunchWithPageTools: (threadId: string) => void;
  /** Row menu → Delete, behind the ConfirmDialog. There is no unconfirmed
   *  delete action any more (increment E, Decision 3): the record is the only
   *  route back to a conversation, on BOTH surfaces, so the bare `×` that used
   *  to delete a side-menu row on one click is gone with it. */
  confirmDeleteThread: (threadId: string) => void;
  /** Row menu → Rename, or a double-click on the row. Persists. */
  renameThread: (threadId: string, title: string) => void;
  /** Row menu → Archive / Unarchive. Reversible and lossless; never presented
   *  as deleting. */
  setThreadArchived: (threadId: string, archived: boolean) => void;
  /** The composer's `@thread …` form (SWIT-52): resolve + deliver a post from
   *  the given SESSION's thread (null = no source thread; still allowed —
   *  Eric posting from a plain shell). Resolves to a confirmation sentence;
   *  rejects with a human-readable reason the composer prints as-is. */
  postToThread: (fromSessionId: string | null, targetQuery: string, body: string) => Promise<string>;
  /** Row menu → `lane…` (SWIT-108): put the thread in the lane `name` of
   *  ITS project (an existing lane's spelling is taken), or take it out
   *  (null). The user's act — `laneSetBy: "user"`. Works on live, dead and
   *  archived threads alike. Returns the refusal reason (a bad name, no
   *  project), or null when it was applied. */
  setThreadLane: (threadId: string, name: string | null) => string | null;
  /** The lane page's `+ Thread in this lane`: the createThreadNow path in
   *  the lane's project repo, with the lane set BEFORE the launch. Resolves
   *  to why nothing was started (the lane page prints it), or null. */
  createThreadInLane: (lane: LaneRef) => Promise<string | null>;
  /** The lane page's rename — every thread follows; a name another lane in
   *  the project has is refused. Returns the reason, or null. */
  renameLane: (lane: LaneRef, to: string) => string | null;
  /** The lane page's archive / restore. */
  setLaneArchived: (lane: LaneRef, archived: boolean) => void;
};

let threadActions: ThreadActions | null = null;

export function registerThreadActions(actions: ThreadActions | null): void {
  threadActions = actions;
}

export function getThreadActions(): ThreadActions | null {
  return threadActions;
}

/** Test-only: reset the store to a blank state. */
// ── Open title editors (review of c178f2f, #7b) ──────────────────────────────
// Every inline title box registers while it is mounted — keyed by THREAD id
// (the rail's / history's ThreadTitleEditor) or by SESSION id (the
// breadcrumb's tab-name box) — so the auto-name from a page theme can stand
// down while one is open. Runtime-only; a count per key (two boxes on one
// thread, e.g. the rail and the history screen, each unregister alone).
const openTitleEditors = new Map<string, number>();

/** A title box on `key` (thread or session id) mounted (`open`) or went away. */
export function noteTitleEditor(key: string, open: boolean): void {
  if (key.length === 0) return;
  const n = (openTitleEditors.get(key) ?? 0) + (open ? 1 : -1);
  if (n > 0) openTitleEditors.set(key, n);
  else openTitleEditors.delete(key);
}

/** Is a title box open on any of these keys (a thread id, its session id)? */
export function isTitleEditorOpen(...keys: (string | null | undefined)[]): boolean {
  return keys.some((k) => typeof k === "string" && k.length > 0 && openTitleEditors.has(k));
}

export function __resetThreadStoreForTests(): void {
  openTitleEditors.clear();
  threads = [];
  laneRecords = [];
  launched.clear();
  booting.clear();
  prepared.clear();
  reviveInFlight.clear();
  sessionStatuses = {};
  activeSessionId = null;
  menuSessions = [];
  unreadPosts = {};
  openQuestions = {};
  unsentDecisions = {};
  pendingRequests = {};
  waitingItems = {};
  renameRequest = null;
  cachedView = null;
  threadActions = null;
  listeners.clear();
}
