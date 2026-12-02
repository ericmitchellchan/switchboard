// The panel's one header row: the tabs on the left (the "Page" tab first, then
// one tab per open document) and ONE capsule on the right (+, fold or split,
// full view, "…"). Nothing sits in a second row: what used to be a crumb row of
// up to ten small buttons is now this capsule's "…" menu (side swap, float,
// → thread, promote, open full).
//
// Presentational only: ArtifactPanel reads the stores and hands this the tabs
// and the callbacks, so the markup can be rendered in a test without them.

import { useEffect, useRef } from "react";
import type { KeyboardEvent, ReactNode } from "react";
import { Button, ButtonGroup, IconButton } from "./Buttons";
import { PanelMenu, type PanelMenuItem } from "./PanelMenu";
import { panelToggleLabel } from "./ThreadHeaderView";

export type PanelTab = {
  /** Unique per tab (the artifact's identity): the React key. */
  identity: string;
  /** The tab's text. */
  label: string;
  /** Hover text: the full name, and what a click does. */
  title: string;
  /** "page" is the thread's own page: it never closes. */
  kind: string;
  active: boolean;
  /** The preview tab: italic, the next plain open replaces it. */
  preview: boolean;
  /** The document holds edits that are not saved. */
  dirty: boolean;
  /** Questions waiting on the reader (the page tab prints "· N"). */
  waiting?: number;
  /** A mark ahead of the label (a live shell's glyph and status dot). */
  lead?: ReactNode;
};

/** What a key does on the focused tab: arrows, Home and End move to (and open)
 *  another tab, wrapping at the ends; Delete closes the tab, except the page,
 *  which never closes. Null for any other key. */
export function tabKeyAction(
  key: string,
  index: number,
  tabs: readonly Pick<PanelTab, "kind">[]
): { type: "move"; index: number } | { type: "close"; index: number } | null {
  const n = tabs.length;
  if (n === 0) return null;
  if (key === "ArrowRight") return { type: "move", index: (index + 1) % n };
  if (key === "ArrowLeft") return { type: "move", index: (index - 1 + n) % n };
  if (key === "Home") return { type: "move", index: 0 };
  if (key === "End") return { type: "move", index: n - 1 };
  if (key === "Delete" && tabs[index]?.kind !== "page") return { type: "close", index };
  return null;
}

export function PanelHeader({
  tabs,
  onActivate,
  onPin,
  onClose,
  onAdd,
  onBack,
  fold,
  onSplit,
  maximized,
  onToggleMaximized,
  menu,
  onHide,
}: {
  tabs: readonly PanelTab[];
  onActivate: (index: number) => void;
  /** Double-click on the preview tab keeps it. */
  onPin: (index: number) => void;
  /** One entry point for the tab's `×` and the middle click. */
  onClose: (index: number) => void;
  onAdd: () => void;
  /** Present only while the active tab is a preview that replaced something. */
  onBack?: () => void;
  /** Present only with two or more tabs of the active tab's kind. */
  fold?: { count: number; title: string; onFold: () => void };
  /** Present only while the active tab is a set. */
  onSplit?: () => void;
  maximized: boolean;
  onToggleMaximized: () => void;
  menu: readonly PanelMenuItem[];
  /** Present while the panel floats over the thread (overlay or full view): it
   *  covers the thread header's chevron there, so the panel carries its own
   *  way to hide itself. Docked, the chevron on the thread header is the control. */
  onHide?: () => void;
}) {
  const listRef = useRef<HTMLDivElement>(null);
  const activeIndex = tabs.findIndex((t) => t.active);
  // The one tab in the tab order (roving tabindex): the active one, or the
  // first when none is.
  const tabStop = activeIndex >= 0 ? activeIndex : 0;
  // After Delete: the neighbour that takes the closed tab's place gets focus
  // once the next render has it.
  const focusNext = useRef<{ at: number; from: number } | null>(null);

  // Follow the active tab when it changes or the row grows past the edge: an
  // opened document whose tab is off-screen reads as "nothing happened".
  useEffect(() => {
    const item = listRef.current?.children[activeIndex] as HTMLElement | undefined;
    item?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
    const pending = focusNext.current;
    // Only once the strip is shorter than it was: a close the app refused
    // (unsaved edits) leaves focus where it is.
    if (pending && tabs.length < pending.from) {
      focusNext.current = null;
      (listRef.current?.children[Math.min(pending.at, tabs.length - 1)] as HTMLElement | undefined)?.focus?.();
    }
  }, [activeIndex, tabs.length]);

  return (
    <header
      style={{
        flex: "none",
        display: "flex",
        alignItems: "flex-end",
        gap: 6,
        padding: "8px 10px 0",
        borderBottom: "1px solid var(--sheet-border)",
      }}
    >
      {onBack && <IconButton icon="chevron-left" label="Back to the document this preview replaced" onClick={onBack} className="shrink-0 mb-1" />}
      <div ref={listRef} role="tablist" aria-label="Open in the panel" className="ktabs ktabs-flush" style={{ flex: 1 }}>
        {tabs.map((tab, i) => {
          const select = () => onActivate(i);
          return (
            // A div, not a button: the tab holds its own close button, and a
            // button may not hold a button.
            <div
              key={tab.identity}
              role="tab"
              tabIndex={i === tabStop ? 0 : -1}
              aria-selected={tab.active}
              title={tab.title}
              className={tab.active ? "ktab is-on" : "ktab"}
              onClick={select}
              onDoubleClick={() => {
                if (tab.preview) onPin(i);
              }}
              onKeyDown={(e: KeyboardEvent<HTMLDivElement>) => {
                if (e.target !== e.currentTarget) return;
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  select();
                  return;
                }
                const action = tabKeyAction(e.key, i, tabs);
                if (!action) return;
                e.preventDefault();
                if (action.type === "close") {
                  focusNext.current = { at: action.index, from: tabs.length };
                  onClose(action.index);
                } else {
                  // Every tab is in the DOM, so the target takes focus now and
                  // opens; the tab stop follows the active tab on the render.
                  (listRef.current?.children[action.index] as HTMLElement | undefined)?.focus?.();
                  if (action.index !== i) onActivate(action.index);
                }
              }}
              // Middle click closes, as everywhere else tabs exist.
              onAuxClick={(e) => {
                if (e.button !== 1 || tab.kind === "page") return;
                e.preventDefault();
                onClose(i);
              }}
              style={tab.preview ? { fontStyle: "italic" } : undefined}
            >
              {tab.dirty && (
                <span
                  role="img"
                  aria-label="unsaved changes"
                  className="kdot"
                  style={{ background: tab.active ? "var(--text-primary)" : "var(--text-muted)" }}
                />
              )}
              {tab.lead}
              <span className="ktab-title">{tab.label}</span>
              {tab.waiting !== undefined && tab.waiting > 0 && (
                <span
                  style={{ fontWeight: 600, color: "var(--text-primary)" }}
                  title={tab.waiting === 1 ? "1 question waiting on you" : `${tab.waiting} questions waiting on you`}
                >
                  · {tab.waiting}
                </span>
              )}
              {tab.kind !== "page" && (
                <IconButton
                  icon="close"
                  size="sm"
                  label={`Close ${tab.title}`}
                  tabIndex={-1}
                  onClick={(e) => {
                    e.stopPropagation();
                    onClose(i);
                  }}
                />
              )}
            </div>
          );
        })}
      </div>
      <ButtonGroup aria-label="Panel actions" className="shrink-0 mb-1">
        <IconButton icon="plus" label="Open another document" onClick={onAdd} />
        {fold && (
          <Button kind="quiet" onClick={fold.onFold} title={fold.title} aria-label={`Fold ${fold.count} tabs into one set`}>
            ⧉ {fold.count}
          </Button>
        )}
        {onSplit && (
          <Button kind="quiet" onClick={onSplit} title="Split into one tab per item">
            split
          </Button>
        )}
        <IconButton
          icon={maximized ? "restore" : "maximize"}
          label={maximized ? "Restore the panel, or press Esc" : "Full view, Esc returns"}
          onClick={onToggleMaximized}
        />
        <PanelMenu items={menu} label="More panel actions" />
        {onHide && <IconButton icon="close" label={panelToggleLabel(true, true)} onClick={onHide} />}
      </ButtonGroup>
    </header>
  );
}
