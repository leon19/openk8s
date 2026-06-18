import { TextAttributes } from "@opentui/core";

import {
  DANGER,
  GLYPHS,
  OVERLAY_SURFACE,
  ATTR_DIM,
  TEXT_SUBTLE,
  toneStyles,
} from "../../theme";
import { DIALOG_LEFT, DIALOG_TOP, DIALOG_WIDTH, KeyHintRow } from "./shared";
import { statusLine } from "../../utils";
import type { ResourceRef } from "../../../lib/k8s/types";

export interface DeleteConfirmOverlayProps {
  targets: ResourceRef[];
}

export function DeleteConfirmOverlay({ targets }: DeleteConfirmOverlayProps) {
  const palette = toneStyles("danger");
  const title =
    targets.length === 0
      ? "No selection"
      : targets.length === 1
        ? `Delete ${statusLine({ ref: targets[0] })}?`
        : `Delete ${targets.length} selected resources?`;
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
      {targets.length === 0 ? (
        <text fg={TEXT_SUBTLE} attributes={ATTR_DIM}>
          Nothing selected for deletion.
        </text>
      ) : targets.length === 1 ? (
        <text fg={TEXT_SUBTLE} attributes={ATTR_DIM}>
          Runs kubectl delete on the current selection.
        </text>
      ) : (
        <scrollbox style={{ flexGrow: 1, marginTop: 1 }}>
          <box style={{ flexDirection: "column", width: "100%" }}>
            {targets.map((target) => (
              <text
                key={`${target.kind}:${target.namespace ?? "cluster"}:${target.name}`}
                fg={TEXT_SUBTLE}
                attributes={ATTR_DIM}
              >
                <span fg={DANGER}>{GLYPHS.cross}</span>
                {" "}
                {statusLine({ ref: target })}
              </text>
            ))}
          </box>
        </scrollbox>
      )}
      <KeyHintRow hints={[[GLYPHS.enter, "confirm"], [GLYPHS.esc, "cancel"]]} />
    </box>
  );
}
