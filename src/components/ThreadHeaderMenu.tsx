// The thread header's `…` menu: what the header no longer has room to print
// (the repo and the working folder, which the old session header showed in
// 9.5px) and the one window action that belongs to the terminal, floating it.
// A popover opened from a capsule renders through a portal to document.body:
// the capsule sits on a blurred glass shape, which would otherwise become the
// popover's containing block.

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import { createPortal } from "react-dom";
import { T } from "../lib/typeScale";
import { Button, IconButton } from "./Buttons";

const MENU_WIDTH = 288;

/** The menu's items, the ones the arrow keys walk. */
const MENU_ITEMS = '[role="menuitem"]:not(:disabled)';

/** Where an arrow key sends focus among the items: the next or previous one,
 *  wrapping; Home and End go to the ends. Null for any other key or no items.
 *  With focus on none of them (the box itself) Down lands on the first and Up
 *  on the last. */
export function menuKeyTarget<T>(key: string, items: ArrayLike<T>, active: unknown): T | null {
  const n = items.length;
  if (n === 0) return null;
  const at = Array.prototype.indexOf.call(items, active) as number;
  if (key === "ArrowDown") return items[at < 0 ? 0 : (at + 1) % n];
  if (key === "ArrowUp") return items[at < 0 ? n - 1 : (at - 1 + n) % n];
  if (key === "Home") return items[0];
  if (key === "End") return items[n - 1];
  return null;
}

/** The menu's content, with no portal and no position, so a static render can
 *  show what a person reads in it. */
export function ThreadHeaderMenuBody({
  repo,
  workingDir,
  onCopyPath,
  onFloat,
}: {
  repo: string;
  workingDir: string;
  onCopyPath: () => void;
  /** Float the terminal; absent when no session is focused. */
  onFloat?: () => void;
}) {
  return (
    <>
      <div style={{ padding: "4px 8px 6px" }}>
        <div style={{ ...T.label, color: "var(--text-muted)" }}>Repo</div>
        <div style={{ ...T.body, color: "var(--text-primary)" }}>{repo || "No repo"}</div>
      </div>
      <div style={{ padding: "4px 8px 6px" }}>
        <div style={{ ...T.label, color: "var(--text-muted)" }}>Folder</div>
        <div
          title={workingDir}
          style={{
            ...T.mono,
            // mono: the session's working directory, a path
            fontFamily: "var(--font-mono)",
            color: "var(--text-secondary)",
            wordBreak: "break-all",
          }}
        >
          {workingDir}
        </div>
      </div>
      <div role="menu" aria-label="Thread actions" style={{ display: "flex", flexDirection: "column", gap: 2, paddingTop: 4 }}>
        <Button kind="quiet" role="menuitem" onClick={onCopyPath} className="w-full justify-start">
          Copy folder path
        </Button>
        {onFloat && (
          <Button
            kind="quiet"
            role="menuitem"
            onClick={onFloat}
            title="Open or close the floating always-on-top window (Ctrl+Shift+O)"
            className="w-full justify-start"
          >
            Float the terminal
          </Button>
        )}
      </div>
    </>
  );
}

function MenuPopover({
  anchor,
  onClose,
  children,
}: {
  anchor: RefObject<HTMLButtonElement>;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);

  // Under the trigger, right edges aligned (the capsule is at the header's
  // right end); re-measured on resize. `position: fixed` because the pane
  // beneath scrolls and clips.
  useLayoutEffect(() => {
    const measure = () => {
      const r = anchor.current?.getBoundingClientRect();
      if (!r) return;
      setPos({
        top: r.bottom + 6,
        left: Math.max(8, Math.min(r.right - MENU_WIDTH, window.innerWidth - MENU_WIDTH - 8)),
      });
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [anchor]);

  // Focus the first action once the menu is on screen (the box itself when it
  // has none).
  useEffect(() => {
    if (!pos) return;
    const first = boxRef.current?.querySelector<HTMLElement>(MENU_ITEMS);
    (first ?? boxRef.current)?.focus();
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

  if (!pos) return null;
  return createPortal(
    <div
      ref={boxRef}
      tabIndex={-1}
      // The popover holds the repo and folder as text and the actions as a menu.
      role="dialog"
      aria-label="Thread details"
      onKeyDown={(e) => {
        // Esc here closes the menu, not the app's Esc (full view, search), and
        // hands focus back to the button that opened it.
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          onClose();
          anchor.current?.focus();
          return;
        }
        const to = menuKeyTarget(e.key, e.currentTarget.querySelectorAll<HTMLElement>(MENU_ITEMS), document.activeElement);
        if (!to) return;
        e.preventDefault();
        to.focus();
      }}
      className="kpop"
      style={{
        position: "fixed",
        top: pos.top,
        left: pos.left,
        width: MENU_WIDTH,
        zIndex: 230,
        outline: "none",
      }}
    >
      {children}
    </div>,
    document.body
  );
}

/** The `…` button and its menu. Goes inside the header's capsule. */
export function ThreadHeaderMenu({
  repo,
  workingDir,
  onFloat,
}: {
  repo: string;
  workingDir: string;
  onFloat?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLButtonElement>(null);
  const close = () => setOpen(false);
  return (
    <>
      <IconButton
        ref={anchor}
        icon="ellipsis"
        label="Thread actions"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      />
      {open && (
        <MenuPopover anchor={anchor} onClose={close}>
          <ThreadHeaderMenuBody
            repo={repo}
            workingDir={workingDir}
            onCopyPath={() => {
              void navigator.clipboard?.writeText(workingDir).catch(() => {});
              close();
            }}
            onFloat={
              onFloat
                ? () => {
                    close();
                    onFloat();
                  }
                : undefined
            }
          />
        </MenuPopover>
      )}
    </>
  );
}
