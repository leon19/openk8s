import { TextAttributes } from "@opentui/core";

import { KEY_HINT, TEXT_MUTED, TEXT_SUBTLE, toneStyles } from "../theme";

export interface FooterProps {
  hintRows: [string, string][][];
}

export function Footer({ hintRows }: FooterProps) {
  const [row1, row2] = hintRows;
  const palette = toneStyles("neutral");
  const textFg = TEXT_SUBTLE;
  const dimAttr = TEXT_MUTED;

  return (
    <box
      style={{
        height: 4,
        border: true,
        borderColor: palette.border,
        borderStyle: "rounded",
        backgroundColor: palette.bg,
        paddingLeft: 1,
        paddingRight: 1,
        flexDirection: "column",
      }}
    >
      <box style={{ flexDirection: "row", justifyContent: "flex-end", alignItems: "center", flexGrow: 1 }}>
        <box style={{ flexDirection: "row", columnGap: 2 }}>
          {(row1 ?? []).map(([key, label]) => (
            <text key={`${key}:${label}`} fg={textFg} attributes={dimAttr}>
              {"["}
              <span fg={KEY_HINT}>{key}</span>
              {`] ${label}`}
            </text>
          ))}
        </box>
      </box>
      <box style={{ flexDirection: "row", justifyContent: "flex-end", alignItems: "center", flexGrow: 1 }}>
        <box style={{ flexDirection: "row", columnGap: 2 }}>
          {(row2 ?? []).map(([key, label]) => (
            <text key={`${key}:${label}`} fg={textFg} attributes={dimAttr}>
              {"["}
              <span fg={KEY_HINT}>{key}</span>
              {`] ${label}`}
            </text>
          ))}
        </box>
      </box>
    </box>
  );
}
