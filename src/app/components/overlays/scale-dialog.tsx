import { TextAttributes } from "@opentui/core";

import {
  FILTER_BACKGROUND,
  GLYPHS,
  KEY_HINT,
  OVERLAY_SURFACE,
  PANEL_BORDER_ACTIVE,
  TEXT_MUTED,
  TEXT_PRIMARY,
  TEXT_SUBTLE,
  toneStyles,
} from "../../theme";
import { DIALOG_LEFT, DIALOG_TOP, DIALOG_WIDTH } from "./shared";

export interface ScaleDialogProps {
  target: string;
  currentReplicas?: number | undefined;
  replicasValue: string;
  onChange: (value: string) => void;
}

export function ScaleDialog({ target, currentReplicas, replicasValue, onChange }: ScaleDialogProps) {
  const palette = toneStyles("accent");

  return (
    <box
      style={{
        position: "absolute",
        left: DIALOG_LEFT,
        top: DIALOG_TOP,
        width: DIALOG_WIDTH,
        height: 12,
        border: true,
        borderStyle: "rounded",
        borderColor: palette.border,
        backgroundColor: OVERLAY_SURFACE,
        padding: 1,
        flexDirection: "column",
      }}
      title="Scale Replicas"
    >
      <text fg={palette.fg} attributes={TextAttributes.BOLD}>
        {target}
      </text>
      <text fg={TEXT_SUBTLE} attributes={TEXT_MUTED}>
        {currentReplicas !== undefined ? (
          <>
            {"Current  "}
            <span fg={TEXT_PRIMARY} attributes={TextAttributes.BOLD}>{currentReplicas}</span>
            {" replicas"}
          </>
        ) : (
          "Replicas unknown"
        )}
      </text>
      <box
        style={{
          border: true,
          borderColor: PANEL_BORDER_ACTIVE,
          borderStyle: "rounded",
          backgroundColor: FILTER_BACKGROUND,
          paddingLeft: 1,
          paddingRight: 1,
          marginTop: 1,
          height: 3,
          justifyContent: "center",
          alignItems: "center",
          flexDirection: "row",
        }}
      >
        <text fg={TEXT_SUBTLE} attributes={TextAttributes.DIM}>
          Target:
        </text>
        <input
          focused
          value={replicasValue}
          placeholder={currentReplicas !== undefined ? String(currentReplicas) : "0"}
          style={{ flexGrow: 1, marginLeft: 1 }}
          onInput={onChange}
          onChange={onChange}
        />
      </box>
      <box style={{ flexDirection: "row", columnGap: 2, marginTop: 1, justifyContent: "flex-end" }}>
        <text fg={TEXT_SUBTLE} attributes={TEXT_MUTED}>
          <span fg={KEY_HINT}>{GLYPHS.enter}</span>
          {" scale"}
        </text>
        <text fg={TEXT_SUBTLE} attributes={TEXT_MUTED}>
          <span fg={KEY_HINT}>{GLYPHS.esc}</span>
          {" cancel"}
        </text>
      </box>
    </box>
  );
}
