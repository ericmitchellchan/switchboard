// Every button kind and state in one place, for looking at (and for a render
// test). Nothing in the app's navigation mounts it: `main.tsx` shows it alone
// when the page is opened with `?gallery=buttons` (the Vite dev server in a
// browser is how it is looked at). Ky's gallery, on Switchboard's icon names
// and inline styles.

import { useState, type CSSProperties, type ReactNode } from "react";
import {
  Button,
  ButtonGroup,
  GroupSeparator,
  IconButton,
  RefreshButton,
  Stepper,
  Switch,
} from "./Buttons";
import type { IconName } from "./icons";
import { T } from "../lib/typeScale";

/** Switchboard's own icon names, in the place of Ky's: where Ky's gallery
 *  draws an icon this set lacks, the nearest existing one stands in. */
const ICONS: IconName[] = [
  "chevron-left",
  "chevron-right",
  "chevron-down",
  "maximize",
  "restore",
  "ellipsis",
  "refresh",
  "open",
  "edit",
  "save",
  "archive",
  "trash",
];
const noop = () => {};

const PAGE: CSSProperties = {
  height: "100%",
  overflow: "auto",
  padding: 24,
  background: "var(--bg-primary)",
  color: "var(--text-primary)",
  ...T.bodySm,
};

const ROW_TITLE: CSSProperties = {
  ...T.caption,
  margin: "0 0 8px",
  color: "var(--text-muted)",
  fontWeight: 400,
};

const ROW_ITEMS: CSSProperties = { display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12 };

function Row({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section style={{ marginBottom: 20 }}>
      <h3 style={ROW_TITLE}>{title}</h3>
      <div style={ROW_ITEMS}>{children}</div>
    </section>
  );
}

export function ButtonGallery() {
  const [index, setIndex] = useState(1);
  const [show, setShow] = useState(true);
  const step = {
    index,
    count: 5,
    onPrev: () => setIndex((i) => Math.max(0, i - 1)),
    onNext: () => setIndex((i) => Math.min(4, i + 1)),
  };
  return (
    <div style={PAGE}>
      <Row title="Main">
        <Button kind="main" onClick={noop}>Send 2 Answers</Button>
        <Button kind="main" size="lg" onClick={noop}>Send Reply</Button>
        <Button kind="main" disabled onClick={noop}>Send Answer</Button>
      </Row>
      <Row title="Standard">
        <Button kind="standard" onClick={noop}>Organize</Button>
        <Button kind="standard" pressed onClick={noop}>Resolved</Button>
        <Button kind="standard" disabled onClick={noop}>Resolve</Button>
        <Button kind="standard" size="lg" onClick={noop}>Open Draft</Button>
        <Button kind="standard" size="sm" onClick={noop}>Small</Button>
      </Row>
      <Row title="Quiet">
        <Button kind="quiet" onClick={noop}>Change</Button>
        <Button kind="quiet" pressed onClick={noop}>Show less</Button>
        <Button kind="quiet" disabled onClick={noop}>3 more open</Button>
        <Button kind="quiet" size="sm" onClick={noop}>Small</Button>
      </Row>
      <Row title="Icon buttons">
        {ICONS.map((name) => (
          <IconButton key={name} icon={name} label={name} onClick={noop} />
        ))}
        <IconButton icon="panel" label="panel, pressed" pressed onClick={noop} />
        <IconButton icon="trash" label="trash, disabled" disabled onClick={noop} />
        <IconButton icon="trash" label="trash, small" size="sm" onClick={noop} />
        <IconButton icon="trash" label="trash, large" size="lg" onClick={noop} />
      </Row>
      <Row title="In a group">
        <ButtonGroup aria-label="Pane actions">
          <IconButton icon="open" label="Open" onClick={noop} />
          <IconButton icon="maximize" label="Full view" onClick={noop} />
          <GroupSeparator />
          <Button kind="standard" pressed onClick={noop}>3 pins</Button>
          <Button kind="quiet" onClick={noop}>Organize</Button>
          <IconButton icon="trash" label="Remove" onClick={noop} />
        </ButtonGroup>
      </Row>
      <Row title="Stepper">
        <Stepper {...step} />
        <Stepper index={0} count={1} onPrev={noop} onNext={noop} />
      </Row>
      <Row title="Refresh: live, loading, paused">
        <RefreshButton state="live" onClick={noop} />
        <RefreshButton state="loading" onClick={noop} />
        <RefreshButton state="paused" onClick={noop} />
      </Row>
      <Row title="Popover">
        <div className="kpop" style={{ width: 300 }}>
          {["The arrow is too thin.", "Shouldn't refresh just be an icon?"].map((text) => (
            <div key={text} style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px" }}>
              <span style={{ flex: 1, minWidth: 0 }}>{text}</span>
              <Button kind="quiet" onClick={noop}>Resolve</Button>
            </div>
          ))}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 12,
              padding: "8px 8px 0",
              marginTop: 4,
              borderTop: "1px solid var(--glass-border)",
              color: "var(--text-secondary)",
            }}
          >
            <span>Show on page</span>
            <span style={{ marginLeft: "auto" }}>
              <Switch checked={show} onChange={setShow} label="Show on page" />
            </span>
            <Switch checked={false} onChange={noop} label="An off switch" />
          </div>
        </div>
      </Row>
      <Row title="Segments, tabs and a card">
        <div className="kseg" role="group" aria-label="View">
          <span className="kseg-item is-on">List</span>
          <span className="kseg-item">Board</span>
        </div>
        <div className="ktabs">
          <span className="ktab is-on"><span className="ktab-title">main.tsx</span></span>
          <span className="ktab"><span className="ktab-title">global.css</span></span>
        </div>
        <div className="kcard" style={{ padding: "8px 12px", borderRadius: 10 }}>A block on a sheet</div>
      </Row>
    </div>
  );
}
