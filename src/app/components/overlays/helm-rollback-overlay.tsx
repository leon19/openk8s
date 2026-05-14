import { TextAttributes } from "@opentui/core";

import {
  FILTER_BACKGROUND,
  GLYPHS,
  KEY_HINT,
  OVERLAY_SURFACE,
  PANEL_BORDER_ACTIVE,
  TEXT_MUTED,
  TEXT_SUBTLE,
  toneStyles,
} from "../../theme";
import { DIALOG_LEFT, DIALOG_TOP, DIALOG_WIDTH } from "./shared";

export interface HelmRollbackOverlayProps {
  releaseName: string;
  revisionValue: string;
  onChange: (value: string) => void;
}

export function HelmRollbackOverlay({ releaseName, revisionValue, onChange }: HelmRollbackOverlayProps) {
  const palette = toneStyles("warning");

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
      title="Helm Rollback"
    >
      <text fg={palette.fg} attributes={TextAttributes.BOLD}>
        {releaseName}
      </text>
      <text fg={TEXT_SUBTLE} attributes={TEXT_MUTED}>
        {"Leave revision empty to roll back to previous version"}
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
          Revision:
        </text>
        <input
          focused
          value={revisionValue}
          placeholder="(previous)"
          style={{ flexGrow: 1, marginLeft: 1 }}
          onInput={onChange}
          onChange={onChange}
        />
      </box>
      <box style={{ flexDirection: "row", columnGap: 2, marginTop: 1, justifyContent: "flex-end" }}>
        <text fg={TEXT_SUBTLE} attributes={TEXT_MUTED}>
          <span fg={KEY_HINT}>{GLYPHS.enter}</span>
          {" rollback"}
        </text>
        <text fg={TEXT_SUBTLE} attributes={TEXT_MUTED}>
          <span fg={KEY_HINT}>{GLYPHS.esc}</span>
          {" cancel"}
        </text>
      </box>
    </box>
  );
}
