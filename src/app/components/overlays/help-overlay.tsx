import { TextAttributes } from "@opentui/core";
import { useTerminalDimensions } from "@opentui/react";

import { GLYPHS, OVERLAY_SURFACE, PANEL_BORDER_ACTIVE, KEY_HINT, TEXT_SUBTLE, ATTR_DIM, toneStyles } from "../../theme";
import { KeyHintRow } from "./shared";

interface HelpSection {
  title: string;
  rows: [string, string][];
}

const LEFT_SECTIONS: HelpSection[] = [
  {
    title: "Navigation",
    rows: [
      ["Tab / Shift+Tab", "cycle panes"],
      ["Up/Down or k/j", "navigate list"],
      ["Left or h", "back / prev tab"],
      ["Right", "forward / next tab"],
      ["Space", "multi-select resource"],
    ],
  },
  {
    title: "Inspector Tabs",
    rows: [
      ["S", "summary tab"],
      ["Y", "yaml tab (press again to copy)"],
      ["V", "events tab"],
      ["I", "describe tab"],
    ],
  },
  {
    title: "Resource Actions",
    rows: [
      ["L", "logs"],
      ["E", "edit (or edit helm values)"],
      ["X", "shell (kubectl exec)"],
      ["F", "port forward (per-resource)"],
      ["D", "delete"],
      ["Shift+S", "scale"],
      ["Shift+R", "rollout restart"],
    ],
  },
  {
    title: "Helm Actions",
    rows: [
      ["B", "rollback"],
      ["U", "upgrade --reuse-values"],
    ],
  },
];

const RIGHT_SECTIONS: HelpSection[] = [
  {
    title: "Overlays",
    rows: [
      ["C", "cluster switcher"],
      ["N", "namespace switcher"],
      ["Shift+N", "notification history"],
      ["Shift+F", "active port forwards"],
      ["?", "this help"],
    ],
  },
  {
    title: "Filter",
    rows: [
      ["/", "enter filter mode"],
      ["Enter", "confirm filter"],
      ["Escape", "cancel filter"],
      ["Ctrl+U", "clear filter"],
    ],
  },
  {
    title: "Logs Overlay",
    rows: [
      ["/", "search"],
      ["N / Shift+N", "next / prev match"],
      ["C", "switch container"],
      ["P", "toggle previous logs"],
      ["T", "set tail lines"],
      ["S", "set since duration"],
      ["Up/Down", "scroll logs"],
    ],
  },
  {
    title: "Port Forward List",
    rows: [
      ["X", "stop selected forward"],
      ["C", "stop all forwards"],
    ],
  },
  {
    title: "Global",
    rows: [
      ["R", "refresh current view"],
      ["Escape", "close overlay"],
      ["Ctrl+C", "quit"],
    ],
  },
];

const ALL_SECTIONS = [...LEFT_SECTIONS, ...RIGHT_SECTIONS];

const TWO_COLUMN_THRESHOLD = 90;

function renderSection(section: HelpSection, index: number, keyWidth: number): React.ReactNode {
  return (
    <box key={section.title} style={{ flexDirection: "column", width: "100%" }}>
      {index > 0 && <box style={{ height: 1 }} />}
      <text fg={toneStyles("accent").fg} attributes={TextAttributes.BOLD}>
        {section.title}
      </text>
      {section.rows.map(([key, label], rowIdx) => (
        <box key={`${index}:${rowIdx}`} style={{ flexDirection: "row", width: "100%", paddingLeft: 2 }}>
          <box style={{ width: keyWidth }}>
            <text fg={KEY_HINT}>{key}</text>
          </box>
          <text fg={TEXT_SUBTLE} attributes={ATTR_DIM}>
            {label}
          </text>
        </box>
      ))}
    </box>
  );
}

function renderColumn(sections: HelpSection[], keyWidth: number): React.ReactNode {
  return (
    <box style={{ flexDirection: "column", flexGrow: 1, width: "100%" }}>
      {sections.map((section, index) => renderSection(section, index, keyWidth))}
    </box>
  );
}

export function HelpOverlay() {
  const dims = useTerminalDimensions();
  const twoColumns = dims.width >= TWO_COLUMN_THRESHOLD;

  const left = twoColumns ? "8%" : "16%";
  const width = twoColumns ? "84%" : "68%";
  const keyWidth = twoColumns ? 20 : 24;

  return (
    <box
      style={{
        position: "absolute",
        left,
        top: "6%",
        width,
        height: "86%",
        border: true,
        borderColor: PANEL_BORDER_ACTIVE,
        borderStyle: "rounded",
        backgroundColor: OVERLAY_SURFACE,
        padding: 1,
        flexDirection: "column",
      }}
      title="Keyboard Shortcuts"
    >
      <scrollbox style={{ flexGrow: 1 }} focused>
        {twoColumns ? (
          <box style={{ flexDirection: "row", width: "100%", columnGap: 2 }}>
            {renderColumn(LEFT_SECTIONS, keyWidth)}
            {renderColumn(RIGHT_SECTIONS, keyWidth)}
          </box>
        ) : (
          renderColumn(ALL_SECTIONS, keyWidth)
        )}
      </scrollbox>
      <KeyHintRow hints={[[GLYPHS.esc, "close"]]} />
    </box>
  );
}