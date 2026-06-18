import {
  GLYPHS,
  OVERLAY_SURFACE,
  PANEL_BORDER_ACTIVE,
  ROW_SELECTED,
  TEXT_PRIMARY,
  TEXT_SUBTLE,
} from "../../theme";
import { KeyHintRow } from "./shared";

export interface SelectOverlayProps {
  title: string;
  items: Array<{ name: string; description: string }>;
  selectedIndex: number;
  onChange: (index: number) => void;
}

export function SelectOverlay({ title, items, selectedIndex, onChange }: SelectOverlayProps) {
  const clampedIndex = items.length > 0 ? Math.min(selectedIndex, items.length - 1) : 0;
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
          selectedIndex={clampedIndex}
          options={items}
          onChange={onChange}
        />
      </box>
      <KeyHintRow hints={[[GLYPHS.enter, "select"], [GLYPHS.esc, "close"]]} />
    </box>
  );
}
