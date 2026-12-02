// The task list at the right of the terminal screen: a sheet laid on the window
// like the side menu, the thread and the panel. The shell row spaces it (8px in
// from the edge, 8px from its neighbour), so it carries no margin of its own;
// its header is the thread header's height, and every size is on the type scale.

import { useState } from "react";
import type { CSSProperties } from "react";
import type { Task, SidebarState, TaskCategory } from "../types";
import { T } from "../lib/typeScale";
import { Button, IconButton } from "./Buttons";

interface TaskSidebarProps {
  state: SidebarState;
  activeTasks: Task[];
  completedTasks: Task[];
  onToggle: (id: string) => void;
  onRemove: (id: string) => void;
  onAdd: (text: string, priority: Task["priority"], source: Task["source"]) => void;
  onClearCompleted: () => void;
  onClearAll: () => void;
  onClearAutoTasks: () => void;
  onExpand: () => void;
  onSwitchToSession?: (sessionId: string) => void;
}

const PRIORITY_COLORS: Record<Task["priority"], string> = {
  high: "var(--accent-yellow)",
  med: "var(--text-muted)",
  low: "var(--text-faint)",
};

const CATEGORY_COLORS: Record<TaskCategory, string> = {
  build: "var(--accent-red)",
  test: "var(--accent-yellow)",
  git: "var(--accent-blue)",
  runtime: "var(--accent-purple)",
  note: "var(--text-muted)",
};

const CATEGORY_ICONS: Record<TaskCategory, string> = {
  build: "⚒",   // hammer and pick
  test: "⚠",    // warning
  git: "⎇",     // branch
  runtime: "⚡", // lightning
  note: "✉",    // envelope
};

/** The count beside a title: a small glass pill, the side menu's `reply` family. */
const COUNT: CSSProperties = {
  ...T.label,
  padding: "0 7px",
  borderRadius: 999,
  color: "var(--text-primary)",
  background: "var(--glass-bg)",
  border: "1px solid var(--glass-border)",
};

/** A section's name over its rows. */
const SECTION: CSSProperties = { ...T.kicker, color: "var(--text-muted)" };

export function TaskSidebar({
  state,
  activeTasks,
  completedTasks,
  onToggle,
  onRemove,
  onAdd,
  onClearCompleted,
  onClearAll,
  onClearAutoTasks,
  onExpand,
  onSwitchToSession,
}: TaskSidebarProps) {
  const [inputValue, setInputValue] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);
  const [confirmClearActive, setConfirmClearActive] = useState(false);

  if (state === "hidden") return null;

  const autoTasks = activeTasks.filter((t) => t.source === "auto");
  const manualTasks = activeTasks.filter((t) => t.source === "manual");

  // Collapsed mode
  if (state === "collapsed") {
    return (
      <div
        onClick={onExpand}
        className="ksheet ksheet-glass"
        style={{
          width: 38,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          paddingTop: 14,
          gap: 10,
          cursor: "pointer",
          flexShrink: 0,
          userSelect: "none",
        }}
      >
        <span style={{ ...SECTION, writingMode: "vertical-rl", fontWeight: 600, letterSpacing: "0.1em" }}>Tasks</span>
        {activeTasks.length > 0 && <span style={{ ...COUNT, padding: "0 5px" }}>{activeTasks.length}</span>}
        {/* Priority dots */}
        <div style={{ display: "flex", flexDirection: "column", gap: 4, marginTop: 4 }}>
          {activeTasks.slice(0, 8).map((t) => (
            <span
              key={t.id}
              style={{
                width: 5,
                height: 5,
                borderRadius: "50%",
                backgroundColor: t.source === "auto" && t.category
                  ? CATEGORY_COLORS[t.category]
                  : PRIORITY_COLORS[t.priority],
              }}
            />
          ))}
        </div>
      </div>
    );
  }

  // Full mode
  const handleSubmit = () => {
    const text = inputValue.trim();
    if (!text) return;
    onAdd(text, "med", "manual");
    setInputValue("");
  };

  return (
    <div
      className="ksheet ksheet-glass"
      style={{
        width: 280,
        display: "flex",
        flexDirection: "column",
        flexShrink: 0,
        overflow: "hidden",
      }}
    >
      {/* Header: the thread header's height, hairline under it. */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          height: 44,
          padding: "0 8px 0 14px",
          borderBottom: "1px solid var(--sheet-border)",
          flexShrink: 0,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ ...T.subheading, color: "var(--text-primary)" }}>Tasks</span>
          {activeTasks.length > 0 && <span style={COUNT}>{activeTasks.length}</span>}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
          {activeTasks.length > 0 && !confirmClearActive && (
            <Button kind="quiet" size="sm" onClick={() => setConfirmClearActive(true)}>
              Clear
            </Button>
          )}
          {confirmClearActive && (
            <span style={{ display: "flex", gap: 3, alignItems: "center" }}>
              {autoTasks.length > 0 && (
                <Button
                  kind="standard"
                  size="sm"
                  onClick={() => {
                    onClearAutoTasks();
                    setConfirmClearActive(false);
                  }}
                >
                  Auto
                </Button>
              )}
              <Button
                kind="standard"
                size="sm"
                danger
                onClick={() => {
                  onClearAll();
                  setConfirmClearActive(false);
                }}
              >
                All
              </Button>
              <Button kind="quiet" size="sm" aria-label="Cancel clearing" onClick={() => setConfirmClearActive(false)}>
                {"×"}
              </Button>
            </span>
          )}
          <IconButton
            icon="chevron-right"
            size="sm"
            label="Collapse the task list (Ctrl+B)"
            onClick={onExpand}
          />
        </div>
      </div>

      {/* Task list */}
      <div
        style={{
          flex: 1,
          overflowY: "auto",
          padding: "8px 0",
        }}
      >
        {/* Auto-detected section */}
        {autoTasks.length > 0 && (
          <>
            <div style={{ ...SECTION, padding: "4px 14px" }}>Auto-detected</div>
            {autoTasks.map((task) => (
              <AutoTaskRow
                key={task.id}
                task={task}
                onRemove={onRemove}
                onSwitchToSession={onSwitchToSession}
              />
            ))}
          </>
        )}

        {/* Manual/notes section */}
        <div style={{ ...SECTION, padding: `${autoTasks.length > 0 ? 8 : 4}px 14px 4px` }}>Notes</div>
        {manualTasks.map((task) => (
          <ManualTaskRow
            key={task.id}
            task={task}
            onToggle={onToggle}
            onRemove={onRemove}
          />
        ))}

        {manualTasks.length === 0 && (
          <div style={{ ...T.caption, padding: "12px 14px", color: "var(--text-faint)", textAlign: "center" }}>
            No notes
          </div>
        )}

        {/* Completed section */}
        {completedTasks.length > 0 && (
          <>
            <div
              style={{
                padding: "8px 14px 4px",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              <span style={{ ...SECTION, color: "var(--text-faint)" }}>Completed ({completedTasks.length})</span>
              {confirmClear ? (
                <span style={{ display: "flex", gap: 4 }}>
                  <Button
                    kind="standard"
                    size="sm"
                    danger
                    onClick={() => {
                      onClearCompleted();
                      setConfirmClear(false);
                    }}
                  >
                    Yes, clear
                  </Button>
                  <Button kind="quiet" size="sm" onClick={() => setConfirmClear(false)}>
                    No
                  </Button>
                </span>
              ) : (
                <Button kind="quiet" size="sm" onClick={() => setConfirmClear(true)}>
                  Clear
                </Button>
              )}
            </div>
            {completedTasks.map((task) => (
              <ManualTaskRow
                key={task.id}
                task={task}
                onToggle={onToggle}
                onRemove={onRemove}
              />
            ))}
          </>
        )}
      </div>

      {/* Quick-add input: the chat bar's input look, one line. */}
      <div
        style={{
          padding: "8px 10px",
          borderTop: "1px solid var(--sheet-border)",
          flexShrink: 0,
        }}
      >
        <input
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") handleSubmit();
          }}
          placeholder="Add note..."
          style={{
            ...T.bodySm,
            width: "100%",
            color: "var(--text-primary)",
            backgroundColor: "var(--glass-bg)",
            border: "1px solid var(--glass-border)",
            borderRadius: 10,
            padding: "7px 12px",
            outline: "none",
          }}
        />
      </div>
    </div>
  );
}

function AutoTaskRow({
  task,
  onRemove,
  onSwitchToSession,
}: {
  task: Task;
  onRemove: (id: string) => void;
  onSwitchToSession?: (sessionId: string) => void;
}) {
  const catColor = task.category ? CATEGORY_COLORS[task.category] : "var(--text-muted)";
  const catIcon = task.category ? CATEGORY_ICONS[task.category] : "•";

  return (
    <div
      style={{
        display: "flex",
        alignItems: "flex-start",
        gap: 6,
        padding: "5px 14px",
        borderLeft: `3px solid ${catColor}`,
        marginLeft: 0,
      }}
    >
      {/* Category icon */}
      <span
        style={{
          ...T.caption,
          color: catColor,
          flexShrink: 0,
          width: 14,
          textAlign: "center",
        }}
      >
        {catIcon}
      </span>
      {/* Text */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <span
          style={{
            ...T.bodySm,
            color: "var(--text-secondary)",
            wordBreak: "break-word",
            display: "block",
          }}
        >
          {task.text}
        </span>
        {task.sessionId && onSwitchToSession && (
          <Button kind="quiet" size="sm" onClick={() => onSwitchToSession(task.sessionId!)}>
            {"→"} go to session
          </Button>
        )}
      </div>
      {/* Remove */}
      <Button
        kind="quiet"
        size="sm"
        aria-label="Remove task"
        onClick={() => onRemove(task.id)}
        className="shrink-0"
      >
        {"✕"}
      </Button>
    </div>
  );
}

function ManualTaskRow({
  task,
  onToggle,
  onRemove,
}: {
  task: Task;
  onToggle: (id: string) => void;
  onRemove: (id: string) => void;
}) {
  const priorityColor = PRIORITY_COLORS[task.priority];

  return (
    <div
      style={{
        display: "flex",
        alignItems: "flex-start",
        gap: 8,
        padding: "5px 14px",
        cursor: "pointer",
      }}
      onClick={() => onToggle(task.id)}
    >
      {/* Checkbox */}
      <span
        style={{
          ...T.caption,
          width: 14,
          height: 14,
          lineHeight: 1,
          borderRadius: 4,
          border: `1.5px solid ${task.done ? "var(--text-faint)" : priorityColor}`,
          backgroundColor: task.done ? "var(--border-subtle)" : "transparent",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
          marginTop: 1,
          color: "var(--text-dim)",
        }}
      >
        {task.done && "✓"}
      </span>
      {/* Text */}
      <span
        style={{
          ...T.bodySm,
          color: task.done ? "var(--text-faint)" : "var(--text-secondary)",
          textDecoration: task.done ? "line-through" : "none",
          flex: 1,
          wordBreak: "break-word",
        }}
      >
        {task.text}
        {task.autoResolved && (
          <span style={{ ...T.caption, color: "var(--text-faint)", marginLeft: 4 }}>
            (auto-resolved)
          </span>
        )}
      </span>
      {/* Remove */}
      <Button
        kind="quiet"
        size="sm"
        aria-label="Remove note"
        onClick={(e) => {
          e.stopPropagation();
          onRemove(task.id);
        }}
        className="shrink-0"
      >
        {"✕"}
      </Button>
    </div>
  );
}
