// THE OPTION ROW (post-0.5.0, SWIT-54) — one choice of a question, drawn as
// MULTIPLE CHOICE. Shared by the `? question` tab (QuestionView) and Home's
// Needs-you block, so an option reads the same wherever the question is
// answered from.
//
// Eric on 0.5.0's plain-text rows: "I couldn't even tell. I thought this was
// just a list. It should be like a multiple choice or something." So the row
// carries a leading RADIO GLYPH column — the kit's 14px text-glyph column
// (PageView's GLYPH): `○` resting in `--text-dim`, `●` in `--text-primary` on
// hover / focus and on the option that is being sent. No new colour, no radio
// input element: the row is still the target (kit list row), the glyph says
// what kind of target it is. Option text is `--text-primary` — an option is
// the thing to read, not meta.
//
// Keys: the host walks rows with ↑/↓; Enter (native button activation) and
// Space (handled here on keydown so the row does not wait for keyup) pick.
//
// SWIT-77 (Ky's CC-721): `keepFocus` makes a CLICK on the row leave focus
// where it is (mousedown preventDefault) — the page's batch saves a typed
// answer on blur, and a chip click must not blur the box under it. The row
// still lights on hover; only the focus bar needs the keyboard then.
//
// `card` draws the same option as the page's Decide card (Ky's): a glass card,
// the chosen one ringed in the accent, the recommended one carrying its reason.

import { useState } from "react";
import type { CSSProperties } from "react";
import { T } from "../../lib/typeScale";

/** kit: list row (content-body variant, `5px 8px`). */
const OPTION_ROW: CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: 8,
  width: "100%",
  padding: "5px 8px",
  background: "none",
  border: "none",
  boxShadow: "none",
  color: "var(--text-primary)",
  ...T.caption,
  textAlign: "left",
  cursor: "pointer",
  outline: "none",
};

/** kit: the row's leading glyph column — fixed, so labels align. */
const GLYPH: CSSProperties = {
  flex: "none",
  width: 14,
  color: "var(--text-dim)",
};

/** The page's Decide card (Ky's option): a glass card per option, the chosen
 *  one ringed in the accent, the recommended one carrying its reason. */
const CARD_ROW: CSSProperties = {
  display: "block",
  width: "100%",
  padding: "10px 13px",
  borderRadius: 10,
  border: "1px solid var(--sheet-border)",
  background: "var(--glass-bg)",
  color: "var(--text-secondary)",
  ...T.body,
  textAlign: "left",
  cursor: "pointer",
};

export function OptionRow({
  label,
  isDefault,
  disabled,
  chosen = false,
  keepFocus = false,
  card = false,
  recommended,
  onPick,
}: {
  label: string;
  isDefault: boolean;
  disabled: boolean;
  /** The option being sent right now, or the one the page holds as the
   *  answer — draws `●`. */
  chosen?: boolean;
  /** A click must not move focus (the host saves a text box on blur). */
  keepFocus?: boolean;
  /** Draw the option as a glass card (the page's Decide), not a list row. */
  card?: boolean;
  /** Card only: this is the agent's recommendation. `why` is its reason, or
   *  null when it gave none. Absent = not the recommended one. */
  recommended?: { why: string | null };
  onPick: () => void;
}) {
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  const lit = hover || focus || chosen;
  if (card) {
    return (
      // raw-button: a listbox option card that spans the question, not an action button
      <button
        type="button"
        role="option"
        aria-selected={chosen}
        data-kit-row=""
        disabled={disabled}
        onClick={onPick}
        onMouseDown={keepFocus ? (e) => e.preventDefault() : undefined}
        onMouseEnter={() => setHover(true)}
        onMouseLeave={() => setHover(false)}
        style={{
          ...CARD_ROW,
          background: hover && !chosen ? "var(--glass-bg-hover)" : "var(--glass-bg)",
          ...(chosen
            ? { borderColor: "var(--acc)", boxShadow: "inset 0 0 0 1px var(--acc)", fontWeight: 600, color: "var(--text-primary)" }
            : null),
          opacity: disabled && !chosen ? 0.5 : 1,
        }}
      >
        <span style={{ overflowWrap: "anywhere" }}>{label}</span>
        {recommended && (
          <span style={{ ...T.bodySm, display: "block", fontWeight: 400, color: "var(--text-secondary)", overflowWrap: "anywhere" }}>
            Recommended.{recommended.why ? ` ${recommended.why}` : ""}
          </span>
        )}
      </button>
    );
  }
  return (
    // raw-button: a listbox option row that spans the question card, not an action button
    <button
      type="button"
      role="option"
      aria-selected={focus || chosen}
      data-kit-row=""
      disabled={disabled}
      onClick={onPick}
      onMouseDown={keepFocus ? (e) => e.preventDefault() : undefined}
      onKeyDown={(e) => {
        if (e.key === " ") {
          e.preventDefault();
          if (!disabled) onPick();
        }
      }}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      onFocus={() => setFocus(true)}
      onBlur={() => setFocus(false)}
      style={{
        ...OPTION_ROW,
        background: hover || focus ? "var(--bg-active)" : "none",
        boxShadow: focus ? "inset 2px 0 0 var(--text-primary)" : "none",
        opacity: disabled && !chosen ? 0.4 : 1,
      }}
    >
      <span style={{ ...GLYPH, color: lit ? "var(--text-primary)" : "var(--text-dim)" }}>
        {lit ? "●" : "○"}
      </span>
      <span style={{ flex: 1, minWidth: 0 }}>{label}</span>
      {isDefault && (
        <span style={{ ...T.caption, flex: "none", color: "var(--text-dim)" }}>default</span>
      )}
    </button>
  );
}
