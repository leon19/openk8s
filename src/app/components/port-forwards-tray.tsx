import { TextAttributes } from "@opentui/core";

import { DANGER, GLYPHS, KEY_HINT, OVERLAY_SURFACE, PANEL_BORDER, TEXT_PRIMARY, TEXT_SUBTLE } from "../theme";
import { activePortForwardLabel } from "../utils";
import type { ActivePortForward } from "../../lib/k8s/k8s-contracts";

export interface PortForwardsTrayProps {
  forwards: ActivePortForward[];
  onStop: (id: string) => void;
}

export function PortForwardsTray({ forwards, onStop }: PortForwardsTrayProps) {
  if (forwards.length === 0) {
    return undefined;
  }

  return (
    <box
      style={{
        border: true,
        borderColor: PANEL_BORDER,
        borderStyle: "rounded",
        backgroundColor: OVERLAY_SURFACE,
        paddingLeft: 1,
        paddingRight: 1,
        flexDirection: "column",
      }}
    >
      {/* Tray heading */}
      <text fg={KEY_HINT}>
        {GLYPHS.forward}
        <span fg={TEXT_SUBTLE} attributes={TextAttributes.DIM}>{" Port Forwards"}</span>
      </text>
      <box style={{ flexDirection: "column", width: "100%" }}>
        {forwards.map((forward) => {
          const isReady = forward.status === "ready";
          const statusDot = isReady ? GLYPHS.dot : GLYPHS.dotEmpty;
          const statusFg = isReady ? KEY_HINT : TEXT_SUBTLE;

          return (
            <box key={forward.id} style={{ flexDirection: "row", justifyContent: "space-between", width: "100%" }}>
              <text fg={isReady ? TEXT_PRIMARY : TEXT_SUBTLE}>
                <span fg={statusFg}>{statusDot}</span>
                {`  ${activePortForwardLabel(forward)}  `}
                <span fg={TEXT_SUBTLE} attributes={TextAttributes.DIM}>{forward.status}</span>
              </text>
              <text fg={DANGER} onMouseDown={() => onStop(forward.id)}>
                <span fg={DANGER}>{GLYPHS.stop}</span>
                {" stop"}
              </text>
            </box>
          );
        })}
      </box>
    </box>
  );
}
