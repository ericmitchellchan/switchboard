// THE PAGE — a thread's one living
// page, rendered from pageStore's merge. Ky's thread panel is the reference,
// in Ky's order: the thread's name with a "…" menu, ONE status line with a dot
// (`pageStatusLine`: whose move it is), the newest turn under it, an optional
// `start here →` line (the turn's reviewFirst address); then Do (the items only
// the reader can do) · Decide (every open question, one send) · Jobs while one
// runs (components/JobsBlock) · Artifacts; then Notes and History, closed
// until opened and remembered per thread, holding Where things stand (the
// agent's standing brief — goal, then Established / Dead / Live lead / Waiting
// on you) · What I'm doing · Findings (the agent's ledger: verdict pill ·
// claim · n · report · age) · Decided · History (the turns) · Done · Dropped.
// What needs the reader comes first, and the rest is put away until asked for
// (Ky's rule, and Eric's, verbatim). An empty section says "Nothing yet."
//
// `PageView` owns the hooks and the stores; `PageSheet` draws the page from
// props alone, so a test can render it.
//
// DECISIONS ARE A BATCH (SWIT-77, Ky's DecisionsArtifact + decisionsStore):
// Decide is the answering surface — every open question and every
// decided-but-unsent one, NUMBERED oldest first, each the question in bold over
// one glass card per option (the recommended one carries its reason), then
// `Type another answer` that SAVES ON BLUR (Enter too; the
// block's own buttons keep focus on mousedown so a click never blurs the
// box). Picking or typing SAVES to answers.json through the same
// `answerQuestion` bridge Home uses — nothing reaches the agent yet. A
// decided card folds to one line (`N · question → answer · not sent yet ·
// Change` — the amber word is Ky's). Under
// the list: the `Add anything else` box (its text rides the message as ONE
// optional trailing `Note:` line), a preview box printing the exact wire text,
// and ONE `Send Answer` / `Send N Answers` with a hint beside it that sends `decisionsMessage` through
// submitToThread (the 0.10.0 live-thread seam — the host composes it, gated by
// batchSendTarget — `thread not live` when it is not) and, on success,
// stamps the answers sent (markThreadAnswersSent — and if Rust stamped FEWER
// than were sent, the line says `sent, but N of M not marked sent` and
// nothing is marked sent locally; the files decide which rows leave). The
// batch's `convention` answers ride the submit, so App appends them to
// conventions.md at SEND, once per question. A failed send is one line
// beside the button and the answers stay unsent. An OPTIMISTIC OVERLAY
// (`local` saves, `sentIds`) bridges the ≤2.5s until the poll shows the
// files; the files win the moment they catch up.
//
// DO IS THE READER'S OWN ITEMS (Ky's PlanPanel): one card each — the item,
// whose it is, and an `Open` button when its words name something that opens.
// The app never writes an item's state, so a card has no Done; the agent marks
// it. Requests from other threads sit at the top of What I'm doing. Home keeps
// a Needs You block — Home is the roll-up, the page is the page.
//
// TYPOGRAPHY = KY'S PLAN PANEL (2026-09-09, `ky/plan/PlanPanel.tsx`; Eric:
// "it's this weird gray, everything's monotone, and there are no real
// sections. I really just want to copy the Ky platform"): the thread TITLE
// 17px semibold at the top, the theme line under it, `next →` in the accent;
// every section is an H2 — 14px semibold with a hairline under it, the count
// 10px faint beside it, the section that needs you (Open questions) in
// amber; rows are 12.5px `--text-primary` with a hairline under each (a
// list, not a wall); the owner column, states and stamps are 10px mono
// faint; the NEW dot and every link are the accent; the one primary button
// is the accent fill. SWIT-68's all-11px grey voice is retired here. THE
// PAGE IS SANS (`--font-ui`, IBM Plex Sans): titles, rows, turn lines,
// questions, the input and the button, and now the labels, counts and stamps
// too; only an address and the wire text stay MONO.
//
// WORDS, NOT GLYPHS (SWIT-69): items are CHECKBOXES (`☐`/`☑` in our tokens)
// with a one-word status where not obvious (`waiting`, `in progress`) and the
// owner right-aligned dim; the blue `⟳` and every colored item dot are gone.
// No `?` glyph anywhere. An item waiting on the user appears ONCE, under
// Needs you (pageStore.mergePage owns that split).
//
// THE TAB BUDGET (SWIT-69): Evidence also lists the thread's VIEW SPECS as
// `view:<id>` rows (evidenceModel.mergeViewEvidence — label = the view
// title), each opening the view in the ONE preview slot beside the thread, so
// every view stays reachable while the strip stays `✦ page + preview + pins`.
//
// PLAIN LANGUAGE ONLY: the page never renders markdown from the agent — every
// line is text. The shapes are enforced upstream (the MCP server validates,
// pageStore parses tolerantly); this component only draws.
//
// The NEW-SINCE-YOU-LOOKED stamp: after the page has been on screen for
// SEEN_DWELL_MS the stamp advances; anything dated after the PREVIOUS stamp
// carries a dot until then. A first visit marks nothing.
//
// EVIDENCE IS A HISTORY (SWIT-66): the section renders kind-group chips with
// counts (`recent` default) over rows merged from the agent's page.json AND
// the scrollback scan (evidenceScan, union) — an agent row wins an address
// collision, a doc/file row that resolves opens beside the thread.
//
// THE CORRECTABLE RECORD (SWIT-78, Ky's CC-703/704): every evidence row (bar
// the synthesized `decision:` rows) carries a hover/focus-only `×` at its
// right end — `Take this row off the page`. The click writes the address to
// the thread's retracted.json (Rust, the app's file) and asks the poll to
// re-read NOW; the row disappears because the MERGE hides it
// (pageStore.applyRetractions), never because of local hide state — the only
// component state is which address's write is in flight: EVERY `×` is
// disabled while one write runs (the retractions share one tmp file), but
// only the in-flight row's `×` dims (`data-retracting`), and focus moves to a
// neighbouring row's `×` before the row leaves so a keyboard retraction does
// not land on `body`. Scanned rows are hidden by address alone
// (`isRetracted(address, null, …)`); an agent row comes back if the agent
// re-posts it with a newer stamp (a later SECOND); a `decision:` row is never
// hidden — `isRetracted` ignores the prefix and Rust refuses to write it.
// Items the agent
// DROPPED (itemOp drop — never the right row) sit under a collapsed
// `Dropped N` disclosure below Done, excluded from every count.

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { CSSProperties, FocusEvent, ReactNode, RefObject } from "react";
import {
  usePage,
  loadPageSeen,
  loadNotesSeen,
  markPageSeenDwell,
  notesHaveNew,
  isNewSince,
  loadNotesOpen,
  saveNotesOpen,
  pageStatusLine,
  pageStatusTone,
  splitOpenItems,
  SEEN_DWELL_MS,
  orderedOptions,
  PAGE_POLL_MS,
  answerErrorNote,
  sendErrorNote,
  partialSentNote,
  conventionEntries,
  decisionsMessage,
  decisionsFooter,
  getDecideNote,
  setDecideNote,
  recommendation,
  isWaitingOnUser,
  isRetracted,
  applyRetractions,
  isOpenItem,
  DECISION_ADDRESS_PREFIX,
  briefSections,
  questionAddress,
  dismissErrorNote,
  subscribePageFocus,
  pageFocusNonce,
  takePageFocus,
  peekPageFocus,
  neighbourAfterDismiss,
} from "../../lib/pageStore";
import { nextThingFor, openableAddressIn, resolveOpenable } from "../../lib/nextThing";
import type { AnswerNote, DismissedQuestion, InboxPost, PageAnswer, PageBrief, PageEvidence, PageItem, PageQuestion, RenderedPage, SettledQuestion } from "../../lib/pageStore";
import { Button } from "../Buttons";
import { Icon } from "../icons";
import { PanelMenu, type PanelMenuItem } from "../PanelMenu";
import { T } from "../../lib/typeScale";
import { answerQuestion, openArtifact, openInPanel, getActiveTabSession, submitToThread } from "../../lib/panelStore";
import type { OpenableArtifact } from "../../lib/panelStore";
import { batchSendTarget, BATCH_NOT_LIVE, type BatchSendTarget } from "../../lib/viewNotes";
import { derivedThreadTitle, useThreadsView } from "../../lib/threadStore";
import type { Thread } from "../../types";
import {
  evidenceKindOf,
  groupEvidence,
  latchViewKey,
  mergeScannedEvidence,
  mergeViewEvidence,
  viewAnchorOfAddress,
  projectViewOfAddress,
} from "../../lib/evidenceModel";
import { requestReportAnchor } from "../../lib/reportStore";
import { viewOwnerKey } from "../../lib/viewStore";
import type { EvidenceGroup, EvidenceGroupId, ThreadViewRow } from "../../lib/evidenceModel";
import { useScannedEvidence } from "../../lib/evidenceScan";
import { getCachedDocList, noteKbMiss, refreshDocList, resolveWithFreshKbDocs, subscribeDocList } from "../../lib/kb";
import { explorerProjects, listThreadViews, markThreadAnswersSent, readThreadView, removeThreadFinding, retractThreadEvidence } from "../../lib/ipc";
import { projectPlaceForDir } from "../../lib/explorer";
import { getThreads } from "../../lib/threadStore";
import { parseViewSpec } from "../../lib/viewStore";
import { OptionRow } from "./OptionRow";
import { PageJobsBlock } from "../JobsBlock";
import { log } from "../../lib/logger";
import { itemPill, titleCase, verdictTone } from "../../lib/statusPill";
import { Age, ARTIFACT_GRID, ColumnHeads, FINDING_GRID, Fold, PageBlock, StatusPill, TODO_GRID, TURN_GRID, TypeTabs } from "./PageBlock";

// mono: page addresses and the wire text, which are literal values
const MONO = "var(--font-mono)";
/** The interface face: titles, rows, labels, counts and stamps. */
const READING = "var(--font-ui)";

/** Ky's NewDot: the accent, the one place green means "moved since you
 *  last looked". */
const NEW_DOT: CSSProperties = {
  display: "inline-block",
  width: 6,
  height: 6,
  borderRadius: "50%",
  background: "var(--accent)",
  flex: "none",
};

/** Ky's row: a hairline under each (`py-2 border-b`), baseline-aligned. */
const DENSE_ROW: CSSProperties = {
  display: "flex",
  gap: 8,
  alignItems: "baseline",
  padding: "6px 0",
  borderBottom: "1px solid var(--border)",
};

/** Ky's checkbox on an item row (`w-3 h-3 rounded-[3px] border`): an empty
 *  bordered square, filled with a ✓ when done. */
function checkboxStyle(done: boolean): CSSProperties {
  return {
    flex: "none",
    width: 12,
    height: 12,
    marginTop: 3,
    borderRadius: 3,
    border: "1px solid var(--text-primary)",
    background: done ? "var(--text-primary)" : "transparent",
    color: "var(--bg-primary)",
    fontSize: 9,
    lineHeight: "10px",
    textAlign: "center",
  };
}

/** The Decide boxes (Ky's `rounded-panel` input): the deepest ground, a
 *  hairline, radius 10 like the cards above them. */
const FIELD: CSSProperties = {
  width: "100%",
  maxWidth: "none",
  background: "var(--bg-secondary)",
  border: "1px solid var(--sheet-border)",
  borderRadius: 10,
  color: "var(--text-primary)",
  ...T.bodySm,
  padding: "8px 13px",
  outline: "none",
};

/** Owner column reads claude · you · team (Ky's OWNER_LABEL, 2026-08-31). */
const OWNER_LABEL: Record<PageItem["owner"], string> = { agent: "claude", user: "you", team: "team" };

/** SWIT-78 (Ky's CC-705 `not sent yet`): a decided-but-unsent answer says so
 *  in amber — the one colour on the page, reserved for what still needs you.
 *  Every answer still in the batch is unsent by construction (a sent one
 *  leaves it), so the word rides the decided card and its folded row. */
const UNSENT_WORD = "not sent yet";
const UNSENT_TITLE = "decided in the panel; the agent hears it when you send";
const UNSENT: CSSProperties = {
  ...T.caption,
  flex: "none",
  color: "var(--tone-amber)",
};

/** The batch's number column. */
const NUM: CSSProperties = {
  ...T.caption,
  flex: "none",
  width: 16,
  color: "var(--text-dim)",
};
/** Everything under a card's first line indents past the number column. */
const CARD_INDENT = 22;

/** The page's heading is the thread's own name, so a renamed or auto-named
 *  thread reads the same here as in the side menu. The repo-and-date form is
 *  only the fallback for a record whose title is blank. Null with no thread. */
export function pageTitleFor(thread: Thread | undefined): string | null {
  if (!thread) return null;
  return thread.title.trim().length > 0 ? thread.title : derivedThreadTitle(thread);
}

export function PageView({ threadId, active }: { threadId: string; active: boolean }) {
  const { page, revision, refresh } = usePage(threadId, active);
  // Ky's page opens on the THREAD TITLE (17px) — the page is the thread.
  const threadsView = useThreadsView();
  const threadTitle = useMemo(
    () => pageTitleFor(threadsView.threads.find((t) => t.id === threadId)),
    [threadsView.threads, threadId]
  );
  // The stamp AGAINST WHICH dots are judged — loaded once per thread visit
  // and held while the page is open, so the dots don't vanish the instant the
  // dwell timer advances the stored stamp.
  const [seenAt, setSeenAt] = useState<number | null>(() => loadPageSeen(threadId));
  // What Notes and History holds is judged against its own stamp, which only
  // advances while that section is open.
  const [notesSeenAt, setNotesSeenAt] = useState<number | null>(() => loadNotesSeen(threadId));

  useEffect(() => {
    setSeenAt(loadPageSeen(threadId));
    setNotesSeenAt(loadNotesSeen(threadId));
  }, [threadId]);

  // SWIT-69 (the tab budget's ledger half): the thread's view SPECS, one row
  // each under Evidence, so a view that lost the preview slot is one click
  // away. Polled at the page cadence while active; re-read only when the id
  // list changes (a title changed by `view update` catches up when any id
  // does — the row is a pointer, not the view).
  const [threadViews, setThreadViews] = useState<ThreadViewRow[]>([]);
  const viewIdsRef = useRef<string | null>(null);
  useEffect(() => {
    viewIdsRef.current = null;
    setThreadViews([]);
  }, [threadId]);
  useEffect(() => {
    if (!active || threadId.length === 0) return;
    let cancelled = false;
    const tick = async () => {
      try {
        const ids = await listThreadViews(threadId);
        if (cancelled) return;
        const key = ids.join("\n");
        if (key === viewIdsRef.current) return;
        const rows: ThreadViewRow[] = [];
        const okIds: string[] = [];
        for (const id of ids) {
          try {
            const { spec } = parseViewSpec(await readThreadView(threadId, id));
            if (spec) {
              rows.push({ id, title: spec.title, builtAt: spec.builtAt });
              okIds.push(id);
            }
          } catch {
            // an unreadable spec drops alone — and is NOT latched (below)
          }
        }
        if (cancelled) return;
        // Latch only what actually read (evidenceModel.latchViewKey): a spec
        // caught mid-write keeps the keys unequal, so the next tick retries
        // it instead of dropping the row until the id list happens to change.
        viewIdsRef.current = latchViewKey(ids, okIds);
        setThreadViews(rows);
      } catch {
        // a failed listing is a quiet tick
      }
    };
    void tick();
    const id = window.setInterval(() => void tick(), PAGE_POLL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [threadId, active]);

  // SWIT-66: Evidence as a thread HISTORY — the agent's rows UNIONED with the
  // scrollback scan, merged at RENDER time (an agent-posted row wins an
  // address collision; page.json is never written by the app — the same
  // one-writer pattern as the synthesized `decision:` rows), then folded into
  // fixed kind groups the chips below the band header switch between.
  // SWIT-69 adds the view rows through the same union. SWIT-78: the
  // retractions fold out of the whole union — the merge already hid the
  // agent's rows; scanned rows go by ADDRESS alone (a sighting in the buffer
  // is not the agent re-posting, so the scan's seen-set can never resurrect
  // one), and a view row comes back only with a newer build, like an agent row.
  const scanned = useScannedEvidence(threadId);
  const retracted = page.retractedEvidence;
  const evidence = useMemo(() => {
    const scannedVisible = scanned.filter((s) => !isRetracted(s.address, null, retracted));
    return applyRetractions(mergeViewEvidence(mergeScannedEvidence(page.evidence, scannedVisible), threadViews), retracted);
  }, [page.evidence, scanned, threadViews, retracted]);
  // The one address whose retraction write is in flight — NOT a hidden set:
  // the row leaves when the merged files say so.
  const [retracting, setRetracting] = useState<string | null>(null);
  const retract = useCallback(
    async (address: string, row: HTMLElement | null) => {
      setRetracting(address);
      try {
        await retractThreadEvidence(threadId, address);
        // The row is about to unmount with the focused `×` inside it — hand
        // focus to a neighbour's `×` first (keyboard: the next row's `×`
        // shows through `:focus-visible`; mouse: nothing visible changes).
        const neighbour = (row?.nextElementSibling ?? row?.previousElementSibling)?.querySelector<HTMLElement>(".page-evidence-x");
        neighbour?.focus();
        refresh();
      } catch (err) {
        log.warn(`Could not take ${address} off the page: ${err}`);
      } finally {
        setRetracting(null);
      }
    },
    [threadId, refresh]
  );
  // SWIT-114: a finding the USER filed (`→ finding` on a report) comes off
  // through the app's own file (findings.json) — the agent's rows are the
  // agent's to drop (op finding, findingOp drop). Same in-flight slot as the
  // evidence `×`; the row leaves when the re-read says so.
  const removeUserFinding = useCallback(
    async (id: string) => {
      setRetracting(`finding:${id}`);
      try {
        await removeThreadFinding(threadId, id);
        refresh();
      } catch (err) {
        log.warn(`Could not take finding ${id} off the page: ${err}`);
      } finally {
        setRetracting(null);
      }
    },
    [threadId, refresh]
  );
  // SWIT-105: `not needed` on an open question — the SAME app write as the
  // evidence `×` (retracted.json, under `question:<id>`), the same in-flight
  // state (the retractions share one tmp file, so one write at a time across
  // both controls), and the same rule for leaving: the card goes when the
  // merged files say so (`refresh`), never from local hide state. A failed
  // write rejects — the block prints it beside Send.
  const dismissQuestion = useCallback(
    async (questionId: string) => {
      const address = questionAddress(questionId);
      setRetracting(address);
      try {
        await retractThreadEvidence(threadId, address);
        refresh();
      } finally {
        setRetracting(null);
      }
    },
    [threadId, refresh]
  );
  const groups = useMemo(() => groupEvidence(evidence), [evidence]);
  const [groupId, setGroupId] = useState<EvidenceGroupId>("recent");
  useEffect(() => setGroupId("recent"), [threadId]);
  const activeGroup = groups.find((g) => g.id === groupId) ?? groups[0] ?? null;

  // The doc/file link rule's context: the REAL KB doc list (a KB row must
  // exist to link) and the thread's place in its project (a repo path
  // resolves syntactically against it — nextThing.resolveOpenable).
  // SWIT-101: the list is SUBSCRIBED, not seeded once — a doc created after it
  // loaded missed forever and opened as a missing repo file. Every resolve
  // below reports a miss to `noteKbMiss` (one coalesced kb_list per NEW
  // address, remembered), and whoever refreshes the list — this page, the
  // turn-end hook, an agent `show` — re-renders it here.
  const kbDocs: readonly string[] | null = useSyncExternalStore(subscribeDocList, getCachedDocList);
  // ONE resolver (review of 49ebb20, #7): the thread's PLACE in its project —
  // the key AND the prefix that re-bases a path written relative to the
  // thread's working directory onto the project root (a thread in a
  // subdirectory, a multi-repo project) — the same `projectPlaceForDir` the
  // agent's `show` and the turn-end hook use, so an address opens the same
  // file from every surface.
  const [place, setPlace] = useState<{ key: string; prefix: string } | null>(null);
  useEffect(() => {
    if (getCachedDocList() !== null) return;
    refreshDocList().catch(() => {});
  }, []);
  useEffect(() => {
    let cancelled = false;
    setPlace(null);
    const dir = getThreads().find((t) => t.id === threadId)?.workingDir;
    if (!dir) return;
    explorerProjects()
      .then((projects) => {
        if (!cancelled) setPlace(projectPlaceForDir(projects, dir));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [threadId]);
  const resolveCtx = useMemo(
    () => ({
      threadId,
      kbDocs,
      projectKey: place?.key ?? null,
      pathPrefix: place?.prefix ?? "",
      onKbMiss: noteKbMiss,
    }),
    [threadId, kbDocs, place]
  );
  const linkTarget = (address: string): OpenableArtifact | null => resolveOpenable(address, resolveCtx);
  // The CLICK re-asks (SWIT-101): a row that fell back to a repo file may
  // name a KB doc written after its one remembered miss — a one-shot open
  // refreshes the list once and resolves again before anything opens.
  const lateTarget = (address: string): Promise<OpenableArtifact | null> =>
    resolveWithFreshKbDocs((docs, onKbMiss) => resolveOpenable(address, { ...resolveCtx, kbDocs: docs, onKbMiss }));
  // A `view:` address opens the view artifact in the ONE preview slot beside
  // this thread (SWIT-69) — a view has no full-width screen, so no modifier.
  const openViewAddress = useCallback(
    (viewId: string) => {
      const host = getActiveTabSession();
      if (host) openInPanel(host, { kind: "view", threadId, viewId }, { preview: true });
    },
    [threadId]
  );

  // Notes and History is closed until opened, and remembered per thread.
  const [notesOpen, setNotesOpen] = useState(() => loadNotesOpen(threadId));
  useEffect(() => {
    setNotesOpen(loadNotesOpen(threadId));
  }, [threadId]);

  // Dwell: after SEEN_DWELL_MS on screen the stored stamp advances (a glance
  // while switching threads clears nothing). The in-memory `seenAt` keeps its
  // old value so the dots stay judgeable until the next visit. Notes and
  // History is stamped only while it is open: its dots are not consumed by a
  // page that never showed them.
  useEffect(() => {
    if (!active || threadId.length === 0) return;
    const id = window.setTimeout(() => markPageSeenDwell(threadId, notesOpen), SEEN_DWELL_MS);
    return () => window.clearTimeout(id);
  }, [threadId, active, revision, notesOpen]);

  // THE NEXT THING (SWIT-79, Ky's CC-710): the ONE line under the summary —
  // `start here → <address>` (the agent's reviewFirst, when it named one) /
  // `next → answer 2 questions` / `next → <address> · <item>` — from the
  // same pure rule the turn-end hook reads (lib/nextThing), so the page and
  // the hook cannot disagree about WHAT is next; a click here opens it
  // focused where the hook opens it behind.
  const nextThing = useMemo(
    () => nextThingFor(page, resolveCtx),
    [page, resolveCtx]
  );
  const rootRef = useRef<HTMLDivElement | null>(null);
  const scrollToBlock = useCallback((block: string) => {
    const el = rootRef.current?.querySelector<HTMLElement>(`[data-page-block="${block}"]`);
    el?.scrollIntoView({ block: "start", behavior: "smooth" });
  }, []);
  // A focus REQUEST raised by the turn-end hook (pageStore.requestPageFocus)
  // — taken here, once, by the page that shows this thread; observable, so a
  // page already on screen scrolls now. PEEK BEFORE TAKE: a page that was not
  // the active tab mounts empty (revision 0, no blocks yet), and taking the
  // request then would consume it with nothing to scroll to — so the request
  // is taken only once the block exists; the `revision` dep re-runs this when
  // the page loads.
  const focusNonce = useSyncExternalStore(subscribePageFocus, pageFocusNonce);
  useEffect(() => {
    const pending = peekPageFocus(threadId);
    if (pending === null) return;
    const el = rootRef.current?.querySelector<HTMLElement>(`[data-page-block="${pending}"]`);
    if (!el) return;
    if (takePageFocus(threadId) === pending) scrollToBlock(pending);
  }, [focusNonce, threadId, revision, scrollToBlock]);

  const toggleNotes = useCallback(() => {
    setNotesOpen(!notesOpen);
    saveNotesOpen(threadId, !notesOpen);
  }, [notesOpen, threadId]);

  // Where the decisions batch would go: this thread, launched and live — read
  // from the published view so the button reads `thread not live` the moment
  // the claude exits. App re-applies the same rule on send (its session list
  // is the ground truth).
  const batchTarget = useMemo(() => {
    const thread = threadsView.threads.find((t) => t.id === threadId);
    const status = thread?.sessionId ? threadsView.sessionStatuses[thread.sessionId] : undefined;
    return batchSendTarget(thread, threadsView.launched.has(threadId), status !== undefined && status !== "exited");
  }, [threadsView, threadId]);

  if (page.isEmpty && evidence.length === 0) return <NoPanelYet />;

  // SWIT-95 (Ky's LedgerPanel refColor): an address's colour reads off its
  // KIND, not off whether it happens to be the page's own "next" line — a
  // ticket key is blue, a doc/KB path is violet, everything else (a PR, a
  // surface, a view, an unresolved path) is plain secondary text.
  const addressColor = (address: string): string => {
    const kind = evidenceKindOf(address);
    if (kind === "ticket") return "var(--tone-blue)";
    if (kind === "doc") return "var(--tone-violet)";
    return "var(--text-secondary)";
  };

  const renderAddress = (address: string, opts: { accent?: boolean; fontSize?: number; resolveAs?: string | null } = {}) => {
    const { accent = false, fontSize } = opts;
    // `resolveAs`: the token INSIDE the printed text that resolved (the
    // `start here →` line prints the turn's reviewFirst verbatim, and a click
    // must re-resolve the token nextThingFor found in it, not the whole
    // string — review of 49ebb20, nit).
    const key = opts.resolveAs ?? address;
    const color = accent ? "var(--accent)" : addressColor(key);
    // SWIT-73: `view:<id>#h:<slug>` names a heading INSIDE a report — the
    // anchor rides reportStore's one-shot; the open is the ordinary view
    // open. A malformed fragment made the whole address plain upstream.
    // SWIT-107: `view:<project>/<id>[#h:<slug>]` — a report the PROJECT owns;
    // it opens beside this thread (or full width with Ctrl) with no thread
    // behind it, its heading riding the same one-shot under the project key.
    const projectViewHit = projectViewOfAddress(key);
    if (projectViewHit !== null) {
      return (
        <AddressButton
          text={address}
          title="open this project report beside the thread (Ctrl: full width)"
          accent={accent}
          color={color}
          fontSize={fontSize}
          onOpen={(modifier) => {
            const artifact = { kind: "view" as const, project: projectViewHit.project, viewId: projectViewHit.viewId };
            if (projectViewHit.anchor) requestReportAnchor(viewOwnerKey(artifact), artifact.viewId, projectViewHit.anchor);
            openArtifact(artifact, { modifier });
          }}
        />
      );
    }
    const viewHit = viewAnchorOfAddress(key);
    if (viewHit !== null) {
      return (
        <AddressButton
          text={address}
          title="open this view beside the thread"
          accent={accent}
          color={color}
          fontSize={fontSize}
          onOpen={() => {
            if (viewHit.anchor) requestReportAnchor(threadId, viewHit.viewId, viewHit.anchor);
            openViewAddress(viewHit.viewId);
          }}
        />
      );
    }
    const target = linkTarget(key);
    return (
      <EvidenceAddress
        address={address}
        target={target}
        lateTarget={target?.kind === "repo-file" ? () => lateTarget(key) : undefined}
        accent={accent}
        color={color}
        fontSize={fontSize}
      />
    );
  };

  // SWIT-95 (Ky's To do LINK column): the first openable address inside an
  // item's own words — the same rule the turn-end hook reads (nextThing's
  // openableAddressIn) — or null when the item names nothing openable, which
  // leaves the LINK column empty rather than printing a dead address.
  const itemLink = (item: PageItem) => {
    const hit = openableAddressIn(`${item.title} ${item.note ?? ""}`, resolveCtx);
    return hit ? renderAddress(hit.address, { fontSize: 11 }) : null;
  };

  // What a Do card's `Open` does: the same rule an address link follows
  // (renderAddress), as an action — null when the address opens nothing.
  const openerFor = (key: string): ((modifier: boolean) => void) | null => {
    const projectViewHit = projectViewOfAddress(key);
    if (projectViewHit !== null) {
      return (modifier) => {
        const artifact = { kind: "view" as const, project: projectViewHit.project, viewId: projectViewHit.viewId };
        if (projectViewHit.anchor) requestReportAnchor(viewOwnerKey(artifact), artifact.viewId, projectViewHit.anchor);
        openArtifact(artifact, { modifier });
      };
    }
    const viewHit = viewAnchorOfAddress(key);
    if (viewHit !== null) {
      return () => {
        if (viewHit.anchor) requestReportAnchor(threadId, viewHit.viewId, viewHit.anchor);
        openViewAddress(viewHit.viewId);
      };
    }
    const target = linkTarget(key);
    if (!target) return null;
    return (modifier) => {
      if (target.kind !== "repo-file") {
        openArtifact(target, { modifier });
        return;
      }
      void lateTarget(key)
        .catch(() => null)
        .then((late) => openArtifact(late ?? target, { modifier }));
    };
  };
  const itemOpener = (item: PageItem) => {
    const hit = openableAddressIn(`${item.title} ${item.note ?? ""}`, resolveCtx);
    return hit ? openerFor(hit.address) : null;
  };

  // `start here →`: the one thing the agent said to look at first, when its
  // newest turn named one.
  const startHere =
    nextThing?.why === "review" ? (
      <div style={{ display: "flex", gap: 6, alignItems: "baseline", minWidth: 0, ...T.caption }}>
        <span style={{ flex: "none", color: "var(--text-faint)" }}>start here →</span>
        {renderAddress(nextThing.address, { accent: true, resolveAs: nextThing.token })}
      </div>
    ) : null;

  const menu: PanelMenuItem[] = [
    { label: "Refresh", hint: "Read the page again now", onSelect: refresh },
    {
      label: notesOpen ? "Hide Notes and History" : "Show Notes and History",
      hint: "The brief, what the agent is doing, findings, decisions and the history",
      onSelect: toggleNotes,
    },
  ];

  return (
    <PageSheet
      rootRef={rootRef}
      threadId={threadId}
      title={threadTitle}
      page={page}
      seenAt={seenAt}
      notesSeenAt={notesSeenAt}
      startHere={startHere}
      evidence={evidence}
      groups={groups}
      activeGroup={activeGroup}
      onSelectGroup={setGroupId}
      retracting={retracting}
      onRetract={(address, row) => void retract(address, row)}
      onRemoveUserFinding={(id) => void removeUserFinding(id)}
      onDismissQuestion={dismissQuestion}
      renderAddress={renderAddress}
      itemLink={itemLink}
      itemOpener={itemOpener}
      batchTarget={batchTarget}
      jobs={<PageJobsBlock threadId={threadId} />}
      notesOpen={notesOpen}
      onToggleNotes={toggleNotes}
      menu={menu}
    />
  );
}

export type PageSheetProps = {
  /** The scroller, for the focus requests that scroll a block into view. */
  rootRef?: RefObject<HTMLDivElement>;
  threadId: string;
  /** The thread's name: the page's heading. */
  title: string | null;
  page: RenderedPage;
  seenAt: number | null;
  /** The stamp Notes and History's contents are judged against. */
  notesSeenAt: number | null;
  /** The `start here →` line, when the newest turn named a first thing. */
  startHere?: ReactNode;
  /** The merged artifacts (the agent's rows, the scan, the views). */
  evidence: readonly PageEvidence[];
  groups: readonly EvidenceGroup[];
  activeGroup: EvidenceGroup | null;
  onSelectGroup: (id: EvidenceGroupId) => void;
  /** The address whose retraction write is in flight, or null. */
  retracting: string | null;
  onRetract: (address: string, row: HTMLElement | null) => void;
  onRemoveUserFinding: (id: string) => void;
  onDismissQuestion: (questionId: string) => Promise<void>;
  /** Draws an address as a link when it opens something, as text when not. */
  renderAddress: (address: string, opts?: { accent?: boolean; fontSize?: number; resolveAs?: string | null }) => ReactNode;
  itemLink: (item: PageItem) => ReactNode;
  /** What a Do card's `Open` runs for this item, or null when the item's words
   *  name nothing that opens (the card then has no button). */
  itemOpener: (item: PageItem) => ((modifier: boolean) => void) | null;
  batchTarget: BatchSendTarget;
  /** The jobs block, drawn only while the thread has a job. */
  jobs?: ReactNode;
  notesOpen: boolean;
  onToggleNotes: () => void;
  /** The "…" next to the title. */
  menu: readonly PanelMenuItem[];
};

/** The page in Ky's shape, drawn from props alone so a test can render it.
 *  The title with its "…" menu, ONE status line, the newest turn; then Do,
 *  Decide, Jobs while one runs, Artifacts; then Notes and History, closed
 *  until opened, holding Where things stand, What I'm doing, Findings,
 *  Decided, History, Done and Dropped. */
export function PageSheet({
  rootRef,
  threadId,
  title,
  page,
  seenAt,
  notesSeenAt,
  startHere,
  evidence,
  groups,
  activeGroup,
  onSelectGroup,
  retracting,
  onRetract,
  onRemoveUserFinding,
  onDismissQuestion,
  renderAddress,
  itemLink,
  itemOpener,
  batchTarget,
  jobs,
  notesOpen,
  onToggleNotes,
  menu,
}: PageSheetProps) {
  const statusLine = pageStatusLine(page);
  const { doItems, rest } = splitOpenItems(page.openItems);
  const lastLine = page.latestTurn?.lines[0] ?? null;
  return (
    <div
      ref={rootRef}
      style={{
        flex: 1,
        minHeight: 0,
        overflowY: "auto",
        padding: "14px 20px 28px",
        ...T.bodySm,
        color: "var(--text-secondary)",
        display: "flex",
        flexDirection: "column",
        gap: 18,
      }}
    >
      {/* The head: the thread's name with its menu, one status line, the
          newest turn, and what to look at first. */}
      <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
          {title && (
            <h1 style={{ ...T.heading, margin: 0, minWidth: 0, flex: 1, color: "var(--text-primary)" }}>{title}</h1>
          )}
          <PanelMenu items={menu} label="More page actions" size="sm" />
        </div>
        {statusLine && (
          <p style={{ ...T.bodySm, margin: 0, display: "flex", alignItems: "center", gap: 8, color: "var(--text-secondary)" }}>
            <StatusDot tone={pageStatusTone(statusLine)} />
            {statusLine}
          </p>
        )}
        {lastLine && (
          <p style={{ ...T.caption, margin: 0, color: "var(--text-secondary)" }} title={page.latestTurn ? turnTime(page.latestTurn.at) : undefined}>
            Last: {lastLine}
          </p>
        )}
        {page.theme && (
          <p style={{ ...T.caption, margin: 0, color: "var(--text-secondary)" }}>Working on: {page.theme}</p>
        )}
        {startHere}
      </div>

      {/* DO: what only the reader can do, one card each. The app does not
          write an item's state, so a card has no Done: the agent marks it. */}
      <section data-page-block="do">
        <SectionHead title="Do" />
        {doItems.length === 0 ? (
          <Nothing />
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {doItems.map((i) => (
              <DoCard key={i.id} item={i} open={itemOpener(i)} />
            ))}
          </div>
        )}
      </section>

      <DecisionsBlock
        threadId={threadId}
        page={page}
        seenAt={seenAt}
        retracting={retracting}
        onDismiss={onDismissQuestion}
        target={batchTarget}
      />

      {/* The thread's JOBS — what the app is running for it, outliving the
          session; nothing renders until it has one. */}
      {jobs}

      <PageBlock title="Artifacts" dataPageBlock="artifacts">
        {evidence.length === 0 ? (
          <Nothing />
        ) : (
          <>
            {groups.length > 1 && (
              <TypeTabs
                tabs={groups.map((g) => ({ id: g.id, label: g.label, count: g.count }))}
                selected={activeGroup?.id ?? "recent"}
                onSelect={(id) => onSelectGroup(id as EvidenceGroupId)}
              />
            )}
            <ColumnHeads grid={ARTIFACT_GRID} labels={["Artifact", "Title", "Status", { label: "Updated", right: true }, ""]} />
            {(activeGroup?.rows ?? []).map((e) => (
              <div
                key={e.address}
                className="page-evidence-row page-block-row"
                style={{ display: "grid", ...ARTIFACT_GRID, columnGap: 11, alignItems: "center", padding: "7px 0", borderBottom: "1px solid var(--border)" }}
              >
                <span style={{ minWidth: 0, overflow: "hidden" }}>{renderAddress(e.address, { fontSize: 11 })}</span>
                <span
                  style={{
                    ...T.bodySm,
                    minWidth: 0,
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                    color: e.label ? "var(--text-secondary)" : "var(--text-faint)",
                  }}
                >
                  {e.label || titleCase(evidenceKindOf(e.address))}
                </span>
                <span>{e.status && <StatusPill word={e.status} />}</span>
                <Age at={e.updatedAt} isNew={isNewSince(e.updatedAt, seenAt)} />
                <span>
                  {/* A decision row is corrected on its question (`change`), not taken off. */}
                  {!e.address.startsWith(DECISION_ADDRESS_PREFIX) && (
                    <Button
                      kind="quiet"
                      size="sm"
                      className="page-evidence-x"
                      disabled={retracting !== null}
                      data-retracting={retracting === e.address ? "" : undefined}
                      onClick={(ev) => onRetract(e.address, ev.currentTarget.closest<HTMLElement>(".page-evidence-row"))}
                      title="Take this row off the panel"
                      aria-label={`Take ${e.address} off the panel`}
                    >
                      ×
                    </Button>
                  )}
                </span>
              </div>
            ))}
          </>
        )}
      </PageBlock>

      {/* Background to the two jobs above, put away until asked for. */}
      <div data-page-block="notes" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <div>
          <Button kind="quiet" onClick={onToggleNotes} aria-expanded={notesOpen}>
            <Icon name="chevron-down" />
            Notes and History
            {!notesOpen && notesHaveNew(page, notesSeenAt) && (
              <span style={NEW_DOT} title="Something in here is new since you last looked" />
            )}
          </Button>
        </div>
        {notesOpen && (
          <>
            {page.brief ? (
              <BriefBlock brief={page.brief} isNew={isNewSince(page.brief.updatedAt, notesSeenAt)} />
            ) : (
              <PageBlock title="Where things stand" dataPageBlock="brief">
                <Nothing />
              </PageBlock>
            )}

            <PageBlock title="What I'm doing">
              {page.requests.length === 0 && rest.length === 0 ? (
                <Nothing />
              ) : (
                <>
                  <ColumnHeads grid={TODO_GRID} labels={["", "Item", "Link", "Status", { label: "Owner", right: true }]} />
                  {page.requests.map((p) => (
                    <PostRow key={p.id} post={p} isNew={isNewSince(p.at, notesSeenAt)} />
                  ))}
                  {rest.map((i) => (
                    <ItemRow key={i.id} item={i} link={itemLink(i)} />
                  ))}
                </>
              )}
            </PageBlock>

            {/* THE FINDINGS LEDGER — what the work has established, newest
                first. The report opens exactly like an artifact address
                (renderAddress: the same resolver, the same click-time KB
                re-resolve for a report written seconds ago). */}
            <PageBlock title="Findings" dataPageBlock="findings">
              {page.findings.length === 0 ? (
                <Nothing />
              ) : (
                <>
                  <ColumnHeads grid={FINDING_GRID} labels={["Verdict", "Claim", "n", "Report", { label: "Updated", right: true }, ""]} />
                  {page.findings.map((f) => (
                    <div
                      key={`${f.by ?? "agent"}:${f.id}`}
                      className="page-evidence-row page-block-row"
                      style={{ display: "grid", ...FINDING_GRID, columnGap: 11, alignItems: "center", padding: "7px 0", borderBottom: "1px solid var(--border)" }}
                    >
                      <span style={{ minWidth: 0 }}>
                        <StatusPill word={f.verdict} tone={verdictTone(f.verdict)} />
                      </span>
                      <span title={f.claim} style={{ ...T.bodySm, minWidth: 0, color: "var(--text-primary)" }}>
                        {f.by === "user" && (
                          <span style={{ ...T.caption, color: "var(--text-faint)", marginRight: 6 }} title="You filed this from a report (→ finding)">
                            you
                          </span>
                        )}
                        {f.claim}
                      </span>
                      <span
                        title={f.n ?? undefined}
                        style={{ ...T.caption, minWidth: 0, color: "var(--text-secondary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
                      >
                        {f.n ?? "—"}
                      </span>
                      <span style={{ minWidth: 0, overflow: "hidden" }}>{f.report ? renderAddress(f.report, { fontSize: 11 }) : null}</span>
                      <Age at={f.updatedAt} isNew={isNewSince(f.updatedAt, notesSeenAt)} />
                      <span>
                        {/* Only the user's own finding comes off here; the agent's
                            is the agent's to drop. */}
                        {f.by === "user" && (
                          <Button
                            kind="quiet"
                            size="sm"
                            className="page-evidence-x"
                            disabled={retracting !== null}
                            data-retracting={retracting === `finding:${f.id}` ? "" : undefined}
                            onClick={() => onRemoveUserFinding(f.id)}
                            title="Take this finding off"
                            aria-label={`Take finding ${f.id} off`}
                          >
                            ×
                          </Button>
                        )}
                      </span>
                    </div>
                  ))}
                </>
              )}
            </PageBlock>

            <DecidedSection rows={page.settledQuestions} dismissed={page.dismissedQuestions} />

            <PageBlock title="History">
              {!page.latestTurn && page.updates.length === 0 ? (
                <Nothing />
              ) : (
                <>
                  {page.latestTurn &&
                    page.latestTurn.lines.map((l, i) => (
                      <TurnRow
                        key={`latest-${i}`}
                        time={i === 0 ? turnTime(page.latestTurn!.at) : ""}
                        text={l}
                        isNew={i === 0 && isNewSince(page.latestTurn!.at, notesSeenAt)}
                      />
                    ))}
                  {page.updates.map((p) => (
                    <TurnRow key={p.id} time={<>↓ {p.from}</>} text={p.text} isNew={isNewSince(p.at, notesSeenAt)} />
                  ))}
                  {page.earlierTurns.length > 0 && (
                    <Fold label="earlier" count={page.earlierTurns.length}>
                      {page.earlierTurns.map((t, i) =>
                        t.lines.map((l, j) => (
                          <TurnRow key={`earlier-${i}-${j}`} time={j === 0 ? turnTime(t.at) : ""} text={l} dim />
                        ))
                      )}
                    </Fold>
                  )}
                </>
              )}
            </PageBlock>

            <PageBlock title="Done" note={page.doneFolded > 0 ? `+ ${page.doneFolded} more` : undefined}>
              {page.doneItems.length === 0 ? (
                <Nothing />
              ) : (
                <>
                  <ColumnHeads grid={TODO_GRID} labels={["", "Item", "Link", "Status", { label: "Owner", right: true }]} />
                  {page.doneItems.map((i) => (
                    <ItemRow key={i.id} item={i} link={itemLink(i)} />
                  ))}
                </>
              )}
            </PageBlock>

            <DroppedSection rows={page.droppedItems} itemLink={itemLink} />
          </>
        )}
      </div>
    </div>
  );
}

/** The panel's page before the agent has written anything. */
export function NoPanelYet() {
  return (
    <div
      style={{
        ...T.body,
        flex: 1,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: 24,
        textAlign: "center",
        color: "var(--text-faint)",
      }}
    >
      <span>No panel yet.</span>
    </div>
  );
}

/** A section's title, Ky's `t-subheading`, with the cards under it. */
function SectionHead({ title }: { title: string }) {
  return <h2 style={{ ...T.subheading, margin: 0, marginBottom: 10, color: "var(--text-primary)" }}>{title}</h2>;
}

/** One thing only the reader can do: the item in full, whose it is (and its
 *  state when it is not simply to do), and an `Open` button when its words name
 *  something that opens. No Done: the agent owns an item's state. */
function DoCard({ item, open }: { item: PageItem; open: ((modifier: boolean) => void) | null }) {
  const state = item.state === "todo" ? null : itemPill(item).word;
  return (
    <div className="kcard" style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 12px 10px 14px", borderRadius: 10 }} title={item.note ?? undefined}>
      <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 2 }}>
        <span style={{ ...T.body, color: "var(--text-primary)", overflowWrap: "anywhere" }}>{item.title}</span>
        <span style={{ ...T.caption, color: "var(--text-faint)" }}>
          {OWNER_LABEL[item.owner]}
          {state ? ` · ${state}` : ""}
        </span>
      </div>
      {open && (
        <Button kind="standard" size="sm" onClick={(e) => open(e.ctrlKey || e.metaKey)} title="Open it beside this thread (Ctrl+click: full width)">
          Open
        </Button>
      )}
    </div>
  );
}

/** What a section with nothing in it says, quietly. */
function Nothing() {
  return <p style={{ ...T.bodySm, margin: 0, padding: "8px 0", color: "var(--text-faint)" }}>Nothing yet.</p>;
}

/** The status line's dot: amber while the page waits on the reader (the one
 *  colour reserved for that), the accent while the agent works, faint when
 *  everything is finished. */
function StatusDot({ tone }: { tone: "waiting" | "working" | "finished" }) {
  if (tone === "waiting") return <span className="kdot" style={{ background: "var(--tone-amber)" }} />;
  return <span className={tone === "working" ? "kdot" : "kdot kdot-faint"} />;
}

/** The facts-row label voice (FactsRow.tsx's LABEL): small mono capitals. */
const BRIEF_LABEL: CSSProperties = {
  fontFamily: READING,
  fontSize: 9.5,
  textTransform: "uppercase",
  letterSpacing: "0.08em",
  color: "var(--text-faint)",
  paddingTop: 3,
};
const BRIEF_LINE: CSSProperties = { fontFamily: READING, fontSize: 12.5, lineHeight: 1.5, color: "var(--text-primary)" };
/** label · lines. */
const BRIEF_GRID: CSSProperties = { gridTemplateColumns: "104px minmax(0,1fr)" };

/** WHERE THINGS STAND (SWIT-104) — the standing brief, the first block under
 *  the summary: the goal as a line, then the agent's four short lists, each
 *  under a small label (the facts-row voice). The block's age sits beside
 *  the title — a brief is only as good as it is recent. The one colour is
 *  the rule the rest of the page follows: amber marks what waits on the user
 *  (the `Waiting on you` label), nothing else. Pure presentation — the
 *  shape, caps and the non-empty lists are pageStore's (`briefSections`). */
export function BriefBlock({
  brief,
  isNew,
  title = "Where things stand",
  note,
}: {
  brief: PageBrief;
  isNew: boolean;
  /** SWIT-108: the lane page draws the same block as the lane's `Brief`. */
  title?: string;
  /** SWIT-108: replaces the `rewritten <age>` note (the lane page names the
   *  thread that wrote it too). */
  note?: ReactNode;
}) {
  const sections = briefSections(brief);
  const dated = !Number.isNaN(Date.parse(brief.updatedAt));
  return (
    <PageBlock
      title={title}
      dataPageBlock="brief"
      note={
        note !== undefined ? (
          note
        ) : dated ? (
          <>
            rewritten <Age at={brief.updatedAt} isNew={isNew} />
          </>
        ) : undefined
      }
    >
      {brief.goal && (
        <div style={{ ...BRIEF_LINE, padding: "8px 0 7px", borderBottom: sections.length > 0 ? "1px solid var(--border)" : "none" }}>
          {brief.goal}
        </div>
      )}
      {sections.map((s, i) => (
        <div
          key={s.key}
          style={{
            display: "grid",
            ...BRIEF_GRID,
            columnGap: 11,
            padding: "7px 0",
            borderBottom: i < sections.length - 1 ? "1px solid var(--border)" : "none",
          }}
        >
          <span style={{ ...BRIEF_LABEL, color: s.key === "waiting" ? "var(--tone-amber)" : "var(--text-faint)" }}>{s.label}</span>
          <div style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
            {s.lines.map((l, j) => (
              <span key={j} style={BRIEF_LINE}>
                {l}
              </span>
            ))}
          </div>
        </div>
      ))}
    </PageBlock>
  );
}

/** This turn's grid row (Ky's TurnRow, minus the "where it came from" column
 *  — our turns have no source feed to name): time on the row a line's group
 *  starts, blank after; the reading face for the line itself. */
function TurnRow({
  time,
  text,
  dim = false,
  isNew = false,
}: {
  time: ReactNode;
  text: string;
  dim?: boolean;
  /** Moved since the last visit — the accent dot in the time column. */
  isNew?: boolean;
}) {
  return (
    <div
      className="page-block-row"
      style={{ display: "grid", ...TURN_GRID, columnGap: 11, padding: "5px 0", borderBottom: "1px solid var(--border)" }}
    >
      <span style={{ fontFamily: READING, fontSize: 10, color: "var(--text-faint)", whiteSpace: "nowrap" }}>
        {isNew && <span style={{ ...NEW_DOT, marginRight: 4, verticalAlign: "middle" }} title="New since you last looked" />}
        {time}
      </span>
      <span style={{ fontFamily: READING, fontSize: 12.5, lineHeight: 1.5, color: dim ? "var(--text-secondary)" : "var(--text-primary)" }}>{text}</span>
    </div>
  );
}

/** DROPPED (SWIT-78, Ky's CC-703): rows that were never the right row —
 *  history, collapsed by default so they never compete with the rows that
 *  still matter. Same disclosure shape as Decided. */
function DroppedSection({ rows, itemLink }: { rows: PageItem[]; itemLink: (item: PageItem) => ReactNode }) {
  if (rows.length === 0) {
    return (
      <PageBlock title="Dropped">
        <Nothing />
      </PageBlock>
    );
  }
  return (
    <PageBlock title="Dropped">
      <Fold label="dropped" count={rows.length}>
        {rows.map((i) => (
          <ItemRow key={i.id} item={i} link={itemLink(i)} />
        ))}
      </Fold>
    </PageBlock>
  );
}

/** A local save the poll has not shown yet (`at` = Date.now() at the save). */
type LocalAnswer = { text: string; at: number };
/** Second-precision stamps from Rust vs Date.now() here: a page answer
 *  stamped within this window of the local save is the same save. */
const CAUGHT_UP_SLACK_MS = 1_500;

/** THE BATCH (SWIT-77 — Ky's DecisionsArtifact): every open question and
 *  every decided-but-unsent one, numbered oldest first; the preview of the
 *  one message; the footer; one `Send decisions ▸`. Renders its own section
 *  and nothing at all when the list is empty. See the file header. */
function DecisionsBlock({
  threadId,
  page,
  seenAt,
  retracting,
  onDismiss,
  target,
}: {
  threadId: string;
  page: RenderedPage;
  seenAt: number | null;
  /** The retracted.json address whose write is in flight on this page (an
   *  evidence `×` or a question's `not needed`) — one write at a time. */
  retracting: string | null;
  /** SWIT-105: record `question:<id>` as dismissed and re-read the page.
   *  Rejects when the write failed. */
  onDismiss: (questionId: string) => Promise<void>;
  /** Where the batch would go (batchSendTarget): a live thread's session, or
   *  the reason it cannot go. */
  target: BatchSendTarget;
}) {
  // The overlay between an action and the poll that shows it on the page:
  // answers saved HERE (until the files carry them), ids SENT here (until
  // the files say sent). The files win the moment they catch up.
  const [local, setLocal] = useState<Record<string, LocalAnswer>>({});
  /** id → Date.now() at the send. Hidden until the files take the question
   *  out of the batch, or show an answer newer than the send (re-answered
   *  elsewhere — it goes again). */
  const [sent, setSent] = useState<Record<string, number>>({});
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  // A decided card folds to one line; `change` reopens it until the next save.
  const [reopened, setReopened] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [picking, setPicking] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [note, setNote] = useState<AnswerNote | null>(null);
  // The reader's own words under the questions ("Add anything else"): one
  // optional line on the message. Kept per thread while the app runs, since
  // the page unmounts when a document is opened from it.
  const [noteText, setNoteText] = useState(() => getDecideNote(threadId));
  const changeNoteText = (text: string) => {
    setNoteText(text);
    setDecideNote(threadId, text);
  };
  const [focusBox, setFocusBox] = useState<string | null>(null);
  const inputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const rootRef = useRef<HTMLDivElement | null>(null);

  const pageAnswers = useMemo(() => {
    const m: Record<string, PageAnswer> = {};
    for (const a of page.unsentDecisions) m[a.question.id] = a.answer;
    return m;
  }, [page.unsentDecisions]);

  useEffect(() => {
    setLocal((prev) => {
      let next: Record<string, LocalAnswer> | null = null;
      for (const [id, l] of Object.entries(prev)) {
        const listed = page.decisionQuestions.some((q) => q.id === id);
        const onPage = pageAnswers[id];
        const caughtUp =
          onPage !== undefined &&
          (onPage.text === l.text || Date.parse(onPage.at) >= l.at - CAUGHT_UP_SLACK_MS);
        if (!listed || caughtUp) {
          next ??= { ...prev };
          delete next[id];
        }
      }
      return next ?? prev;
    });
    setSent((prev) => {
      let next: Record<string, number> | null = null;
      for (const [id, sentAt] of Object.entries(prev)) {
        const listed = page.decisionQuestions.some((q) => q.id === id);
        const onPage = pageAnswers[id];
        const reanswered = onPage !== undefined && Date.parse(onPage.at) > sentAt + CAUGHT_UP_SLACK_MS;
        if (!listed || reanswered) {
          next ??= { ...prev };
          delete next[id];
        }
      }
      return next ?? prev;
    });
  }, [page.decisionQuestions, pageAnswers]);

  useEffect(() => {
    if (!focusBox) return;
    inputRefs.current[focusBox]?.focus();
    setFocusBox(null);
  }, [focusBox]);

  const visible = useMemo(
    () => page.decisionQuestions.filter((q) => !(q.id in sent)),
    [page.decisionQuestions, sent]
  );
  const answerOf = (q: PageQuestion): string | null => local[q.id]?.text ?? pageAnswers[q.id]?.text ?? null;
  const answers = useMemo(() => {
    const m: Record<string, string> = {};
    for (const q of visible) {
      const a = local[q.id]?.text ?? pageAnswers[q.id]?.text;
      if (a) m[q.id] = a;
    }
    return m;
  }, [visible, local, pageAnswers]);
  const decided = Object.keys(answers).length;
  const frozen = busy !== null || sending;
  /** Text typed into a box and not saved yet — Send saves it first. */
  const pendingDraft = (q: PageQuestion): string => {
    const text = (drafts[q.id] ?? "").trim();
    return text && text !== answerOf(q) ? text : "";
  };
  const hasDraft = visible.some((q) => pendingDraft(q));

  /** Save one answer to the page (answers.json) and hold it locally until
   *  the poll shows it. False, with the note set, if the write failed — the
   *  draft stays in its box. */
  const saveAnswer = async (q: PageQuestion, clean: string): Promise<boolean> => {
    try {
      await answerQuestion(threadId, q.id, clean);
    } catch (err) {
      setNote(answerErrorNote(err));
      return false;
    }
    setLocal((p) => ({ ...p, [q.id]: { text: clean, at: Date.now() } }));
    setDrafts((d) => ({ ...d, [q.id]: "" }));
    setReopened((o) => ({ ...o, [q.id]: false }));
    setNote(null);
    return true;
  };
  const decideOne = async (q: PageQuestion, text: string) => {
    const clean = text.trim();
    if (!clean || frozen) return;
    setBusy(q.id);
    setPicking(q.options.includes(clean) ? clean : null);
    try {
      await saveAnswer(q, clean);
    } finally {
      setBusy(null);
      setPicking(null);
    }
  };
  /** Leaving a box saves what was typed — unless focus is moving to one of
   *  THIS block's buttons (Tab; clicks never blur, see keepFocus): a chip
   *  decides for itself and Send saves every box itself. */
  const leaveBox = (q: PageQuestion, e: FocusEvent<HTMLInputElement>) => {
    const to = e.relatedTarget;
    if (to instanceof HTMLButtonElement && rootRef.current?.contains(to)) return;
    const text = pendingDraft(q);
    if (text) void decideOne(q, text);
  };
  const keepFocus = (e: { preventDefault: () => void }) => e.preventDefault();

  /** SWIT-105: `not needed` — the user does not need this one answered. The
   *  card leaves when the poll shows the dismissal (the host re-reads at
   *  once); a failed write is one line beside Send and the card stays. A
   *  keyboard dismissal hands focus to a neighbouring card's `not needed`
   *  (else Send) first, so it does not land on `body` when the card goes. */
  //
  // Review of c178f2f, #5: the hand-off used to run straight after the write
  // resolved — but the host clears `retracting` in the same tick, React has
  // not committed it yet, so every neighbour was still `disabled` and
  // `.focus()` on it did nothing: focus fell to <body> when the card went.
  // Now the dismissal only RECORDS where focus should go; the effect below
  // moves it once `retracting` is null in the COMMITTED tree (the neighbours
  // enabled again). The target rule is `neighbourAfterDismiss` (pageStore).
  const pendingFocusRef = useRef<{ idsAtClick: string[]; dismissedId: string } | null>(null);
  const dismissButtons = () => Array.from(rootRef.current?.querySelectorAll<HTMLButtonElement>("[data-dismiss]") ?? []);
  useEffect(() => {
    if (retracting !== null) return;
    const pending = pendingFocusRef.current;
    if (pending === null) return;
    pendingFocusRef.current = null;
    const buttons = dismissButtons();
    const target = neighbourAfterDismiss(pending.idsAtClick, pending.dismissedId, buttons.map((b) => b.dataset.dismiss ?? ""));
    const el = target !== null ? buttons.find((b) => b.dataset.dismiss === target) : rootRef.current?.querySelector<HTMLButtonElement>("[data-send]");
    el?.focus();
  }, [retracting]);
  const dismiss = async (q: PageQuestion, button: HTMLButtonElement) => {
    if (frozen || retracting !== null) return;
    setNote(null);
    // Recorded BEFORE the write: the effect is gated on `retracting` going
    // back to null, which happens only after this write settles — whichever
    // of React's commit and this continuation runs first.
    pendingFocusRef.current =
      document.activeElement === button
        ? { idsAtClick: dismissButtons().map((b) => b.dataset.dismiss ?? ""), dismissedId: q.id }
        : null;
    try {
      await onDismiss(q.id);
    } catch (err) {
      pendingFocusRef.current = null; // a failed dismissal moves nothing
      setNote(dismissErrorNote(err));
    }
  };

  const send = async () => {
    if ((decided === 0 && !hasDraft) || frozen) return;
    setSending(true);
    setNote(null);
    try {
      // Typed answers first: every box still holding text is saved before
      // the message is built, so nothing typed is lost (Ky's CC-721).
      const saved: Record<string, string> = { ...answers };
      for (const q of visible) {
        const text = pendingDraft(q);
        if (!text) continue;
        if (!(await saveAnswer(q, text))) return; // the note names it; the text is still in its box
        saved[q.id] = text;
      }
      const ids = visible.filter((q) => saved[q.id]).map((q) => q.id);
      if (ids.length === 0) return;
      // The gate again at send time (the button can lag a store tick).
      if (target.sessionId === null) throw new Error(target.reason);
      // The host composes it (composer's wire format): multi-line → ONE
      // bracketed paste, then ONE Enter as its own write, so the batch
      // arrives as one message. The batch's `convention` answers ride
      // along: App appends them to conventions.md once the write succeeded
      // (the decision is final when it goes — review fix F6).
      await submitToThread(threadId, decisionsMessage(visible, saved, noteText), {
        conventions: conventionEntries(visible, saved),
      });
      // The note went with the message; it is not a draft any more.
      changeNoteText("");
      let marked: number;
      try {
        marked = await markThreadAnswersSent(threadId, ids);
      } catch (err) {
        // The agent HAS the message; only the stamp failed. Say so and leave
        // the rows — a second send would repeat what it already heard.
        setNote(sendErrorNote(`sent, but not marked sent: ${err instanceof Error ? err.message : String(err)}`));
        return;
      }
      // Review fix F7: Rust returns HOW MANY it stamped. Fewer than sent is
      // not success — say which count, and mark NOTHING sent locally: the
      // poll folds the stamped ones out of the batch from the files, and
      // the rest stay listed (unsent) for the next send.
      const partial = partialSentNote(marked, ids.length);
      if (partial !== null) {
        setNote(partial);
        return;
      }
      const now = Date.now();
      setSent((prev) => {
        const next = { ...prev };
        for (const id of ids) next[id] = now;
        return next;
      });
      setLocal((prev) => {
        const next = { ...prev };
        for (const id of ids) delete next[id];
        return next;
      });
    } catch (err) {
      setNote(sendErrorNote(err));
    } finally {
      setSending(false);
    }
  };

  if (visible.length === 0) {
    return (
      <section data-page-block="decisions">
        <SectionHead title="Decide" />
        <Nothing />
      </section>
    );
  }
  const notLive = target.sessionId === null;
  const cannotSend = (decided === 0 && !hasDraft) || frozen || notLive;
  // How many questions the message will carry an answer for: the saved ones
  // plus any box still holding text (Send saves those first).
  const picked = visible.filter((q) => answers[q.id] || pendingDraft(q)).length;

  return (
    <section data-page-block="decisions">
      <SectionHead title="Decide" />
      <div ref={rootRef} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        {visible.map((q, i) => {
          const chosen = answerOf(q);
          const rec = recommendation(q);
          const options = orderedOptions(q);
          const isNew = isNewSince(q.askedAt, seenAt);
          if (chosen !== null && !reopened[q.id]) {
            // A decided question folds to one card line; `Change` reopens it.
            return (
              <div
                key={q.id}
                className="kcard"
                title={chosen}
                style={{ display: "flex", alignItems: "baseline", gap: 8, padding: "6px 8px 6px 13px", borderRadius: 10, ...T.bodySm }}
              >
                <span style={NUM}>{i + 1}</span>
                <span style={{ color: "var(--text-secondary)", minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {q.text}
                </span>
                <span style={{ color: "var(--text-primary)", fontWeight: 600, flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  → {chosen}
                </span>
                <span style={UNSENT} title={UNSENT_TITLE}>{UNSENT_WORD}</span>
                <Button
                  kind="quiet"
                  size="sm"
                  onMouseDown={keepFocus}
                  onClick={() => {
                    setReopened((o) => ({ ...o, [q.id]: true }));
                    setFocusBox(q.id);
                  }}
                  title={`Change your answer to: ${q.text}`}
                >
                  Change
                </Button>
              </div>
            );
          }
          return (
            <div key={q.id} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
                <span style={NUM}>{i + 1}</span>
                <span style={{ ...T.body, fontWeight: 600, flex: 1, minWidth: 0, color: "var(--text-primary)", overflowWrap: "anywhere" }}>
                  {q.text}
                  {isNew && <span style={{ ...NEW_DOT, marginLeft: 6, verticalAlign: "middle" }} title="New since you last looked" />}
                </span>
                {chosen && <span style={UNSENT} title={UNSENT_TITLE}>{UNSENT_WORD}</span>}
                {/* SWIT-105: only an OPEN question is dismissed — a decided
                    one is corrected with `change`. keepFocus: a click must
                    not blur (and so save) a box being typed in. */}
                {!chosen && (
                  <Button
                    kind="quiet"
                    size="sm"
                    data-dismiss={q.id}
                    disabled={frozen || retracting !== null}
                    onMouseDown={keepFocus}
                    onClick={(e) => void dismiss(q, e.currentTarget)}
                    title="Take this question off the panel — you do not need it answered. The agent can ask again if it comes to matter."
                  >
                    not needed
                  </Button>
                )}
              </div>
              {/* A recommendation that names no listed option has no card to
                  sit on, so it keeps the line it always had. */}
              {rec !== null && !options.includes(rec.option) && (
                <div style={{ ...T.bodySm, marginLeft: CARD_INDENT, color: "var(--text-secondary)" }}>
                  <span style={{ color: "var(--text-primary)" }}>Recommended: {rec.option}</span>
                  {rec.why && <> — {rec.why}</>}
                </div>
              )}
              {options.length > 0 && (
                <div
                  role="listbox"
                  aria-label="Options"
                  style={{
                    marginLeft: CARD_INDENT,
                    display: "flex",
                    flexDirection: "column",
                    gap: 6,
                  }}
                  onKeyDown={(e) => {
                    // ↑/↓ walk the rows — the kit's keyboard-selectable list.
                    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
                    const nodes = Array.from(e.currentTarget.querySelectorAll<HTMLElement>("[data-kit-row]"));
                    const at = nodes.indexOf(document.activeElement as HTMLElement);
                    const next = nodes[at + (e.key === "ArrowDown" ? 1 : -1)];
                    if (!next) return;
                    e.preventDefault();
                    next.focus();
                  }}
                >
                  {options.map((o) => (
                    <OptionRow
                      key={o}
                      label={o}
                      card
                      isDefault={o === q.defaultOption}
                      // The agent's recommendation carries its reason.
                      recommended={rec !== null && o === rec.option ? { why: rec.why } : undefined}
                      disabled={frozen}
                      chosen={chosen === o || (busy === q.id && picking === o)}
                      keepFocus
                      onPick={() => void decideOne(q, o)}
                    />
                  ))}
                </div>
              )}
              {chosen !== null && !options.includes(chosen) && (
                <div style={{ ...T.bodySm, marginLeft: CARD_INDENT }}>
                  <span style={{ ...T.caption, color: "var(--text-faint)" }}>you: </span>
                  {chosen}
                </div>
              )}
              <input
                ref={(el) => {
                  inputRefs.current[q.id] = el;
                }}
                value={drafts[q.id] ?? ""}
                // Only THIS question's box waits on its own save: a blur into
                // the next box must not disable that box before focus lands.
                disabled={busy === q.id || sending}
                onChange={(e) => setDrafts((d) => ({ ...d, [q.id]: e.target.value }))}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && (drafts[q.id] ?? "").trim()) void decideOne(q, drafts[q.id]);
                  e.stopPropagation();
                }}
                onBlur={(e) => leaveBox(q, e)}
                placeholder={chosen ? "Change your answer" : options.length ? "Type another answer" : "Type your answer"}
                aria-label={`Your answer to: ${q.text}`}
                style={{ ...FIELD, marginLeft: CARD_INDENT, width: `calc(100% - ${CARD_INDENT}px)` }}
              />
            </div>
          );
        })}

        {/* The reader's own words: one optional line on the same message. */}
        <textarea
          value={noteText}
          onChange={(e) => changeNoteText(e.target.value)}
          onKeyDown={(e) => e.stopPropagation()}
          disabled={sending}
          placeholder="Add anything else. It goes in the same message."
          aria-label="Add a note to the message"
          style={{ ...FIELD, minHeight: 60, resize: "vertical" }}
        />

        <div className="kcard" style={{ padding: "9px 13px", borderRadius: 10 }}>
          <div style={{ ...T.kicker, color: "var(--text-faint)", marginBottom: 4 }}>what the agent gets: one message, when you send</div>
          {/* mono: the exact text the agent receives */}
          <div style={{ ...T.mono, color: "var(--text-secondary)", whiteSpace: "pre-wrap" }}>
            {decisionsMessage(visible, answers, noteText)}
          </div>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "6px 12px", ...T.bodySm, color: "var(--text-faint)" }}>
          <Button
            kind="main"
            data-send=""
            disabled={cannotSend}
            onMouseDown={keepFocus}
            onClick={() => void send()}
            title={
              notLive
                ? target.reason ?? BATCH_NOT_LIVE
                : decided === 0 && !hasDraft
                  ? "pick an option or type an answer first"
                  : "send every decision to the thread as one message"
            }
          >
            {sending ? "Sending…" : notLive ? BATCH_NOT_LIVE : picked > 1 ? `Send ${picked} Answers` : "Send Answer"}
          </Button>
          <span>{picked === 0 ? "Pick an option to send." : decisionsFooter(picked, visible.length)}</span>
          {note?.kind === "error" && <span style={{ color: "var(--text-muted)" }}>{note.text}</span>}
        </div>
      </div>
    </section>
  );
}

/** DECIDED (SWIT-77): the settled questions, folded behind a count —
 *  `you: <answer>` for the user's, `settled: <answer>` for the agent's, and
 *  (SWIT-105) the questions the user took off the page as `dismissed`,
 *  after them — history, in the same fold. */
function DecidedSection({ rows, dismissed }: { rows: SettledQuestion[]; dismissed: DismissedQuestion[] }) {
  if (rows.length + dismissed.length === 0) {
    return (
      <PageBlock title="Decided">
        <Nothing />
      </PageBlock>
    );
  }
  return (
    <PageBlock title="Decided">
      <Fold label="decided" count={rows.length + dismissed.length}>
        {rows.map(({ question, answer, by }) => (
          <div key={question.id} style={{ ...DENSE_ROW, flexDirection: "column", gap: 2 }}>
            <span style={{ fontSize: 12.5, color: "var(--text-primary)", lineHeight: 1.45 }}>{question.text}</span>
            <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>
              <span style={{ fontFamily: READING, fontSize: 10, color: "var(--text-faint)" }}>{by === "agent" ? "settled: " : "you: "}</span>
              {answer}
            </span>
          </div>
        ))}
        {dismissed.map(({ question }) => (
          <div key={question.id} style={{ ...DENSE_ROW, flexDirection: "column", gap: 2 }}>
            <span style={{ fontSize: 12.5, color: "var(--text-secondary)", lineHeight: 1.45 }}>{question.text}</span>
            <span style={{ fontFamily: READING, fontSize: 10, color: "var(--text-faint)" }}>dismissed</span>
          </div>
        ))}
      </Fold>
    </PageBlock>
  );
}

/** A cross-thread post: the origin as a 10px mono meta line, then the text. */
function PostRow({ post, isNew }: { post: InboxPost; isNew: boolean }) {
  return (
    <div style={{ ...DENSE_ROW, flexDirection: "column", gap: 2 }}>
      <div style={{ fontFamily: READING, fontSize: 10, color: "var(--text-faint)", display: "flex", gap: 6, alignItems: "center" }}>
        ↓ <span style={{ color: "var(--text-muted)" }}>{post.from}</span>
        {isNew && <span style={NEW_DOT} title="New since you last looked" />}
      </div>
      <div style={{ fontSize: 12.5, color: "var(--text-primary)", lineHeight: 1.45 }}>{post.text}</div>
    </div>
  );
}

/** SWIT-95 (Ky's ItemRow, CC-832 grid): check · item · link · status ·
 *  owner, one line. The link is the first openable address the item's own
 *  words carry (the caller resolves it — `PageView.itemLink`); the status
 *  is `itemPill` (statusTone, amber whenever the row waits on the user);
 *  the owner column matches, amber semibold (SWIT-77's one colour) — a
 *  dropped or done row is never amber. A legacy note (nothing writes one
 *  since SWIT-77) still reads in the row's title. */
function ItemRow({ item, link }: { item: PageItem; link: ReactNode }) {
  const done = item.state === "done";
  const pill = itemPill(item);
  // SWIT-78: a dropped row is off the live list too — never amber, never checked.
  const onYou = isOpenItem(item) && isWaitingOnUser(item);
  return (
    <div
      className="page-block-row"
      style={{ display: "grid", ...TODO_GRID, columnGap: 11, alignItems: "center", padding: "7px 0", borderBottom: "1px solid var(--border)" }}
      title={item.note ?? undefined}
    >
      <span style={checkboxStyle(done)} aria-hidden>
        {done ? "✓" : ""}
      </span>
      <span
        title={item.title}
        style={{
          minWidth: 0,
          fontSize: 12.5,
          lineHeight: 1.45,
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
          color: isOpenItem(item) ? "var(--text-primary)" : "var(--text-faint)",
        }}
      >
        {item.title}
      </span>
      <span style={{ minWidth: 0, overflow: "hidden" }}>{link}</span>
      <span>
        <StatusPill word={pill.word} tone={pill.tone} />
      </span>
      <span
        style={{
          fontFamily: READING,
          fontSize: 10,
          whiteSpace: "nowrap",
          textAlign: "right",
          color: onYou ? "var(--tone-amber)" : "var(--text-faint)",
          fontWeight: onYou ? 600 : 400,
        }}
      >
        {OWNER_LABEL[item.owner]}
      </span>
    </div>
  );
}

/** The shared link shape for an address that OPENS something. Exported for
 *  the lane page's report links (SWIT-108). */
export function AddressButton({
  text,
  title,
  onOpen,
  accent = false,
  color,
  fontSize = 11,
}: {
  text: string;
  title: string;
  onOpen: (modifier: boolean) => void;
  /** Ky's `next →` link: the accent, underlined under the pointer. An
   *  evidence address is primary text on Ky's hairline (`.page-address`). */
  accent?: boolean;
  /** SWIT-95: the caller's kind colour — overrides the accent/primary
   *  default (still used when a caller has no kind reading, e.g. a plain
   *  view address). */
  color?: string;
  fontSize?: number;
}) {
  return (
    // raw-button: an inline address link whose colour carries the artifact kind; the set's buttons take no colour
    <button
      type="button"
      className={accent ? "page-next" : "page-address"}
      onClick={(e) => onOpen(e.ctrlKey || e.metaKey)}
      title={title}
      style={{
        // Shrinkable, never row-blowing: a reviewFirst address can run to
        // REVIEW_FIRST_CAP chars, so it ellipsizes like the kit's other rows.
        flex: "0 1 auto",
        minWidth: 0,
        maxWidth: "100%",
        overflow: "hidden",
        textOverflow: "ellipsis",
        whiteSpace: "nowrap",
        textAlign: "left",
        background: "none",
        border: "none",
        padding: 0,
        margin: 0,
        font: "inherit",
        // mono: a page address is a literal value
        fontFamily: MONO,
        fontSize: Math.max(fontSize, 11),
        color: color ?? (accent ? "var(--accent)" : "var(--text-primary)"),
        cursor: "pointer",
      }}
    >
      {text}
    </button>
  );
}

/** An Evidence row's address: a `surface:<project>/<page>?k=v` address (T9 —
 *  SWIT-63) and a RESOLVED doc/file address (SWIT-66 — the KB doc list, else
 *  the thread's project + a repo-relative path) are LINKS that open through
 *  the same rule as a destination click (the preview slot beside this thread;
 *  Ctrl = full width). Anything else — a ticket key, a PR, an unresolved
 *  path, a malformed surface query — prints as plain text, no link. The
 *  caller resolves; this component only draws. `lateTarget` (SWIT-101) is the
 *  caller's one-shot re-resolve for a row that fell back to a repo file: the
 *  click awaits it and opens what it says, else the target it was drawn with. */
export function EvidenceAddress({
  address,
  target,
  lateTarget,
  accent = false,
  color,
  fontSize = 11,
}: {
  address: string;
  target: OpenableArtifact | null;
  lateTarget?: () => Promise<OpenableArtifact | null>;
  accent?: boolean;
  color?: string;
  fontSize?: number;
}) {
  // Not openable (a ticket key, an unresolved path): plain text, coloured
  // by kind whatever the caller asked — the accent is reserved for a thing
  // that OPENS, and a green address that does nothing on click would lie.
  if (!target)
    return (
      <span
        className={accent ? undefined : "page-address"}
        style={{
          // mono: a page address is a literal value
          fontFamily: MONO,
          fontSize,
          color: color ?? "var(--text-primary)",
          flex: "0 1 auto",
          minWidth: 0,
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
        }}
      >
        {address}
      </span>
    );
  const title =
    target.kind === "surface"
      ? `open ${target.project} / ${target.page}${target.params ? " in that state" : ""} beside this thread (Ctrl+click: full width)`
      : "open beside this thread (Ctrl+click: full width)";
  return (
    <AddressButton
      text={address}
      title={title}
      accent={accent}
      color={color}
      fontSize={fontSize}
      onOpen={(modifier) => {
        if (!lateTarget) {
          openArtifact(target, { modifier });
          return;
        }
        void lateTarget()
          .catch(() => null)
          .then((late) => openArtifact(late ?? target, { modifier }));
      }}
    />
  );
}

/** Ky's turnTime: `Sep 9, 9:09 AM`; an unparseable stamp prints as written. */
function turnTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}
