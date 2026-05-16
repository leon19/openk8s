import { TextAttributes } from "@opentui/core";

import { PANEL_BORDER, SURFACE_ACCENT, TEXT_SUBTLE, KEY_HINT } from "../theme";

export interface HeaderProps {
  activeContext: string | undefined;
  activeNamespace: string;
  selectedKindLabel: string;
  statusMessage: string;
  onActivate: () => void;
}

export function Header({ activeContext, activeNamespace, selectedKindLabel, statusMessage, onActivate }: HeaderProps) {
  return (
    <box
      onMouseDown={onActivate}
      style={{
        height: 3,
        border: true,
        borderColor: PANEL_BORDER,
        borderStyle: "rounded",
        backgroundColor: SURFACE_ACCENT,
        paddingLeft: 1,
        paddingRight: 1,
        justifyContent: "center",
        alignItems: "center",
        flexDirection: "row",
      }}
    >
      <text fg={TEXT_SUBTLE} attributes={TextAttributes.DIM}>
        {activeContext
          ? `${activeContext} / ${activeNamespace} / ${selectedKindLabel}`
          : statusMessage}
      </text>
    </box>
  );
}
