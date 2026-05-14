import { GLYPHS, KEY_HINT, TEXT_MUTED, TEXT_SUBTLE } from "../../theme";

export const DIALOG_LEFT = "28%";
export const DIALOG_TOP = "20%";
export const DIALOG_WIDTH = "44%";

export function KeyHintRow({ hints }: { hints: [string, string][] }) {
  return (
    <box style={{ flexDirection: "row", columnGap: 2, marginTop: 1 }}>
      {hints.map(([key, label]) => (
        <text key={key} fg={TEXT_SUBTLE} attributes={TEXT_MUTED}>
          <span fg={KEY_HINT}>{GLYPHS.enter === key || GLYPHS.esc === key ? key : key}</span>
          {` ${label}`}
        </text>
      ))}
    </box>
  );
}
