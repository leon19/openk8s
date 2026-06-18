import { TextAttributes } from "@opentui/core";

import {
  GLYPHS,
  KEY_HINT,
  OVERLAY_SURFACE,
  TEXT_PRIMARY,
  TEXT_SUBTLE,
  toneStyles,
} from "../../theme";
import { DIALOG_LEFT, DIALOG_TOP, DIALOG_WIDTH, KeyHintRow, TextInput } from "./shared";
import type { ActivePortForward } from "../../../lib/k8s/types";

export interface PortForwardEntry {
  remotePort: number;
  suggestedLocalPort: number;
  activeForward?: ActivePortForward | undefined;
}

export interface PortForwardOverlayProps {
  target: string;
  /** All ports declared on the resource, merged with active-forward status */
  entries: PortForwardEntry[];
  /** Index into entries that has keyboard focus */
  selectedIndex: number;
  /** Current value of the local-port input (for the selected inactive entry) */
  localPortValue: string;
  onChange: (value: string) => void;
}

export function buildPortForwardEntries(
  portForwards: { localPort: number; remotePort: number }[],
  activeForwards: ActivePortForward[],
): PortForwardEntry[] {
  const entries: PortForwardEntry[] = portForwards.map((pf) => ({
    remotePort: pf.remotePort,
    suggestedLocalPort: pf.localPort,
    activeForward: activeForwards.find((af) => af.remotePort === pf.remotePort),
  }));

  // Append any active forwards whose remotePort is not already in portForwards
  for (const af of activeForwards) {
    if (!entries.some((e) => e.remotePort === af.remotePort)) {
      entries.push({ remotePort: af.remotePort, suggestedLocalPort: af.localPort, activeForward: af });
    }
  }

  return entries;
}

export function PortForwardOverlay({
  target,
  entries,
  selectedIndex,
  localPortValue,
  onChange,
}: PortForwardOverlayProps) {
  const palette = toneStyles("accent");
  const selectedEntry = entries[selectedIndex];
  const selectedIsActive = Boolean(selectedEntry?.activeForward);
  const anyActive = entries.some((e) => e.activeForward);
  const anyInactive = entries.some((e) => !e.activeForward);

  // height: border(2) + padding(2) + title(1) + list rows(N) + input(4 if inactive selected) + gap(1) + hints(1)
  const inputSection = selectedEntry && !selectedIsActive ? 4 : 0;
  const overlayHeight = Math.min(26, 7 + entries.length + inputSection);

  return (
    <box
      style={{
        position: "absolute",
        left: DIALOG_LEFT,
        top: DIALOG_TOP,
        width: DIALOG_WIDTH,
        height: overlayHeight,
        border: true,
        borderStyle: "rounded",
        borderColor: palette.border,
        backgroundColor: OVERLAY_SURFACE,
        padding: 1,
        flexDirection: "column",
      }}
      title="Port Forward"
    >
      <text fg={palette.fg} attributes={TextAttributes.BOLD}>
        <span fg={KEY_HINT}>{GLYPHS.forward}</span>
        {`  ${target}`}
      </text>

      <scrollbox style={{ flexDirection: "column", marginTop: 1, flexGrow: 1 }}>
        {entries.map((entry, index) => {
          const selected = index === selectedIndex;
          const fwd = entry.activeForward;
          const fwdPalette = fwd
            ? toneStyles(fwd.status === "ready" ? "success" : "warning")
            : toneStyles("neutral");
          const statusDot = fwd ? GLYPHS.dot : GLYPHS.dotEmpty;

          return (
            <text
              key={`${entry.remotePort}:${entry.suggestedLocalPort}`}
              fg={selected ? TEXT_PRIMARY : TEXT_SUBTLE}
              attributes={selected ? undefined : TextAttributes.DIM}
            >
              <span fg={selected ? palette.fg : "transparent"}>{GLYPHS.cursor}</span>
              {" "}
              <span fg={fwdPalette.fg}>{statusDot}</span>
              {fwd
                ? ` localhost:${fwd.localPort} → :${entry.remotePort}  `
                : ` :${entry.remotePort}  `}
              {fwd ? (
                <span fg={fwdPalette.fg} attributes={TextAttributes.DIM}>
                  {fwd.status}
                </span>
              ) : (
                <span fg={TEXT_SUBTLE} attributes={TextAttributes.DIM}>
                  {`→ local :${entry.suggestedLocalPort}`}
                </span>
              )}
            </text>
          );
        })}
      </scrollbox>

      {selectedEntry && !selectedIsActive && (
        <TextInput
          label="Local:"
          value={localPortValue}
          placeholder={String(selectedEntry.suggestedLocalPort)}
          onChange={onChange}
        />
      )}

      <KeyHintRow
        hints={[
          ...(anyInactive ? [[GLYPHS.enter, "start"] as [string, string]] : []),
          ...(anyActive ? [["X", "stop"] as [string, string]] : []),
          ...(entries.length > 1 ? [["↑↓", "navigate"] as [string, string]] : []),
          [GLYPHS.esc, "close"],
        ]}
      />
    </box>
  );
}
