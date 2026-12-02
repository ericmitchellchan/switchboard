// One thread row of the side menu, as a plain view: no store, no hooks, so a
// static render shows exactly what a person sees. ThreadsSection owns the state
// (hover for the menu, rename, revive) and hands it in.
//
// Ky's row: 28px, a rounded-full pill, 13px at weight 500. The NAME takes the
// whole row; the repo is not on it (it is in the tooltip, under the full
// title). The open thread is a filled pill, a thread that waits on the person
// carries a short amber "reply" at the right, and the `…` menu appears on
// hover. The look is the `.srow` rules in global.css.

import type { ReactNode } from "react";
import { PulsingDot } from "./PulsingDot";

/** The row's tooltip: the full title, then the repo it works in. */
export function threadRowTooltip(title: string, repo: string): string {
  return repo.length > 0 && repo !== title ? `${title}\n${repo}` : title;
}

const join = (...parts: Array<string | false | undefined>) => parts.filter(Boolean).join(" ");

export function ThreadRowView({
  title,
  repo,
  active,
  dotColor,
  pulse,
  reply,
  unread,
  booting,
  menu,
  menuOpen,
  onClick,
  onDoubleClick,
}: {
  title: string;
  /** The repo folder name — tooltip only, never drawn on the row. */
  repo: string;
  /** The thread on screen: the filled pill. */
  active: boolean;
  dotColor: string;
  /** Amber pulse: the thread is waiting on the person. */
  pulse: boolean;
  /** The reply mark's tooltip, or null when the thread is not waiting on the
   *  person (no mark). */
  reply: string | null;
  /** Unread cross-thread posts (`N ↓`). */
  unread: number;
  /** The revive-boot window. */
  booting: boolean;
  /** The `…` trigger; shown on hover and while its menu is open. */
  menu: ReactNode;
  menuOpen: boolean;
  onClick: () => void;
  onDoubleClick: () => void;
}) {
  return (
    // raw-button: a side-menu thread row (dot, name, a reply mark, a hover menu), not an action with a word on it
    <button
      type="button"
      className={join("srow", active && "is-on", menuOpen && "is-menu")}
      aria-current={active ? "true" : undefined}
      title={threadRowTooltip(title, repo)}
      onClick={onClick}
      onDoubleClick={(e) => {
        // Double-click renames. The single click before it has already run
        // (open or revive), which is harmless in both directions.
        e.preventDefault();
        onDoubleClick();
      }}
    >
      <span className="srow-dot">
        <PulsingDot color={dotColor} pulse={pulse} size={6} />
      </span>
      <span className="srow-name">{title}</span>
      {unread > 0 && (
        <span className="srow-chip" title={`${unread} unread post${unread === 1 ? "" : "s"} from other threads`}>
          {unread} ↓
        </span>
      )}
      {booting ? (
        <span className="srow-chip">booting…</span>
      ) : reply !== null ? (
        <span className="srow-reply" title={reply}>
          reply
        </span>
      ) : null}
      <span className="srow-menu">{menu}</span>
    </button>
  );
}
