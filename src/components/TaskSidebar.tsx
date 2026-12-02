import { useState } from "react";
import type { Task, SidebarState, TaskCategory } from "../types";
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
  build: "\u2692",   // hammer and pick
  test: "\u26A0",    // warning
  git: "\u2387",     // branch
  runtime: "\u26A1", // lightning
  note: "\u2709",    // envelope
};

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
          margin: "8px 8px 8px 0",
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
        <span
          style={{
            writingMode: "vertical-rl",
            fontFamily: "var(--font-ui)",
            fontSize: 10,
            fontWeight: 700,
            letterSpacing: "0.1em",
            color: "var(--text-muted)",
          }}
        >
          TASKS
        </span>
        {activeTasks.length > 0 && (
          <span
            style={{
              fontSize: 9,
              fontWeight: 700,
              color: "var(--text-primary)",
              backgroundColor: "var(--bg-active)",
              border: "1px solid var(--border-subtle)",
              borderRadius: 3,
              padding: "1px 4px",
              fontFamily: "var(--font-ui)",
            }}
          >
            {activeTasks.length}
          </span>
        )}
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
        // A sheet laid on the window, 8px in from its top, bottom and right edges.
        margin: "8px 8px 8px 0",
        display: "flex",
        flexDirection: "column",
        flexShrink: 0,
        overflow: "hidden",
      }}
    >
      {/* Header */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "10px 12px",
          borderBottom: "1px solid var(--border)",
          flexShrink: 0,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span
            style={{
              fontFamily: "var(--font-ui)",
              fontSize: 11,
              fontWeight: 700,
              color: "var(--text-primary)",
              letterSpacing: "0.03em",
            }}
          >
            TASKS
          </span>
          {activeTasks.length > 0 && (
            <span
              style={{
                fontSize: 9,
                fontWeight: 700,
                color: "var(--text-primary)",
                backgroundColor: "var(--bg-active)",
                border: "1px solid var(--border-subtle)",
                borderRadius: 3,
                padding: "1px 5px",
                fontFamily: "var(--font-ui)",
              }}
            >
              {activeTasks.length}
            </span>
          )}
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
                {"\u00D7"}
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
            <div
              style={{
                padding: "4px 12px 4px",
                fontFamily: "var(--font-ui)",
                fontSize: 9,
                fontWeight: 600,
                color: "var(--text-dim)",
                letterSpacing: "0.05em",
              }}
            >
              AUTO-DETECTED
            </div>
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
        <div
          style={{
            padding: `${autoTasks.length > 0 ? 8 : 4}px 12px 4px`,
            fontFamily: "var(--font-ui)",
            fontSize: 9,
            fontWeight: 600,
            color: "var(--text-dim)",
            letterSpacing: "0.05em",
          }}
        >
          NOTES
        </div>
        {manualTasks.map((task) => (
          <ManualTaskRow
            key={task.id}
            task={task}
            onToggle={onToggle}
            onRemove={onRemove}
          />
        ))}

        {manualTasks.length === 0 && (
          <div
            style={{
              padding: "12px 12px",
              fontFamily: "var(--font-ui)",
              fontSize: 10,
              color: "var(--text-faint)",
              textAlign: "center",
            }}
          >
            No notes
          </div>
        )}

        {/* Completed section */}
        {completedTasks.length > 0 && (
          <>
            <div
              style={{
                padding: "8px 12px 4px",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              <span
                style={{
                  fontFamily: "var(--font-ui)",
                  fontSize: 9,
                  fontWeight: 600,
                  color: "var(--text-faint)",
                  letterSpacing: "0.05em",
                }}
              >
                COMPLETED ({completedTasks.length})
              </span>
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

      {/* Quick-add input */}
      <div
        style={{
          padding: "8px 10px",
          borderTop: "1px solid var(--border)",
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
            width: "100%",
            fontFamily: "var(--font-ui)",
            fontSize: 10.5,
            color: "var(--text-primary)",
            backgroundColor: "var(--bg-active)",
            border: "1px solid var(--border-subtle)",
            borderRadius: 4,
            padding: "5px 8px",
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
  const catIcon = task.category ? CATEGORY_ICONS[task.category] : "\u2022";

  return (
    <div
      style={{
        display: "flex",
        alignItems: "flex-start",
        gap: 6,
        padding: "5px 12px",
        borderLeft: `3px solid ${catColor}`,
        marginLeft: 0,
      }}
    >
      {/* Category icon */}
      <span
        style={{
          fontSize: 10,
          color: catColor,
          flexShrink: 0,
          marginTop: 1,
          width: 12,
          textAlign: "center",
        }}
      >
        {catIcon}
      </span>
      {/* Text */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <span
          style={{
            fontFamily: "var(--font-ui)",
            fontSize: 10.5,
            color: "var(--text-secondary)",
            lineHeight: "15px",
            wordBreak: "break-word",
            display: "block",
          }}
        >
          {task.text}
        </span>
        {task.sessionId && onSwitchToSession && (
          <Button kind="quiet" size="sm" onClick={() => onSwitchToSession(task.sessionId!)}>
            {"\u2192"} go to session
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
        {"\u2715"}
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
        padding: "5px 12px",
        cursor: "pointer",
      }}
      onClick={() => onToggle(task.id)}
    >
      {/* Checkbox */}
      <span
        style={{
          width: 12,
          height: 12,
          borderRadius: 3,
          border: `1.5px solid ${task.done ? "var(--text-faint)" : priorityColor}`,
          backgroundColor: task.done ? "var(--border-subtle)" : "transparent",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
          marginTop: 1,
          fontSize: 8,
          color: "var(--text-dim)",
        }}
      >
        {task.done && "\u2713"}
      </span>
      {/* Text */}
      <span
        style={{
          fontFamily: "var(--font-ui)",
          fontSize: 10.5,
          color: task.done ? "var(--text-faint)" : "var(--text-secondary)",
          textDecoration: task.done ? "line-through" : "none",
          flex: 1,
          lineHeight: "15px",
          wordBreak: "break-word",
        }}
      >
        {task.text}
        {task.autoResolved && (
          <span style={{ color: "var(--text-faint)", fontSize: 9, marginLeft: 4 }}>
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
        {"\u2715"}
      </Button>
    </div>
  );
}
