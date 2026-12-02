// The "…" menu of the panel: one round button that opens a short list of
// actions (the panel's capsule and the page's title each carry one). The list
// is a popover, so it is drawn on the body: the trigger can sit inside a
// capsule, and a blurred capsule becomes the box that `position: fixed`
// children are placed in, which would lay the menu out against the capsule and
// clip it (the same reason the finding card is portalled).
//
// Esc and a click outside close it; the arrow keys walk the items; choosing an
// item closes it first, then runs it.

import { useCallback, useEffect, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { Button, IconButton } from "./Buttons";

export type PanelMenuItem = {
  /** The label, and the key. */
  label: string;
  /** Tooltip: what the item does, or why it is not available. */
  hint?: string;
  disabled?: boolean;
  onSelect: () => void;
};

const MENU_WIDTH = 224;
const ITEM_HEIGHT = 28;

/** Does a scroll (seen in the capture phase, from anywhere) close the open
 *  menu? Not when it came from inside the menu, and not from a terminal: an
 *  xterm viewport scrolls with every line of output and moves nothing the
 *  menu floats over. */
export function scrollClosesMenu(
  target: unknown,
  menu: { contains(node: Node): boolean } | null
): boolean {
  const el = target as { closest?: (selector: string) => unknown } | null;
  if (menu && target && menu.contains(target as Node)) return false;
  if (el && typeof el.closest === "function" && el.closest(".xterm") !== null) return false;
  return true;
}

export function PanelMenu({
  items,
  label,
  size = "md",
}: {
  items: readonly PanelMenuItem[];
  /** The trigger's tooltip and accessible name, and the menu's. */
  label: string;
  size?: "sm" | "md";
}) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const close = useCallback(() => {
    setOpen(false);
    setPos(null);
  }, []);

  const toggle = () => {
    if (open) {
      close();
      return;
    }
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const height = items.length * ITEM_HEIGHT + 14;
    // Flip up when it would run off the bottom; clamp so it never leaves the
    // window sideways.
    const top = rect.bottom + 4 + height > window.innerHeight ? rect.top - 4 - height : rect.bottom + 4;
    const left = Math.max(8, Math.min(rect.right - MENU_WIDTH, window.innerWidth - MENU_WIDTH - 8));
    setPos({ top: Math.max(8, top), left });
    setOpen(true);
  };

  // Focus the first enabled item once the menu is on screen.
  useEffect(() => {
    if (!open) return;
    menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]:not(:disabled)')?.focus();
  }, [open, pos]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (menuRef.current?.contains(target) || triggerRef.current?.contains(target)) return;
      close();
    };
    // A scroll of the page would leave the menu floating over an unrelated
    // row; one inside the menu or a terminal's output does not move its place.
    const onScroll = (e: Event) => {
      if (scrollClosesMenu(e.target, menuRef.current)) close();
    };
    document.addEventListener("mousedown", onDown, true);
    document.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("mousedown", onDown, true);
      document.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", close);
    };
  }, [open, close]);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (e.key === "Escape") {
      e.preventDefault();
      close();
      triggerRef.current?.focus();
      return;
    }
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const nodes = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('[role="menuitem"]:not(:disabled)'));
    const at = nodes.indexOf(document.activeElement as HTMLElement);
    const next = nodes[(at + (e.key === "ArrowDown" ? 1 : -1) + nodes.length) % nodes.length];
    next?.focus();
  };

  return (
    <>
      <IconButton
        ref={triggerRef}
        icon="ellipsis"
        size={size}
        label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={toggle}
      />
      {open &&
        pos &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-label={label}
            className="kpop"
            onKeyDown={onKeyDown}
            // The portal's events travel the component tree, up to whatever
            // the trigger sits in; the menu's own clicks stay here.
            onClick={(e) => e.stopPropagation()}
            style={{
              position: "fixed",
              top: pos.top,
              left: pos.left,
              width: MENU_WIDTH,
              zIndex: 240,
              display: "flex",
              flexDirection: "column",
              gap: 2,
            }}
          >
            {items.map((item) => (
              <Button
                key={item.label}
                kind="quiet"
                role="menuitem"
                className="w-full justify-start"
                disabled={item.disabled}
                title={item.hint}
                onClick={() => {
                  close();
                  item.onSelect();
                }}
              >
                {item.label}
              </Button>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
}
