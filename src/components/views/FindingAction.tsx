// SWIT-114 — `→ finding`: a report (or a standalone view) becomes a finding
// in one click and a sentence. The button sits in the view's toolbar; the
// form opens as a small card UNDER it, fixed to the button's box (the toolbar
// is one clipped line, so the card cannot live inside it). Saving files the
// finding on a thread's page through Rust (`add_thread_finding` → the
// thread's findings.json, the app's file) — no live agent needed, and it
// outlives the thread like any finding. Where it goes is
// lib/userFindings.findingTargetFor; nothing renders when there is nowhere.

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Artifact } from "../../types";
import { addThreadFinding } from "../../lib/ipc";
import { FINDING_CLAIM_CAP, FINDING_N_CAP, FINDING_VERDICTS, type FindingVerdict } from "../../lib/pageStore";
import { verdictTone } from "../../lib/statusPill";
import { fetchProjectViews, getProjectViews, useRepoListings } from "../../lib/repoListing";
import { getActiveTabSession } from "../../lib/panelStore";
import { findThreadBySessionId, getThreadById, useThreadsView } from "../../lib/threadStore";
import { draftClaim, findingTargetFor } from "../../lib/userFindings";
import { FIELD, READING } from "../kit";
import { Button } from "../Buttons";
import { StatusPill } from "../kb/PageBlock";

type ViewArtifact = Extract<Artifact, { kind: "view" }>;

const CARD_WIDTH = 360;

export function FindingAction({
  artifact,
  title,
}: {
  artifact: ViewArtifact;
  title: string;
}) {
  // The thread list re-renders this when a thread comes or goes, so the
  // target is never a deleted thread; the project index's version does the
  // same for a project view's builder (review M4).
  const view = useThreadsView();
  const listings = useRepoListings();
  const target = useMemo(
    () =>
      findingTargetFor(artifact, {
        projectViewThread: (project, viewId) =>
          getProjectViews(project)?.find((r) => r.id === viewId)?.threadId ?? null,
        threadExists: (id) => getThreadById(id) !== undefined,
        activeThreadId: findThreadBySessionId(getActiveTabSession() ?? "")?.id ?? null,
      }),
    // `view` and `listings` stand in for "the threads / the project index
    // moved"; the rest is the artifact.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [artifact, view.threads, view.activeSessionId, listings]
  );
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const close = useCallback(() => setOpen(false), []);
  // A project view's builder comes from the project's report index, which is
  // a cache filled when the KB tree or Home asks; ask on open so a report
  // built since the last refresh is filed on the thread that built it (M4).
  const project = artifact.project;
  useEffect(() => {
    if (open && project !== undefined) fetchProjectViews(project);
  }, [open, project]);
  if (!target) return null;
  const threadTitle = getThreadById(target.threadId)?.title ?? "this thread";
  return (
    <>
      <Button
        ref={buttonRef}
        kind="quiet"
        size="sm"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        title={`File what this shows as a finding in ${threadTitle}'s panel — it outlives the thread`}
      >
        → finding
      </Button>
      {open && (
        <FindingCard
          anchor={buttonRef.current}
          threadId={target.threadId}
          threadTitle={threadTitle}
          report={target.report}
          initialClaim={draftClaim(title)}
          onClose={close}
        />
      )}
    </>
  );
}

function FindingCard({
  anchor,
  threadId,
  threadTitle,
  report,
  initialClaim,
  onClose,
}: {
  anchor: HTMLElement | null;
  threadId: string;
  threadTitle: string;
  report: string;
  initialClaim: string;
  onClose: () => void;
}) {
  const [claim, setClaim] = useState(initialClaim);
  const [verdict, setVerdict] = useState<FindingVerdict>("lead");
  const [n, setN] = useState("");
  const [state, setState] = useState<{ kind: "idle" } | { kind: "saving" } | { kind: "saved" } | { kind: "error"; why: string }>({
    kind: "idle",
  });
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const claimRef = useRef<HTMLInputElement | null>(null);

  useLayoutEffect(() => {
    if (!anchor) return;
    const r = anchor.getBoundingClientRect();
    const left = Math.max(8, Math.min(r.right - CARD_WIDTH, window.innerWidth - CARD_WIDTH - 8));
    setPos({ top: r.bottom + 4, left });
  }, [anchor]);
  // Focus once the card is ON SCREEN — the first render returns null until
  // the position is measured, so an empty-deps effect would find no input
  // and leave focus (and Escape) on the toolbar button (review M1).
  const placed = pos !== null;
  useEffect(() => {
    if (!placed) return;
    claimRef.current?.focus();
    claimRef.current?.select();
  }, [placed]);
  useEffect(() => {
    if (state.kind !== "saved") return;
    const t = window.setTimeout(onClose, 1600);
    return () => window.clearTimeout(t);
  }, [state.kind, onClose]);

  const save = async () => {
    // Filed once: a second Enter / click in the `saved` moment is not a
    // second finding (review M3).
    if (claim.trim().length === 0 || state.kind === "saving" || state.kind === "saved") return;
    setState({ kind: "saving" });
    try {
      await addThreadFinding(threadId, {
        claim: claim.trim(),
        verdict,
        n: n.trim().length > 0 ? n.trim() : null,
        report,
      });
      setState({ kind: "saved" });
    } catch (err) {
      setState({ kind: "error", why: String(err) });
    }
  };

  if (!pos) return null;
  // Rendered on the body, not where the button is. The button can sit inside
  // a blurred capsule, and an element with a backdrop filter becomes the box
  // that `position: fixed` children are placed in: the card would be laid out
  // against the capsule and clipped by the one-line toolbar around it.
  return createPortal(
    <div
      role="dialog"
      aria-label="File a finding"
      className="kpop"
      style={{
        position: "fixed",
        top: pos.top,
        left: pos.left,
        width: CARD_WIDTH,
        zIndex: 50,
        padding: 12,
        display: "flex",
        flexDirection: "column",
        gap: 8,
        fontFamily: READING,
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          onClose();
        }
      }}
    >
      <div style={{ fontSize: 12.5, fontWeight: 600, color: "var(--text-primary)" }}>Finding</div>
      <input
        ref={claimRef}
        type="text"
        value={claim}
        maxLength={FINDING_CLAIM_CAP}
        placeholder="One sentence: what this shows"
        onChange={(e) => setClaim(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            void save();
          }
        }}
        style={{ ...FIELD, maxWidth: "none" }}
      />
      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
        {FINDING_VERDICTS.map((v) => (
          // raw-button: the status pill is the control's whole face; a set button would wrap it in a second shape
          <button
            key={v}
            type="button"
            onClick={() => setVerdict(v)}
            aria-pressed={verdict === v}
            style={{
              background: "transparent",
              border: "none",
              padding: 0,
              cursor: "pointer",
              opacity: verdict === v ? 1 : 0.45,
            }}
            title={
              v === "lead" ? "Worth chasing" : v === "open" ? "Not settled" : v === "fact" ? "Established" : "Ruled out"
            }
          >
            <StatusPill word={v} tone={verdictTone(v)} />
          </button>
        ))}
        <input
          type="text"
          value={n}
          maxLength={FINDING_N_CAP}
          placeholder="n (e.g. 264 nights)"
          onChange={(e) => setN(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              void save();
            }
          }}
          style={{ ...FIELD, flex: 1, minWidth: 0, padding: "4px 8px", fontFamily: READING, fontSize: 11 }}
        />
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <Button kind="main" disabled={claim.trim().length === 0 || state.kind === "saving" || state.kind === "saved"} onClick={() => void save()}>
          {state.kind === "saving" ? "Filing…" : "File"}
        </Button>
        <Button kind="quiet" onClick={onClose}>
          Cancel
        </Button>
        <span
          style={{
            fontFamily: READING,
            fontSize: 10.5,
            color: state.kind === "error" ? "var(--tone-rose)" : "var(--text-dim)",
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
          title={state.kind === "error" ? state.why : undefined}
        >
          {state.kind === "saved"
            ? `filed in ${threadTitle}'s panel`
            : state.kind === "error"
              ? `not filed — ${state.why}`
              : `in ${threadTitle}'s panel`}
        </span>
      </div>
    </div>,
    document.body,
  );
}
