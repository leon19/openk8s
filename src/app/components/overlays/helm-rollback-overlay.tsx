import { TextAttributes } from "@opentui/core";

import { GLYPHS, ATTR_DIM, TEXT_SUBTLE, toneStyles } from "../../theme";
import { DialogFrame, KeyHintRow, TextInput } from "./shared";

export interface HelmRollbackOverlayProps {
  releaseName: string;
  revisionValue: string;
  onChange: (value: string) => void;
}

export function HelmRollbackOverlay({ releaseName, revisionValue, onChange }: HelmRollbackOverlayProps) {
  const palette = toneStyles("warning");

  return (
    <DialogFrame title="Helm Rollback" tone="warning" height={12}>
      <text fg={palette.fg} attributes={TextAttributes.BOLD}>
        {releaseName}
      </text>
      <text fg={TEXT_SUBTLE} attributes={ATTR_DIM}>
        {"Leave revision empty to roll back to previous version"}
      </text>
      <TextInput
        label="Revision:"
        value={revisionValue}
        placeholder="(previous)"
        onChange={onChange}
      />
      <KeyHintRow hints={[[GLYPHS.enter, "rollback"], [GLYPHS.esc, "cancel"]]} />
    </DialogFrame>
  );
}
