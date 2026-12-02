// WHAT THE CHAT BAR DRAWS. A tall rounded input (at least 58px, growing with the
// text to a cap) and one row under it: attach at the left, the Chat / Terminal
// switch, and Hide at the far right. The switch lives here, not floating over
// the terminal, so the pane carries no control of its own. The key hints that
// used to sit beside the input are the placeholder and the input's tooltip.
//
// Pure: every behaviour (send, paste, history, the file picker) is handed in by
// `Composer`, which holds the state. It is its own file so a static render can
// test the markup without pulling in the terminal.

import type { ChangeEventHandler, ClipboardEventHandler, KeyboardEventHandler, Ref } from "react";
import { formatAttachmentSize, type ComposerAttachment } from "../lib/composer";
import { Button, ButtonGroup, IconButton } from "./Buttons";
import "../styles/composer.css";

// Two lines tall at least (the stylesheet's `min-height` says the same 58),
// growing with the text to a cap, then scrolling. The height is computed from
// the scroll height rather than measured from a rendered glyph, so the pane's
// height change is a single deterministic step.
const MIN_HEIGHT = 58;
const MAX_HEIGHT = 200;
/** Never more than this share of the window, so a short window keeps its terminal. */
const MAX_VIEWPORT_SHARE = 0.4;

/** The input's height for a given content height: between the floor and the
 *  cap (the cap is also bounded by the window), and whether it must scroll.
 *  Pure; exported for tests. */
export function composerInputHeight(
  scrollHeight: number,
  viewportHeight: number,
): { height: number; scroll: boolean } {
  const cap = Math.max(MIN_HEIGHT, Math.min(MAX_HEIGHT, Math.floor(viewportHeight * MAX_VIEWPORT_SHARE)));
  return { height: Math.min(Math.max(scrollHeight, MIN_HEIGHT), cap), scroll: scrollHeight > cap };
}

export const COMPOSER_PLACEHOLDER = "Ask anything… (↵ to send · ⇧↵ for newline)";
const HINT_TITLE =
  "The composer sends prose. Control keys — Ctrl+C, arrow-key navigation — belong to the terminal: click it to use them. Esc hands the keyboard to the terminal.";

export type ComposerView = "chat" | "terminal";

/** Chat / Terminal as one glass capsule of two pressed buttons. The pressed one
 *  is the view that is showing. */
export function ViewSwitch({ view, onChange }: { view: ComposerView; onChange: (view: ComposerView) => void }) {
  return (
    <ButtonGroup aria-label="View">
      <Button
        kind="quiet"
        pressed={view === "chat"}
        onClick={() => onChange("chat")}
        title="Read this thread as a chat (the setting applies to every thread)"
      >
        Chat
      </Button>
      <Button
        kind="quiet"
        pressed={view === "terminal"}
        onClick={() => onChange("terminal")}
        title="Show the live terminal (the setting applies to every thread)"
      >
        Terminal
      </Button>
    </ButtonGroup>
  );
}

export interface ComposerBarProps {
  sessionId: string;
  value: string;
  error: string | null;
  attachments: readonly ComposerAttachment[];
  /** Which view is showing; leave it out where there is no chat to switch to. */
  view?: ComposerView;
  onViewChange?: (view: ComposerView) => void;
  isOver?: boolean;
  dropRef?: Ref<HTMLDivElement>;
  textareaRef?: Ref<HTMLTextAreaElement>;
  onChange?: ChangeEventHandler<HTMLTextAreaElement>;
  onKeyDown?: KeyboardEventHandler<HTMLTextAreaElement>;
  onPasteCapture?: ClipboardEventHandler<HTMLTextAreaElement>;
  onAttach?: () => void;
  onRemoveAttachment?: (path: string) => void;
  onHide?: () => void;
}

export function ComposerBar({
  sessionId,
  value,
  error,
  attachments,
  view,
  onViewChange,
  isOver,
  dropRef,
  textareaRef,
  onChange,
  onKeyDown,
  onPasteCapture,
  onAttach,
  onRemoveAttachment,
  onHide,
}: ComposerBarProps) {
  return (
    <div ref={dropRef} className={isOver ? "kcomposer is-over" : "kcomposer"}>
      {attachments.length > 0 && (
        <div className="kcomposer-chips">
          {attachments.map((a) => (
            <span key={a.path} title={a.path} className="kcomposer-chip">
              <span className="kcomposer-chip-name">{a.name}</span>
              {a.size !== undefined && <span>{formatAttachmentSize(a.size)}</span>}
              <IconButton
                icon="close"
                size="sm"
                onClick={() => onRemoveAttachment?.(a.path)}
                label={`Remove ${a.name}`}
              />
            </span>
          ))}
        </div>
      )}
      <textarea
        ref={textareaRef}
        className="kcomposer-input"
        data-composer-session={sessionId}
        value={value}
        onChange={onChange}
        onKeyDown={onKeyDown}
        onPasteCapture={onPasteCapture}
        rows={2}
        spellCheck={false}
        placeholder={COMPOSER_PLACEHOLDER}
        title={HINT_TITLE}
        style={{ maxHeight: MAX_HEIGHT }}
      />
      <div className="kcomposer-row">
        <IconButton icon="plus" onClick={onAttach} label="Attach a file" />
        {view && onViewChange && <ViewSwitch view={view} onChange={onViewChange} />}
        <span
          className={error ? "kcomposer-note is-error" : "kcomposer-note"}
          role="status"
          title={error ?? undefined}
        >
          {error}
        </span>
        <Button kind="quiet" onClick={onHide} title="Hide the composer (Ctrl+Shift+M)">
          Hide
        </Button>
      </div>
    </div>
  );
}
