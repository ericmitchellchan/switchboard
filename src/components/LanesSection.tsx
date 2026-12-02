// THE LANES BAND of the side menu (SWIT-108, requirements §3.3 — the default
// for Open question 1): a `LANES` band ABOVE `THREADS`, in bare shell mode
// too (lanes are part of the bare set). Each project with at least one lane,
// its lanes indented beneath it, and a dim `· N` when a lane waits on Eric —
// N and its worded tooltip from THE SAME rule Home's lane pill reads
// (lanes.laneWaitingFromCounts over App's 5s-pass counts: questions and
// unsent answers from every lane thread, requests and items of his from the
// threads that are not archived — review of ec319c7, #8). A row opens the
// lane's page. Archived lanes are off the band and listed under one `N
// archived · show` fold at its foot (their count still shows), restorable
// from their page. No `+`: a lane appears when its first thread joins it
// (requirement 1.5). Nothing renders while no thread is in a lane.

import type { CSSProperties } from "react";
import type { Route } from "../types";
import { T } from "../lib/typeScale";
import { useThreadsView } from "../lib/threadStore";
import { deriveLanes, laneWaitingFromCounts, laneWaitsLabel, namesLane, waitingTotal, type Lane, type LaneWaiting } from "../lib/lanes";
import { navigate } from "../lib/route";
import { Fold } from "./kb/PageBlock";

/** The band's title, the Threads header's own look: 13px, semibold. */
const HEADER_TEXT: CSSProperties = {
  ...T.subheading,
  whiteSpace: "nowrap",
  color: "var(--text-primary)",
};

/** A project's name over its lanes, the thread groups' header. */
const PROJECT_TEXT: CSSProperties = {
  ...T.caption,
  padding: "6px 11px 1px",
  color: "var(--text-muted)",
  whiteSpace: "nowrap",
  overflow: "hidden",
  textOverflow: "ellipsis",
};

/** The rows sit 8px in from the sheet's edges, like the thread rows. */
const ROWS_STYLE: CSSProperties = { padding: "0 8px" };

export function LanesSection({ route }: { route: Route }) {
  const view = useThreadsView();
  const lanes = deriveLanes(view.threads, view.laneRecords);
  if (lanes.length === 0) return null;
  const shown = lanes.filter((l) => l.archivedAt === null);
  const archived = lanes.filter((l) => l.archivedAt !== null);
  const projects = [...new Set(shown.map((l) => l.project))];
  const isOn = (l: Lane) => route.screen === "lane" && route.project === l.project && namesLane(l, route.lane);
  const waiting = (l: Lane) =>
    laneWaitingFromCounts(l.threads, {
      questions: view.openQuestions,
      unsent: view.unsentDecisions,
      requests: view.pendingRequests,
      items: view.waitingItems,
    });
  return (
    <div>
      <div style={{ padding: "10px 12px 4px 19px" }}>
        <span style={HEADER_TEXT}>Lanes</span>
      </div>
      <div style={ROWS_STYLE}>
        {projects.map((project) => (
          <div key={project}>
            <div style={PROJECT_TEXT}>{project}</div>
            {shown
              .filter((l) => l.project === project)
              .map((l) => (
                <LaneRow key={`${l.project}/${l.name}`} lane={l} active={isOn(l)} waiting={waiting(l)} />
              ))}
          </div>
        ))}
      </div>
      {archived.length > 0 && (
        <div style={{ padding: "0 19px" }}>
          <Fold label="archived" count={archived.length}>
            {archived.map((l) => (
              <LaneRow key={`${l.project}/${l.name}`} lane={l} active={isOn(l)} waiting={waiting(l)} archived />
            ))}
          </Fold>
        </div>
      )}
    </div>
  );
}

function LaneRow({
  lane,
  active,
  waiting,
  archived = false,
}: {
  lane: Lane;
  active: boolean;
  waiting: LaneWaiting;
  archived?: boolean;
}) {
  const total = waitingTotal(waiting);
  const words = laneWaitsLabel(waiting);
  return (
    // raw-button: a side-menu destination row (the whole row is the target and it carries a count)
    <button
      type="button"
      // The thread rows' own look (`.srow` in global.css): 28px, 13px, a pill,
      // the open lane filled.
      className={active ? "srow is-on" : "srow"}
      onClick={() => navigate({ screen: "lane", project: lane.project, lane: lane.name })}
      title={`${lane.name} — ${lane.threads.length} thread${lane.threads.length === 1 ? "" : "s"}${archived ? " (archived lane)" : ""}`}
      style={{ ...(archived ? { color: "var(--text-dim)" } : null), paddingLeft: archived ? 11 : 22 }}
    >
      <span className="srow-name">{lane.name}</span>
      {total > 0 && (
        <span className="srow-count" title={words ?? undefined}>
          · {total}
        </span>
      )}
    </button>
  );
}
