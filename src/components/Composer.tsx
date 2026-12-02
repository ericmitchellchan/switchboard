// THE COMPOSER (increment D) — a prose input at the bottom of one terminal
// pane, addressing that pane's session.
//
// Scope, from Decision 3: this box handles PROSE. Ctrl+C, Esc, arrow-key TUI
// navigation and every other control character stay the terminal's job — click
// into it for those. Nothing here proxies a control character, and the wire
// format (lib/composer.composeSend) strips them out of composed text rather
// than forwarding them.
//
// PASTE (the rule, revised for SWIT-59). Dictation is the motivating case:
// Wispr Flow injects by PASTING, and the browser's native paste into a
// textarea inserts the text exactly once. xterm's clipboard path needed
// explicit rules to avoid double-pasting precisely because it intercepts; a
// textarea that does not intercept has nothing to get wrong. So the ONE paste
// handler below is a CAPTURE-phase filter that acts on clipboard items whose
// `kind === "file"` ONLY (a screenshot, a copied PDF): those it stages as
// attachments and preventDefaults — nothing sensible could be inserted for a
// file anyway. A paste with no file item returns before touching the event,
// so plain text — dictation included — still reaches the textarea untouched
// and lands once. A MIXED clipboard (Excel-style: a `text/plain` item beside
// an image rendering of the same cells) is TEXT — files are attached only
// when there is no text item; otherwise the paste falls through whole. Do not
// widen it to text; do not add a second handler.
//
// Two paste routes end here. This handler sees every paste the WEBVIEW sees
// (right-click Paste, Shift+Insert). Ctrl+V does NOT reach it: the global
// hotkey (lib.rs, RegisterHotKey) consumes the keystroke before WebView2 and
// re-delivers the clipboard as an app event — text as `clipboard-paste`
// (App inserts it into the focused textarea), an image as
// `clipboard-paste-image`. App routes the IMAGE (0.5.2): the composer whose
// textarea holds focus (`data-composer-session`) takes it; else the FOCUSED
// PANE's session takes it IF its composer is visible, and that textarea is
// then focused so the next paste or keystroke lands visibly; with no visible
// composer the image is dropped and the log says why.
//
// ATTACHMENTS. Chips sit in a row ABOVE the textarea that exists only while
// there is at least one chip — never a permanent empty bar. Its appearance is
// a height change like the box growing: the pane gets shorter over the pinned
// terminal grid (SWIT-103) and keeps the content's bottom in view. Nothing
// here — or anywhere — resizes the terminal for it.
//
// THE BAR. A tall rounded input (at least 58px, growing with the text to a
// cap) and one row under it: attach at the left, the Chat / Terminal switch,
// and Hide at the far right. The switch lives here, not floating over the
// terminal, so the pane carries no control of its own. The key hints that used
// to sit beside the input are the placeholder and the input's tooltip. What is
// drawn is `ComposerBar` (ComposerBar.tsx, pure, so a static render can test
// it); `Composer` holds the state and the send.

import { useCallback, useEffect, useRef, useState } from "react";
import { open as openFileDialog } from "@tauri-apps/plugin-dialog";
import { writeToSession } from "../lib/ipc";
import { bracketedPasteModeOf, getTerminal, landTerminalAtPrompt } from "../lib/terminal";
import { findThreadBySessionId, markChatStarted, getThreadActions } from "../lib/threadStore";
import { saveThreadsToDisk } from "../lib/workspace";
import { log } from "../lib/logger";
import {
  DRAFT_INDEX,
  attachmentAgentBlock,
  composeMessage,
  composeSend,
  deliverComposed,
  TypedNotSentError,
  parseThreadPost,
  getComposerDraft,
  getSendHistory,
  hideComposer,
  recordSend,
  removeComposerAttachment,
  setComposerDraft,
  shouldNavigateHistory,
  stepHistory,
  useComposerAttachments,
} from "../lib/composer";
import { isChatShownFor } from "../lib/chatView";
import { pickPastedFiles, stagePastedFiles, stagePaths } from "../lib/attachments";
import { useFileDropZone } from "../hooks/useFileDropZone";
import { ComposerBar, composerInputHeight, type ComposerView } from "./ComposerBar";

const STILL_SENDING = "Still sending the last one — Enter again in a moment.";

export function Composer({
  sessionId,
  view,
  onViewChange,
}: {
  sessionId: string;
  /** Which view is showing, when the thread has a chat to switch to. */
  view?: ComposerView;
  onViewChange?: (view: ComposerView) => void;
}) {
  const [value, setValue] = useState(() => getComposerDraft(sessionId));
  const [error, setError] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const attachments = useComposerAttachments(sessionId);

  // Refs, not state, for everything an async send or a key handler reads: the
  // same stale-closure rule the PTY callbacks follow elsewhere in this app.
  const valueRef = useRef(value);
  valueRef.current = value;
  const inFlightRef = useRef(false);
  // DRAFT_INDEX while composing; an index into the send history while browsing
  // it with ↑/↓. `draftRef` holds what was in the box when browsing started so
  // ↓ can put it back.
  const historyIndexRef = useRef(DRAFT_INDEX);
  const draftRef = useRef("");

  // Drop a file anywhere on the composer to attach it (the webview drag-drop
  // event; HTML5 drop never fires under Tauri — see hooks/useFileDropZone).
  const drop = useFileDropZone<HTMLDivElement>((paths) => {
    stagePaths(sessionId, paths);
    setError(null);
    textareaRef.current?.focus();
  });

  // Auto-grow. Height is set imperatively (not via rows) so the box tracks
  // wrapped lines too. The pane gets shorter over the pinned terminal grid
  // (SWIT-103) exactly as a divider drag makes it narrower: the pane's
  // ResizeObserver keeps the content's bottom in view and resyncs the scroll
  // range, and nothing resizes the terminal. There is no resize logic here,
  // and there must not be.
  useEffect(() => {
    const ta = textareaRef.current;
    if (!ta) return;
    ta.style.height = "0px";
    const { height, scroll } = composerInputHeight(ta.scrollHeight, window.innerHeight);
    ta.style.height = `${height}px`;
    ta.style.overflowY = scroll ? "auto" : "hidden";
  }, [value]);

  // Stash the unsent draft on unmount. Panes are remounted by things that are
  // not "the user is done" — splitting, unsplitting, moving a tab — and losing
  // half a dictated message to a layout change would be the same class of bug
  // as swallowing a failed send. (Attachments need no stash: they live in the
  // store from the moment they are staged.)
  useEffect(() => {
    return () => {
      setComposerDraft(sessionId, valueRef.current);
    };
  }, [sessionId]);

  const send = useCallback(async () => {
    if (inFlightRef.current) {
      // The previous message's Enter is still waiting out its settle (up to
      // 3 s after a big paste). Say so — a silently ignored Enter reads as
      // the very bug this wait fixes. The text stays in the box.
      if (valueRef.current.trim().length > 0) setError(STILL_SENDING);
      return;
    }
    const text = valueRef.current;
    const paths = attachments.map((a) => a.path);

    // `@thread …` (SWIT-52): a message addressed to ANOTHER thread. Resolved
    // + delivered by App through the actions bridge — nothing is typed into
    // THIS terminal, and a resolution failure keeps the text right here. The
    // Read block rides along: the paths are absolute, so the other thread's
    // agent can open them just the same.
    const post = parseThreadPost(text);
    if (post) {
      const actions = getThreadActions();
      if (!actions) return;
      inFlightRef.current = true;
      try {
        const confirmation = await actions.postToThread(
          sessionId,
          post.target,
          post.body + attachmentAgentBlock(paths)
        );
        setError(`→ ${confirmation}`);
        if (valueRef.current === text) {
          setValue("");
          setComposerDraft(sessionId, "");
        }
        for (const p of paths) removeComposerAttachment(sessionId, p);
        recordSend(sessionId, text);
        historyIndexRef.current = DRAFT_INDEX;
        draftRef.current = "";
      } catch (err) {
        setError(
          `@post failed: ${err instanceof Error ? err.message : String(err)} — your text is still here`
        );
      } finally {
        inFlightRef.current = false;
        textareaRef.current?.focus();
      }
      return;
    }

    const composed = composeSend(composeMessage(text, paths), {
      // Read through the helper: mid-rewrite the reset reads it OFF (SWIT-103).
      bracketed: bracketedPasteModeOf(sessionId),
    });
    // Empty / whitespace-only and nothing attached: a no-op. Never a bare Enter.
    if (!composed) return;

    inFlightRef.current = true;
    try {
      // SWIT-99: the text, a settle wait, then the Enter as ITS OWN write —
      // an Enter in the same write as the text is eaten by claude's paste
      // detection (see composer.composeSend). Keyed by session, so nothing
      // else typed into this terminal lands between the two.
      await deliverComposed((data) => writeToSession(sessionId, data), composed, {
        key: sessionId,
        onTyped: () => {
          setError(null);
          recordSend(sessionId, text);
          historyIndexRef.current = DRAFT_INDEX;
          draftRef.current = "";
          // Clear only what we actually sent, and as soon as it is TYPED (the
          // settle wait can run seconds for a big paste, and a box still
          // holding sent text invites a second send). Anything typed (or
          // dictated) during the round trip is a NEW draft and must survive.
          // Chips are cleared by PATH for the same reason — one staged
          // mid-flight is the next message's.
          if (valueRef.current === text) {
            setValue("");
            setComposerDraft(sessionId, "");
          }
          for (const p of paths) removeComposerAttachment(sessionId, p);
          // A composer send bypasses xterm's scroll-on-input, so take the
          // reader to the prompt ourselves — xterm's history and, on a pane
          // shorter than the pinned grid, the pane too (SWIT-103) — so the
          // echoed message is in view.
          landTerminalAtPrompt(sessionId);
          // Focus comes back HERE, not after the settle: seconds later the
          // user may be in another field, and pulling focus out of it would
          // commit whatever that field saves on blur.
          textareaRef.current?.focus();
        },
      });
    } catch (err) {
      // NEVER silently swallow a message. Nothing written: the text stays
      // exactly where it is. Text written but not the Enter: it is sitting in
      // the terminal's input, and the box says where to finish the send.
      const typed = err instanceof TypedNotSentError;
      log.error(`Composer send failed session=${sessionId} typed=${typed}: ${err}`);
      setError(
        typed
          ? "Typed, but not sent — press Enter in the terminal."
          : "Send failed — your text is still here. Retry, or type into the terminal."
      );
      inFlightRef.current = false;
      return;
    }
    inFlightRef.current = false;
    setError((e) => (e === STILL_SENDING ? null : e));

    // Decision 4 — chatStarted is marked EXPLICITLY here. `writeToSession`
    // bypasses the input detector on purpose (feeding IPC writes back in
    // re-opens the false-positive class T5 removed: a shell command typed after
    // Ctrl+C'ing claude would falsely mark the thread started). A composer send
    // is unambiguous user intent, so it sets the flag directly. The detector is
    // untouched — typing into the terminal still flips the flag through it.
    //
    // ONE HONEST GAP, and it is a HINT, not the T5 class: Ctrl+Shift+M can
    // force a composer onto a plain shell whose session is still BOUND to a
    // dead thread, and a send there marks that thread started even though the
    // text went to a shell prompt. Nothing downstream believes it — the revive
    // decision reads DISK GROUND TRUTH (claude_session_exists), which is
    // exactly why T5 demoted this field to a hint — but the row's chip can read
    // "resume" until the next launch re-syncs it. Gating on liveness would mean
    // re-deriving "is claude actually running" here, which is the detector this
    // path deliberately does not re-open. Left as-is, documented, and it
    // self-heals at the next launch.
    const thread = findThreadBySessionId(sessionId);
    if (thread && !thread.chatStarted) {
      log.info(`Composer send — chatStarted id=${thread.id}`);
      markChatStarted(thread.id);
      // Same critical-field flush as the detector path: losing chatStarted to a
      // crash inside the 30s periodic window would relaunch instead of resume.
      void saveThreadsToDisk();
    }
  }, [sessionId, attachments]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      // Enter sends; Shift+Enter inserts a newline (the default, so it falls
      // through untouched). An IME composition Enter is a candidate commit, not
      // a send.
      if (
        e.key === "Enter" &&
        !e.shiftKey &&
        !e.ctrlKey &&
        !e.altKey &&
        !e.metaKey &&
        !e.nativeEvent.isComposing
      ) {
        e.preventDefault();
        void send();
        return;
      }

      if (e.key === "ArrowUp" || e.key === "ArrowDown") {
        const ta = e.currentTarget;
        const direction = e.key === "ArrowUp" ? "older" : "newer";
        if (
          !shouldNavigateHistory({
            direction,
            inHistory: historyIndexRef.current !== DRAFT_INDEX,
            value: ta.value,
            selectionStart: ta.selectionStart,
            selectionEnd: ta.selectionEnd,
          })
        ) {
          return; // the caret's arrow, not history's
        }
        const history = getSendHistory(sessionId);
        const next = stepHistory(history.length, historyIndexRef.current, direction);
        if (next === null) return; // nowhere to go — leave the key alone
        e.preventDefault();
        if (historyIndexRef.current === DRAFT_INDEX) draftRef.current = ta.value;
        historyIndexRef.current = next;
        const recalled = next === DRAFT_INDEX ? draftRef.current : history[next];
        setValue(recalled);
        // Caret to the end, like every shell's history recall. After the
        // controlled re-render, hence the frame delay.
        requestAnimationFrame(() => {
          const el = textareaRef.current;
          if (el) el.setSelectionRange(el.value.length, el.value.length);
        });
        return;
      }

      if (e.key === "Escape") {
        // NOT proxied — nothing is written. Escape hands FOCUS back to the
        // terminal, which is where Escape actually means something (Decision 3)
        // — except under the chat view (SWIT-117), where the terminal is
        // hidden and focus stays here.
        e.preventDefault();
        if (!isChatShownFor(sessionId)) getTerminal(sessionId)?.terminal.focus();
      }
    },
    [send, sessionId]
  );

  const handleChange = useCallback((e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setValue(e.target.value);
    // Editing ends history browsing and hands ↑/↓ back to the caret.
    historyIndexRef.current = DRAFT_INDEX;
    setError(null);
  }, []);

  // The file-only paste filter — see the header. Files are taken SYNCHRONOUSLY
  // (clipboardData is void after the first await) and the event is claimed
  // only when there is at least one AND no text item rides beside them; a
  // mixed clipboard is text and falls through untouched.
  const handlePasteCapture = useCallback(
    (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
      const items = e.clipboardData?.items;
      if (items && Array.from(items).some((it) => it.kind === "string" && it.type === "text/plain")) return;
      const picked = pickPastedFiles(items);
      if (picked.length === 0) return;
      e.preventDefault();
      e.stopPropagation();
      void stagePastedFiles(sessionId, picked).then((result) => {
        if (result.error) {
          log.error(`Composer paste session=${sessionId}: ${result.error}`);
          setError(result.error);
        } else {
          setError(null);
        }
      });
    },
    [sessionId]
  );

  // `+` → the native file picker → chips by path. open() rejects when the
  // dialog permission is missing; that must not vanish into the click.
  // No extension filter: a filtered dialog HIDES the PDF you came for.
  const handlePick = useCallback(async () => {
    try {
      const sel = await openFileDialog({ multiple: true });
      if (!sel) return;
      stagePaths(sessionId, Array.isArray(sel) ? sel : [sel]);
      setError(null);
    } catch (err) {
      log.error(`Composer picker session=${sessionId}: ${err}`);
      setError("Couldn't open the file picker.");
    } finally {
      textareaRef.current?.focus();
    }
  }, [sessionId]);

  return (
    <ComposerBar
      sessionId={sessionId}
      value={value}
      error={error}
      attachments={attachments}
      view={view}
      onViewChange={onViewChange}
      isOver={drop.isOver}
      dropRef={drop.ref}
      textareaRef={textareaRef}
      onChange={handleChange}
      onKeyDown={handleKeyDown}
      onPasteCapture={handlePasteCapture}
      onAttach={() => void handlePick()}
      onRemoveAttachment={(path) => removeComposerAttachment(sessionId, path)}
      onHide={() => hideComposer(sessionId)}
    />
  );
}
