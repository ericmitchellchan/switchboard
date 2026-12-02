// The one button set: glass look, blue accent, the same API as Ky's so a part
// copied from Ky is a copy. Styles are the `kbtn` / `kgroup` / `kswitch`
// classes in styles/buttons.css; the tokens they read are in styles/global.css.
// A kind says how much a button matters:
//
//   main      the one thing this view is for. The only accent-filled shape, and
//             one per view: if a second action feels important it is standard,
//             because two filled shapes on one screen say nothing.
//   standard  every other action that has a word.
//   quiet     low-stakes, inside a row or a sentence. No shape until hover.
//
// `className` is for layout only (`ml-auto`, `w-full`), never for restyling,
// and `style` is not accepted at all. Any other button attribute (`data-*`,
// `aria-*`, `onKeyDown`, ...) passes through to the <button>.
//
// This is the only component file allowed a raw <button> (see
// lib/buttonGuard.test.ts): every other file draws a button through this one.

import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { Icon, type IconName } from "./icons";

type NativeButtonProps = Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  "className" | "children" | "type" | "title" | "style"
>;

const join = (...parts: Array<string | false | undefined>) => parts.filter(Boolean).join(" ");

/** The icon size every button in the set draws at; the stylesheet shrinks it
 *  for the small variants. */
const BUTTON_ICON_PX = 15;

export type ButtonKind = "main" | "standard" | "quiet";

export type ButtonProps = NativeButtonProps & {
  kind: ButtonKind;
  /** `sm` is 20px: for an action inside a sentence, a chip or a dense row. */
  size?: "sm" | "md" | "lg";
  /** Sets `aria-pressed` and the pressed look. Leave it out for a plain button. */
  pressed?: boolean;
  /** The action destroys something (ends a process, clears a list). A main
   *  button fills rose in place of the accent; any other kind takes rose ink.
   *  Ky's set has no such tone; this app's confirm dialogs need one, because
   *  Enter can confirm and the colour was the only warning. */
  danger?: boolean;
  title?: string;
  type?: "button" | "submit" | "reset";
  className?: string;
  children: ReactNode;
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { kind, size = "md", pressed, danger, type = "button", className, children, ...rest },
  ref,
) {
  return (
    <button
      // Before the spread, so a caller's own aria-pressed is not wiped by an
      // undefined `pressed`.
      aria-pressed={pressed}
      {...rest}
      ref={ref}
      type={type}
      className={join(
        "kbtn",
        `kbtn-${kind}`,
        danger && "kbtn-danger",
        size === "sm" && "kbtn-sm",
        size === "lg" && "kbtn-lg",
        className,
      )}
    >
      {children}
    </button>
  );
});

export type IconButtonProps = NativeButtonProps & {
  /** A named icon. `children` draws after it, or alone for a custom glyph. */
  icon?: IconName;
  /** Required: it is the tooltip and the accessible name, since there is no text. */
  label: string;
  /** `sm` is 20px with no shape until hover: for a remove mark inside a chip,
   *  a table row or a sentence, where a 28px glass circle would not fit. */
  size?: "sm" | "md" | "lg";
  pressed?: boolean;
  type?: "button" | "submit" | "reset";
  className?: string;
  children?: ReactNode;
};

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { icon, label, size = "md", pressed, type = "button", className, children, ...rest },
  ref,
) {
  return (
    <button
      {...rest}
      ref={ref}
      type={type}
      title={label}
      aria-label={label}
      aria-pressed={pressed}
      className={join(
        "kbtn",
        "kbtn-icon",
        size === "sm" && "kbtn-sm",
        size === "lg" && "kbtn-lg",
        className,
      )}
    >
      {icon && <Icon name={icon} size={BUTTON_ICON_PX} />}
      {children}
    </button>
  );
});

/** The capsule: several buttons on one glass shape. */
export function ButtonGroup({
  children,
  className,
  "aria-label": ariaLabel,
}: {
  children: ReactNode;
  className?: string;
  "aria-label"?: string;
}) {
  return (
    <div role="group" aria-label={ariaLabel} className={join("kgroup", className)}>
      {children}
    </div>
  );
}

/** The thin divider between buttons inside a ButtonGroup. */
export function GroupSeparator() {
  return <span role="separator" aria-orientation="vertical" className="kgroup-sep" />;
}

/** One control for every place a list is stepped through: previous, "2 of 5", next. */
export function Stepper({
  index,
  count,
  onPrev,
  onNext,
  prevLabel = "Previous",
  nextLabel = "Next",
}: {
  /** 0-based position; shown as index + 1. */
  index: number;
  count: number;
  onPrev: () => void;
  onNext: () => void;
  prevLabel?: string;
  nextLabel?: string;
}) {
  const alone = count < 2;
  return (
    <ButtonGroup>
      <IconButton icon="chevron-left" label={prevLabel} disabled={alone} onClick={onPrev} />
      <span className="kgroup-step" aria-live="polite">{`${index + 1} of ${count}`}</span>
      <IconButton icon="chevron-right" label={nextLabel} disabled={alone} onClick={onNext} />
    </ButtonGroup>
  );
}

export type RefreshState = "live" | "loading" | "paused";

const REFRESH_LABEL: Record<RefreshState, string> = {
  live: "Up to date. Click to reload.",
  loading: "Reloading",
  paused: "Paused. Click to reload.",
};

/**
 * Refresh as an icon, not a word. The corner dot says whether the page is kept
 * current by itself (live, accent), is reloading (the icon spins), or is not
 * following changes (paused, faint dot). A click reloads now.
 */
export function RefreshButton({
  state,
  onClick,
  label,
}: {
  state: RefreshState;
  onClick: () => void;
  label?: string;
}) {
  return (
    <IconButton
      icon="refresh"
      label={label ?? REFRESH_LABEL[state]}
      // While it reloads a click does nothing, but the button stays focusable.
      onClick={state === "loading" ? undefined : onClick}
      aria-busy={state === "loading" || undefined}
      aria-disabled={state === "loading" || undefined}
      data-state={state}
      className={join("kbtn-status", state === "loading" && "kbtn-spin")}
    >
      {state !== "loading" && (
        <span className={join("kdot", state === "paused" && "kdot-faint")} aria-hidden="true" />
      )}
    </IconButton>
  );
}

/** A small on/off switch. `label` is its accessible name. */
export function Switch({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="kswitch"
    />
  );
}
