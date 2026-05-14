import {
  GLYPHS,
  KEY_HINT,
  OVERLAY_SURFACE,
  PANEL_BORDER_ACTIVE,
  ROW_SELECTED,
  TEXT_MUTED,
  TEXT_PRIMARY,
  TEXT_SUBTLE,
} from "../../theme";

export interface SelectOverlayProps {
  title: string;
  items: Array<{ name: string; description: string }>;
  selectedIndex: number;
  onChange: (index: number) => void;
}

export function SelectOverlay({ title, items, selectedIndex, onChange }: SelectOverlayProps) {
  return (
    <box
      style={{
        position: "absolute",
        left: "20%",
        top: "15%",
        width: "60%",
        height: "70%",
        border: true,
        borderColor: PANEL_BORDER_ACTIVE,
        borderStyle: "rounded",
        backgroundColor: OVERLAY_SURFACE,
        padding: 1,
        flexDirection: "column",
      }}
      title={title}
    >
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
          selectedIndex={selectedIndex}
          options={items}
          onChange={(index) => onChange(index)}
        />
      </box>
      <box style={{ flexDirection: "row", columnGap: 2, marginTop: 1, justifyContent: "flex-end" }}>
        <text fg={TEXT_SUBTLE} attributes={TEXT_MUTED}>
          <span fg={KEY_HINT}>{GLYPHS.enter}</span>
          {" select"}
        </text>
        <text fg={TEXT_SUBTLE} attributes={TEXT_MUTED}>
          <span fg={KEY_HINT}>{GLYPHS.esc}</span>
          {" close"}
        </text>
      </box>
    </box>
  );
}
