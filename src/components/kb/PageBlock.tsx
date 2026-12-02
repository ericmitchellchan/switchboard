// PAGE BLOCKS (SWIT-95, Ky's plan/PageBlock.tsx + handoff/HandoffBlock.tsx's
// StatusPill) — the shapes every section of the ✦ page is built from: a
// titled block (a foldable chevron, a dim note, an action slot) over
// column-headed rows, a status word as a colored pill, and a row's relative
// age. Ky's Tailwind classes translated into our tokens as inline style
// constants; no opinions about WHAT a block holds, only how one looks.
//
// NO COUNT IN A TITLE AND NO COLORED HEADING (Ky's CC-832 rule, carried
// verbatim): a block's title is always `--text-primary`, never amber —
// whatever needs the reader's attention shows on a ROW (a pill, an owner
// column, an age), not on the section it lives in.
//
// `PillTone`/`statusTone`/`itemPill`/`titleCase`/`ago` are pure — they live
// in `lib/statusPill.ts`, not here, so pageStore and the turn-end hook can
// read the same word→tone rule without importing a component module.

import { useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { ago, statusTone, titleCase } from "../../lib/statusPill";
import type { PillTone } from "../../lib/statusPill";
import { T } from "../../lib/typeScale";
import { Button } from "../Buttons";
import { Icon } from "../icons";

// The header is the card's own title row, not a darker slab: the card is a
// lighter tint of the sheet, so only a hairline sets the title off.
const HEADER: CSSProperties = {
  display: "flex",
  minWidth: 0,
  alignItems: "center",
  gap: 10,
  padding: "9px 14px 8px",
};

const TITLE: CSSProperties = {
  ...T.subheading,
  margin: 0,
  whiteSpace: "nowrap",
  color: "var(--text-primary)",
};

const NOTE: CSSProperties = {
  ...T.caption,
  minWidth: 0,
  flex: 1,
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
  color: "var(--text-faint)",
};

// The body scrolls sideways when a grid's fixed columns outgrow a narrow
// panel; `.page-block-body` gives that bar the terminal host's thin, visible
// thumb (global.css) — Chromium's 15px fallback read as nothing (SWIT-68).
const BODY: CSSProperties = {
  minWidth: 0,
  padding: "2px 14px 4px",
  overflowX: "auto",
};

/** A section of the page: a titled block over its rows — a glass card
 *  (`kcard`, radius 10) whose title row has a hairline under it while open, an
 *  optional dim note and an action slot at the right, an optional fold chevron
 *  (Ky's PageBlock). */
export function PageBlock({
  title,
  note,
  action,
  fold,
  dataPageBlock,
  children,
}: {
  title: string;
  /** Dim mono text beside the title. */
  note?: ReactNode;
  /** At the header's right end. */
  action?: ReactNode;
  /** Present only when the block folds; absent, the block is always open
   *  and the title carries no chevron. */
  fold?: { open: boolean; onToggle: () => void };
  /** SWIT-79's scroll-target name (a focus request's `[data-page-block]`). */
  dataPageBlock?: string;
  children?: ReactNode;
}) {
  const open = fold ? fold.open : true;
  return (
    <section data-page-block={dataPageBlock} className="kcard" style={{ borderRadius: 10 }}>
      <header
        style={{
          ...HEADER,
          borderBottom: open ? "1px solid var(--sheet-border)" : "none",
        }}
      >
        <h2 style={TITLE}>
          {fold ? (
            <Button
              kind="quiet"
              onClick={fold.onToggle}
              aria-expanded={open}
              title={open ? "Fold this section" : "Unfold this section"}
            >
              <Icon name="chevron-down" />
              {title}
            </Button>
          ) : (
            title
          )}
        </h2>
        {note !== undefined && <span style={NOTE}>{note}</span>}
        {action && <span style={{ display: "flex", flex: "none", alignItems: "center", gap: 6 }}>{action}</span>}
      </header>
      {open && (
        <div className="page-block-body" style={BODY}>
          {children}
        </div>
      )}
    </section>
  );
}

type ColumnLabel = string | { label: string; right: true };

/** The rows' column names, once above them (Ky's ColumnHeads). A `{label,
 *  right}` entry right-aligns. */
export function ColumnHeads({ grid, labels }: { grid: CSSProperties; labels: readonly ColumnLabel[] }) {
  return (
    <div
      style={{
        display: "grid",
        ...grid,
        columnGap: 11,
        borderBottom: "1px solid var(--sheet-border)",
        padding: "7px 0 5px",
        ...T.kicker,
        color: "var(--text-faint)",
      }}
    >
      {labels.map((l, i) =>
        typeof l === "string" ? <span key={i}>{l}</span> : <span key={i} style={{ textAlign: "right" }}>{l.label}</span>
      )}
    </div>
  );
}

/** check · item · link · status · owner. */
export const TODO_GRID: CSSProperties = { gridTemplateColumns: "14px minmax(0,1fr) minmax(0,0.5fr) 88px 48px" };
/** artifact · title · status · updated · ×. The two text columns share what the
 *  panel's width leaves, so neither is squeezed to a few letters. */
export const ARTIFACT_GRID: CSSProperties = { gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr) 80px 44px 14px" };
/** time · line. */
export const TURN_GRID: CSSProperties = { gridTemplateColumns: "64px minmax(0,1fr)" };
/** verdict · claim · n · report · updated (SWIT-106, the Findings ledger). */
export const FINDING_GRID: CSSProperties = { gridTemplateColumns: "58px minmax(0,1fr) 56px minmax(0,0.5fr) 44px 14px" };
/** job · last line · state · age · stop (SWIT-109, the Jobs block). */
export const JOB_GRID: CSSProperties = { gridTemplateColumns: "130px minmax(0,1fr) 124px 52px 52px" };

const DOT: CSSProperties = { display: "inline-block", width: 6, height: 6, borderRadius: "50%", background: "var(--accent)", flex: "none" };

/** The "moved since your last visit" marker — the one place the accent
 *  means "you are here for the first time." */
export function NewDot({ style }: { style?: CSSProperties } = {}) {
  return <span style={{ ...DOT, ...style }} title="New since you last looked" />;
}

const PILL_BASE: CSSProperties = {
  display: "inline-flex",
  maxWidth: "100%",
  width: 124,
  overflow: "hidden",
  whiteSpace: "nowrap",
  justifyContent: "center",
  borderRadius: 11,
  ...T.caption,
  fontWeight: 600,
  padding: "2px 8px",
};

const PILL_TONE: Record<PillTone, CSSProperties> = {
  amber: { background: "var(--tone-amber)", color: "var(--bg-primary)" },
  // The meaning token, not the accent: done, merged and decided stay green
  // now that the accent is blue.
  green: { background: "var(--accent-green)", color: "var(--bg-primary)" },
  blue: { background: "var(--tone-blue)", color: "var(--bg-primary)" },
  neutral: { background: "var(--bg-hover)", color: "var(--text-secondary)", border: "1px solid var(--border)" },
  dim: { background: "transparent", color: "var(--text-faint)", border: "1px solid var(--border)" },
};

/** A status word as a solid, one-width pill (Ky's HandoffBlock.StatusPill):
 *  a long word truncates rather than growing the slot. An empty word draws
 *  nothing — a bare column, not an empty pill. */
export function StatusPill({ word, tone }: { word: string; tone?: PillTone }) {
  if (!word) return null;
  const t = tone ?? statusTone(word);
  const text = titleCase(word);
  return (
    <span style={{ ...PILL_BASE, ...PILL_TONE[t] }} title={text} data-tone={t}>
      <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{text}</span>
    </span>
  );
}

const AGE: CSSProperties = { ...T.caption, whiteSpace: "nowrap", textAlign: "right", color: "var(--text-faint)" };

/** A row's age, dim at the right, with the new dot in front of it when the
 *  row moved since the reader last looked (Ky's Age). */
export function Age({ at, isNew = false }: { at: string | null | undefined; isNew?: boolean }) {
  const valid = Boolean(at) && !Number.isNaN(Date.parse(at ?? ""));
  return (
    <span style={AGE} title={valid ? new Date(at as string).toLocaleString() : undefined}>
      {isNew && <NewDot style={{ marginRight: 4 }} />}
      {valid ? ago(at as string) : ""}
    </span>
  );
}

/** "N finished · show" / "hide" — the one row folded rows sit behind
 *  (Decided, Dropped, This turn's earlier turns). */
export function Fold({ label, count, children }: { label: string; count: number; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <Button kind="quiet" size="sm" className="w-full justify-start" onClick={() => setOpen((v) => !v)}>
        {open ? "hide" : `${count} ${label} · show`}
      </Button>
      {open && children}
    </div>
  );
}

const TABS: CSSProperties = { display: "flex", paddingTop: 4, marginBottom: 4 };

/** A block's filter by kind — one tab per present group, each with its own
 *  count (Ky's TypeTabs; our groups already include an aggregate `recent`
 *  first, so unlike Ky's this never adds a synthetic "All" of its own —
 *  there is no unfiltered total in the underlying model to show). */
export function TypeTabs({
  tabs,
  selected,
  onSelect,
}: {
  tabs: ReadonlyArray<{ id: string; label: string; count: number }>;
  selected: string;
  onSelect: (id: string) => void;
}) {
  return (
    <div style={TABS}>
      <div className="kseg" role="tablist">
        {tabs.map((t) => (
          // raw-button: a segmented-switch item (the set's own control for a filter inside a page), which needs role="tab"
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={selected === t.id}
            className={selected === t.id ? "kseg-item is-on" : "kseg-item"}
            onClick={() => onSelect(t.id)}
          >
            {t.label} <span style={{ color: "var(--text-faint)" }}>{t.count}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
