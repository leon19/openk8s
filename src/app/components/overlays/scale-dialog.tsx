import { TextAttributes } from "@opentui/core";

import { GLYPHS, TEXT_PRIMARY, TEXT_SUBTLE, ATTR_DIM, toneStyles } from "../../theme";
import { DialogFrame, KeyHintRow, TextInput } from "./shared";

export interface ScaleDialogProps {
  target: string;
  currentReplicas?: number | undefined;
  replicasValue: string;
  onChange: (value: string) => void;
}

export function ScaleDialog({ target, currentReplicas, replicasValue, onChange }: ScaleDialogProps) {
  const palette = toneStyles("accent");

  return (
    <DialogFrame title="Scale Replicas" tone="accent" height={12}>
      <text fg={palette.fg} attributes={TextAttributes.BOLD}>
        {target}
      </text>
      <text fg={TEXT_SUBTLE} attributes={ATTR_DIM}>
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
      <TextInput
        label="Target:"
        value={replicasValue}
        placeholder={currentReplicas !== undefined ? String(currentReplicas) : "0"}
        onChange={onChange}
      />
      <KeyHintRow hints={[[GLYPHS.enter, "scale"], [GLYPHS.esc, "cancel"]]} />
    </DialogFrame>
  );
}
