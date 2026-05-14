import { TextAttributes } from "@opentui/core";

import {
  DANGER,
  GLYPHS,
  KEY_HINT,
  OVERLAY_SURFACE,
  TEXT_MUTED,
  TEXT_SUBTLE,
  toneStyles,
} from "../../theme";
import { DIALOG_LEFT, DIALOG_TOP, DIALOG_WIDTH } from "./shared";
import { statusLine } from "../../utils";
import type { ResourceRef } from "../../../lib/k8s/types";

export interface DeleteConfirmOverlayProps {
  targets: ResourceRef[];
}

export function DeleteConfirmOverlay({ targets }: DeleteConfirmOverlayProps) {
  const palette = toneStyles("danger");
  const title =
    targets.length <= 1 ? `Delete ${statusLine({ ref: targets[0] })}?` : `Delete ${targets.length} selected resources?`;
  const overlayHeight = Math.min(22, Math.max(9, targets.length + 8));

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
      title="Confirm Delete"
    >
      <text fg={palette.fg} attributes={TextAttributes.BOLD}>
        {title}
      </text>
      {targets.length <= 1 ? (
        <text fg={TEXT_SUBTLE} attributes={TEXT_MUTED}>
          Runs kubectl delete on the current selection.
        </text>
      ) : (
        <scrollbox style={{ flexGrow: 1, marginTop: 1 }}>
          <box style={{ flexDirection: "column", width: "100%" }}>
            {targets.map((target) => (
              <text
                key={`${target.kind}:${target.namespace ?? "cluster"}:${target.name}`}
                fg={TEXT_SUBTLE}
                attributes={TEXT_MUTED}
              >
                <span fg={DANGER}>{GLYPHS.cross}</span>
                {" "}
                {statusLine({ ref: target })}
              </text>
            ))}
          </box>
        </scrollbox>
      )}
      <box style={{ flexDirection: "row", columnGap: 2, marginTop: 1, justifyContent: "flex-end" }}>
        <text fg={TEXT_SUBTLE} attributes={TEXT_MUTED}>
          <span fg={DANGER}>{GLYPHS.enter}</span>
          {" confirm"}
        </text>
        <text fg={TEXT_SUBTLE} attributes={TEXT_MUTED}>
          <span fg={KEY_HINT}>{GLYPHS.esc}</span>
          {" cancel"}
        </text>
      </box>
    </box>
  );
}
