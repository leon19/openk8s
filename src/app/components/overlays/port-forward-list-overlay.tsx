import { TextAttributes } from "@opentui/core";

import {
  GLYPHS,
  OVERLAY_SURFACE,
  PANEL_BORDER_ACTIVE,
  ROW_SELECTED,
  TEXT_PRIMARY,
  TEXT_SUBTLE,
} from "../../theme";
import { DIALOG_LEFT, DIALOG_TOP, DIALOG_WIDTH, KeyHintRow } from "./shared";
import { statusLine } from "../../utils";
import type { ActivePortForward } from "../../../lib/k8s/types";

export interface PortForwardListOverlayProps {
  forwards: ActivePortForward[];
  selectedIndex: number;
  onChange: (index: number) => void;
}

export function PortForwardListOverlay({ forwards, selectedIndex, onChange }: PortForwardListOverlayProps) {
  const clampedIndex = forwards.length > 0 ? Math.min(selectedIndex, forwards.length - 1) : 0;

  const items = forwards.map((f) => {
    const isReady = f.status === "ready";
    const dot = isReady ? GLYPHS.dot : GLYPHS.dotEmpty;
    return {
      name: `${dot} ${statusLine({ ref: f.ref })}  localhost:${f.localPort} \u2192 :${f.remotePort}`,
      description: f.status,
    };
  });

  const hints: [string, string][] = [];
  if (forwards.length > 0) {
    hints.push(["X", "stop"]);
    hints.push(["C", "stop all"]);
  }
  hints.push([GLYPHS.esc, "close"]);

  return (
    <box
      style={{
        position: "absolute",
        left: DIALOG_LEFT,
        top: DIALOG_TOP,
        width: DIALOG_WIDTH,
        height: "60%",
        border: true,
        borderColor: PANEL_BORDER_ACTIVE,
        borderStyle: "rounded",
        backgroundColor: OVERLAY_SURFACE,
        padding: 1,
        flexDirection: "column",
      }}
      title="Port Forwards"
    >
      {forwards.length === 0 ? (
        <text fg={TEXT_SUBTLE} attributes={TextAttributes.DIM}>
          No active port forwards
        </text>
      ) : (
        <box style={{ flexGrow: 1 }}>
          <select
            focused
            style={{ flexGrow: 1 }}
            backgroundColor={OVERLAY_SURFACE}
            focusedBackgroundColor={OVERLAY_SURFACE}
            textColor={TEXT_PRIMARY}
            focusedTextColor={TEXT_PRIMARY}
            selectedBackgroundColor={ROW_SELECTED}
            selectedTextColor={TEXT_PRIMARY}
            descriptionColor={TEXT_SUBTLE}
            selectedDescriptionColor={TEXT_PRIMARY}
            showDescription
            showScrollIndicator
            selectedIndex={clampedIndex}
            options={items}
            onChange={onChange}
          />
        </box>
      )}
      <KeyHintRow hints={hints} />
    </box>
  );
}