import { KEY_HINT, ATTR_DIM, TEXT_SUBTLE, toneStyles } from "../theme";
import { FOOTER_PADDING } from "../constants";

export interface FooterProps {
  hintRows: [string, string][][];
}

function FooterHintRow({ hints }: { hints: [string, string][] }) {
  return (
    <box style={{ flexDirection: "row", justifyContent: "flex-end", alignItems: "center", flexGrow: 1 }}>
      <box style={{ flexDirection: "row", columnGap: 2 }}>
        {hints.map(([key, label], index) => (
          <text key={`${index}:${key}:${label}`} fg={TEXT_SUBTLE} attributes={ATTR_DIM}>
            {"["}
            <span fg={KEY_HINT}>{key}</span>
            {`] ${label}`}
          </text>
        ))}
      </box>
    </box>
  );
}

export function Footer({ hintRows }: FooterProps) {
  const palette = toneStyles("neutral");
  const [row1, row2] = hintRows;

  return (
    <box
      style={{
        height: 4,
        border: true,
        borderColor: palette.border,
        borderStyle: "rounded",
        backgroundColor: palette.bg,
        paddingLeft: FOOTER_PADDING,
        paddingRight: FOOTER_PADDING,
        flexDirection: "column",
      }}
    >
      <FooterHintRow hints={row1 ?? []} />
      <FooterHintRow hints={row2 ?? []} />
    </box>
  );
}
