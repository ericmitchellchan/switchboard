// The thread screen laid out with made-up data, for looking at in a browser: the
// side menu, the top bar, the thread header, the chat bar and the panel with its
// page, at their real sizes inside the real shell classes (the wash, sheets
// with 8px gaps, the divider in the gap), exactly as App lays them out.
//
// Nothing in the app's navigation mounts it: `main.tsx` shows it alone when the
// page is opened with `?gallery=thread` (`&notes=open` opens Notes and History),
// so no Tauri call, no store write and no file is touched. It is dev-only, like
// ButtonGallery.
//
// What is the real component and what stands in:
//   real      SideMenu's rows (DestRow, BandHeader, ThreadRowView, ThreadRowMenu),
//             TopBar, ThreadHeaderView and the thread header's `…` menu, ComposerBar,
//             PanelHeader and its `…` menu, PanelDivider, PageSheet (the page's
//             whole body, drawn from props) and every button in them.
//   stood in  the terminal (a block of text: xterm needs the desktop shell), the
//             side menu's own scroller and the stores that feed it (SideMenu mounts
//             the thread store; its rows are laid out here from fixtures), and the
//             page's hooks (PageView polls files; PageSheet is its drawing half).
//             The panel's width is fixed here, where the app measures its row.

import { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import type { LaneRef } from "../lib/lanes";
import type { ComposerAttachment } from "../lib/composer";
import { EMPTY_PAGE, mergePage } from "../lib/pageStore";
import type { PageFile } from "../lib/pageStore";
import { groupEvidence } from "../lib/evidenceModel";
import { SHELL_GAP } from "../lib/panelStore";
import { STATUS_CONFIGS } from "../lib/statusConfig";
import { T } from "../lib/typeScale";
import type { Session, Task } from "../types";
import { PanelDivider } from "./ArtifactPanel";
import { ComposerBar } from "./ComposerBar";
import type { ComposerView } from "./ComposerBar";
import { PanelHeader } from "./PanelHeader";
import type { PanelTab } from "./PanelHeader";
import type { PanelMenuItem } from "./PanelMenu";
import { DestRow } from "./SideMenu";
import { SessionName, TopBar, WaitingBadge } from "./TabBar";
import { TaskSidebar } from "./TaskSidebar";
import { ThreadHeaderMenu } from "./ThreadHeaderMenu";
import { ThreadHeaderView } from "./ThreadHeaderView";
import { ThreadRowMenu } from "./ThreadRowMenu";
import { ThreadRowView } from "./ThreadRowView";
import { BandHeader } from "./ThreadsSection";
import { Button } from "./Buttons";
import { PageSheet } from "./kb/PageView";

const noop = () => {};

// ── Fixtures: neutral, made-up names ─────────────────────────────────────────

const OPEN_TITLE = "Garden watering schedule";

type Row = { title: string; status: keyof typeof STATUS_CONFIGS; reply?: boolean; active?: boolean };

const ROWS: Row[] = [
  { title: OPEN_TITLE, status: "waiting", reply: true, active: true },
  { title: "Trail map import", status: "waiting", reply: true },
  { title: "Autumn newsletter layout", status: "waiting", reply: true },
  { title: "Compare three options for the autumn newsletter layout and pick one", status: "running" },
  { title: "Kitchen renovation budget", status: "idle" },
  { title: "Spare room shelving", status: "done" },
  { title: "A very long thread name that goes on well past the width of the row", status: "idle" },
  { title: "Bicycle gear ratios", status: "idle" },
  { title: "Seed catalogue order", status: "idle" },
  { title: "Reading list", status: "idle" },
  { title: "Recipe scaling", status: "idle" },
  { title: "Photo backup plan", status: "idle" },
  { title: "Birthday trip ideas for the whole family in the spring", status: "exited" },
  { title: "Notes", status: "idle" },
];

const SESSION: Session = {
  id: "gallery-session",
  name: OPEN_TITLE,
  repo: "garden-notes",
  working_dir: "C:/projects/garden-notes",
  status: "waiting",
};
const LANE: LaneRef = { project: "garden", name: "planning" };

const ATTACHMENT: ComposerAttachment = { path: "C:/projects/garden-notes/bed-sketch.png", name: "bed-sketch.png", size: 48213 };

const TERMINAL: CSSProperties = { ...T.mono, color: "var(--text-secondary)", whiteSpace: "pre" };

const TASKS: Task[] = [
  { id: "k1", text: "Order the new valve and a length of hose", done: false, priority: "high", source: "manual", createdAt: 1 },
  { id: "k2", text: "Ask the neighbour about the shared tap", done: false, priority: "med", source: "manual", createdAt: 2 },
  { id: "k3", text: "Test failed: watering.test.ts", done: false, priority: "high", source: "auto", category: "test", createdAt: 3 },
  { id: "k4", text: "Measure bed three", done: true, priority: "low", source: "manual", createdAt: 4 },
];
const TERMINAL_TEXT = [
  "> Compare the three watering plans against the rain table.",
  "",
  "Read 3 files (ctrl+o to expand)",
  "",
  "● The drip line plan uses the least water, but only the second bed has the",
  "  fittings for it. The timer plan needs one new valve and no digging.",
  "",
  "  1. Drip line      about 40 litres a week, two beds",
  "  2. Timer          about 55 litres a week, all beds",
  "  3. By hand        about 70 litres a week, all beds",
  "",
  "  The rain table shows three dry weeks every August, which is when the",
  "  timer pays for itself. I have put the three options on the page.",
  "",
  "Bash(cat notes/watering.md | head -40)",
  "  ⎿ # Watering",
  "    Beds 1 to 4, morning only. Skip a day after more than 5 mm of rain.",
  "    … +18 lines (ctrl+o to expand)",
  "",
  "● Waiting on your answer before I touch the schedule.",
].join("\n");

const PAGE_FILE: Partial<PageFile> = {
  theme: "pick a watering plan for the four beds",
  turns: [
    { at: "2026-12-02T09:00:00Z", lines: ["Compared three plans against the rain table and put the options on the page", "A second line of the same turn"] },
    { at: "2026-12-01T16:00:00Z", lines: ["Read the fittings list for beds one and two"] },
    { at: "2026-12-01T09:00:00Z", lines: ["Started the schedule"] },
  ],
  evidence: [
    { address: "notes/watering-plan.md", label: "Watering plan, three options", status: "ready", updatedAt: "2026-12-02T08:00:00Z" },
    { address: "sketches/bed-layout", label: "Bed layout sketch", status: null, updatedAt: "2026-12-01T15:00:00Z" },
  ],
  questions: [
    {
      id: "q1",
      text: "Which watering plan should the schedule be built on? The timer needs one new valve, the drip line covers only one bed.",
      options: ["Timer on all four beds", "Drip line on the second bed only", "Keep watering by hand"],
      askedAt: "2026-12-01T10:00:00Z",
      kind: "decision",
      defaultOption: "Timer on all four beds",
      why: "It covers every bed for one new valve and pays for itself in the three dry weeks each August.",
      resolved: null,
    },
  ],
  items: [
    { id: "i1", title: "Check the valve size on the tap behind the shed and note it in the plan", owner: "user", state: "todo", note: null, closedAt: null },
    { id: "i2", title: "Walk bed three and say whether the soil drains", owner: "user", state: "todo", note: null, closedAt: null },
    { id: "i3", title: "Draft the weekly schedule", owner: "agent", state: "in_progress", note: null, closedAt: null },
    { id: "i4", title: "Read the rain table", owner: "agent", state: "done", note: null, closedAt: "2026-12-01T12:00:00Z" },
  ],
  brief: {
    goal: "A watering schedule for the four beds that survives a dry August",
    established: ["The tap behind the shed is the only supply", "Beds one and two already have fittings"],
    dead: ["A rain barrel: too small for four beds"],
    lead: ["The timer plan, if the valve fits"],
    waiting: [],
    updatedAt: "2026-12-02T07:00:00Z",
  },
  findings: [{ id: "f1", claim: "Three dry weeks every August decide the plan", verdict: "fact", n: "9 years of the table", report: null, updatedAt: "2026-12-02T06:00:00Z" }],
};

/** `Page · 2`: the count the tab prints, set here rather than read from a store. */
const PAGE_TAB_WAITING = 2;

// ── The screen ───────────────────────────────────────────────────────────────

const SIDE_MENU_WIDTH = 236;

function SideMenuColumn() {
  return (
    <div
      className="ksheet ksheet-glass"
      style={{ ...T.body, width: SIDE_MENU_WIDTH, flex: "none", display: "flex", flexDirection: "column", overflow: "hidden" }}
    >
      <div style={{ padding: "0 8px", display: "flex", alignItems: "center", height: 44, flex: "none" }}>
        <Button kind="quiet" onClick={noop} title="Hide the side menu (Ctrl+Shift+B)">
          SWITCHBOARD
        </Button>
      </div>
      <div style={{ flex: 1, minHeight: 0, overflowY: "auto", paddingBottom: 8 }}>
        <div style={{ padding: "0 8px" }}>
          <DestRow label="Home" glyph="⌂" active={false} onClick={noop} trailing={<WaitingBadge count={3} />} />
          <DestRow label="Trading" glyph="▦" active={false} onClick={noop} />
          <DestRow label="Knowledge base" glyph="▸" active={false} onClick={noop} />
        </div>
        <div style={{ height: 1, background: "var(--border)", margin: "8px 0 2px" }} />
        <BandHeader total={ROWS.length} repos={[]} open onToggle={noop} />
        <div style={{ padding: "0 8px" }}>
          {ROWS.map((r) => (
            <ThreadRowView
              key={r.title}
              title={r.title}
              repo="garden-notes"
              active={r.active === true}
              dotColor={STATUS_CONFIGS[r.status].color}
              pulse={r.status === "waiting"}
              reply={r.reply ? "Waiting for your reply" : null}
              unread={0}
              booting={false}
              menuOpen={false}
              onClick={noop}
              onDoubleClick={noop}
              menu={<ThreadRowMenu ariaLabel="Thread actions" items={[{ label: "Rename", icon: "rename", onSelect: noop }]} />}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

export function ThreadGallery({
  notesOpen: notesOpenAtStart = false,
  scrollToEnd = false,
  tasksOpen = false,
}: {
  notesOpen?: boolean;
  /** Show the task list sheet at the right of the row (`&tasks=open`). */
  tasksOpen?: boolean;
  /** Start with the page scrolled to its foot (`&scroll=end`), to see the lower blocks. */
  scrollToEnd?: boolean;
}) {
  const [notesOpen, setNotesOpen] = useState(notesOpenAtStart);
  const pageRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (scrollToEnd && pageRef.current) pageRef.current.scrollTop = pageRef.current.scrollHeight;
  }, [scrollToEnd]);
  const [view, setView] = useState<ComposerView>("terminal");
  const [draft, setDraft] = useState("");
  const [panelOpen, setPanelOpen] = useState(true);
  const [maximized, setMaximized] = useState(false);
  const [active, setActive] = useState(0);

  const page = mergePage({ ...EMPTY_PAGE, ...PAGE_FILE }, {}, []);
  const groups = groupEvidence(page.evidence);

  const tabs: PanelTab[] = [
    { identity: "page", label: "Page", title: "This thread's page", kind: "page", active: active === 0, preview: false, dirty: false, waiting: PAGE_TAB_WAITING },
    { identity: "doc-plan", label: "watering-plan.md", title: "notes/watering-plan.md", kind: "kb-doc", active: active === 1, preview: false, dirty: false },
    { identity: "doc-sketch", label: "bed-layout", title: "sketches/bed-layout", kind: "wireframe", active: active === 2, preview: true, dirty: false },
  ];
  const menu: PanelMenuItem[] = [
    { label: "Move to the left", hint: "Move the panel to the left", onSelect: noop },
    { label: "Float", hint: "Show this in the floating window", onSelect: noop },
    { label: "→ thread", hint: "Type a reference into the terminal", onSelect: noop },
    { label: "Open full", hint: "Open this full width", onSelect: noop },
  ];
  // The panel's width is what the app measures its row for; a narrow window gets less.
  const narrow = typeof window !== "undefined" && window.innerWidth < 1500;
  const panelWidth = narrow ? 440 : 560;

  return (
    <div
      style={{
        width: "100%",
        height: "100vh",
        display: "flex",
        flexDirection: "column",
        background: "var(--wash)",
        color: "var(--text-primary)",
        overflow: "hidden",
        ...T.body,
      }}
    >
      <div style={{ display: "flex", flex: 1, minHeight: 0, padding: 8, gap: 8, overflow: "hidden" }}>
        <SideMenuColumn />

        <div style={{ display: "flex", flexDirection: "column", flex: 1, minWidth: 0, minHeight: 0 }}>
          <TopBar route={{ screen: "terminal" }} activeSession={SESSION} isThread lane={LANE} waitingCount={3} />

          <div style={{ display: "flex", flex: 1, minHeight: 0, gap: 8, overflow: "hidden" }}>
            <div className="shell-ws" style={{ flex: 1, minWidth: 0, display: "flex", gap: SHELL_GAP, overflow: "hidden", position: "relative" }}>
              {/* The thread sheet: header, the terminal, the chat bar. */}
              <div className="ksheet" style={{ flex: 1, minWidth: 0, display: "flex" }}>
                <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column" }}>
                  <ThreadHeaderView
                    back={null}
                    dotColor={STATUS_CONFIGS.waiting.color}
                    pulse
                    statusLabel="Waiting"
                    name={<SessionName session={SESSION} large />}
                    lane={LANE}
                    onOpenLane={noop}
                    chips={null}
                    menu={<ThreadHeaderMenu repo={SESSION.repo} workingDir={SESSION.working_dir} onFloat={noop} />}
                    panel={{ open: panelOpen, side: "right", toggles: true, onToggle: () => setPanelOpen((v) => !v) }}
                  />
                  {/* Stands in for the terminal: its grid is pinned and scrolls over a narrow pane. */}
                  <div style={{ ...TERMINAL, flex: 1, minHeight: 0, overflow: "hidden", padding: "12px 16px", background: "var(--bg-primary)" }}>
                    {TERMINAL_TEXT}
                  </div>
                  <ComposerBar
                    sessionId="gallery-session"
                    value={draft}
                    error={null}
                    attachments={[ATTACHMENT]}
                    view={view}
                    onViewChange={setView}
                    onChange={(e) => setDraft(e.target.value)}
                    onAttach={noop}
                    onRemoveAttachment={noop}
                    onHide={noop}
                  />
                </div>
              </div>

              {panelOpen && (
                <>
                  <PanelDivider side="right" />
                  <aside
                    aria-label="Panel"
                    className="ksheet ksheet-glass"
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      width: panelWidth,
                      flex: "none",
                      minWidth: 0,
                    }}
                  >
                    <PanelHeader
                      tabs={tabs}
                      onActivate={setActive}
                      onPin={noop}
                      onClose={noop}
                      onAdd={noop}
                      maximized={maximized}
                      onToggleMaximized={() => setMaximized((v) => !v)}
                      menu={menu}
                    />
                    <PageSheet
                      rootRef={pageRef}
                      threadId="gallery-thread"
                      title={OPEN_TITLE}
                      page={page}
                      seenAt={null}
                      notesSeenAt={null}
                      evidence={page.evidence}
                      groups={groups}
                      activeGroup={groups[0] ?? null}
                      onSelectGroup={noop}
                      retracting={null}
                      onRetract={noop}
                      onRemoveUserFinding={noop}
                      onDismissQuestion={async () => {}}
                      renderAddress={(address) => (
                        <span style={{ ...T.mono, display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: "var(--text-secondary)" }}>
                          {address}
                        </span>
                      )}
                      itemLink={() => null}
                      itemOpener={(item) => (item.id === "i1" ? noop : null)}
                      batchTarget={{ sessionId: SESSION.id, reason: null }}
                      notesOpen={notesOpen}
                      onToggleNotes={() => setNotesOpen((v) => !v)}
                      menu={[{ label: "Refresh", hint: "Read the page again now", onSelect: noop }]}
                    />
                  </aside>
                </>
              )}
            </div>
            {tasksOpen && (
              <TaskSidebar
                state="full"
                activeTasks={TASKS.filter((t) => !t.done)}
                completedTasks={TASKS.filter((t) => t.done)}
                onToggle={noop}
                onRemove={noop}
                onAdd={noop}
                onClearCompleted={noop}
                onClearAll={noop}
                onClearAutoTasks={noop}
                onExpand={noop}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
