import { TextAttributes } from "@opentui/core";

import { FILTER_BACKGROUND, GLYPHS, KEY_HINT, OVERLAY_SURFACE, PANEL_BORDER_ACTIVE, ATTR_DIM, TEXT_SUBTLE, toneStyles } from "../../theme";

export const DIALOG_LEFT = "28%";
export const DIALOG_TOP = "20%";
export const DIALOG_WIDTH = "44%";

const GLYPH_VALUES: ReadonlySet<string> = new Set<string>(Object.values(GLYPHS));

export function isGlyph(value: string): boolean {
  return GLYPH_VALUES.has(value);
}

export function KeyHintRow({ hints, justifyContent = "flex-end" }: { hints: [string, string][]; justifyContent?: string }) {
  return (
    <box style={{ flexDirection: "row", columnGap: 2, marginTop: 1, justifyContent: justifyContent as "flex-end" | "flex-start" | "center" }}>
      {hints.map(([key, label], index) => (
        <text key={`${index}:${key}`} fg={TEXT_SUBTLE} attributes={ATTR_DIM}>
          <span fg={KEY_HINT}>{key}</span>
          {` ${label}`}
        </text>
      ))}
    </box>
  );
}

export interface TextInputProps {
  label: string;
  value: string;
  placeholder?: string | undefined;
  onChange: (value: string) => void;
  focused?: boolean | undefined;
}

export function TextInput({ label, value, placeholder, onChange, focused = true }: TextInputProps) {
  return (
    <box
      style={{
        border: true,
        borderColor: PANEL_BORDER_ACTIVE,
        borderStyle: "rounded",
        backgroundColor: FILTER_BACKGROUND,
        paddingLeft: 1,
        paddingRight: 1,
        marginTop: 1,
        height: 3,
        justifyContent: "center",
        alignItems: "center",
        flexDirection: "row",
      }}
    >
      <text fg={TEXT_SUBTLE} attributes={TextAttributes.DIM}>
        {label}
      </text>
      <input
        focused={focused}
        value={value}
        placeholder={placeholder ?? ""}
        style={{ flexGrow: 1, marginLeft: 1 }}
        onInput={onChange}
        onChange={onChange}
      />
    </box>
  );
}

export interface DialogFrameProps {
  title: string;
  tone: "accent" | "warning" | "danger" | "info" | "success" | "neutral";
  height: number;
  children: React.ReactNode;
}

export function DialogFrame({ title, tone, height, children }: DialogFrameProps) {
  const palette = toneStyles(tone);
  return (
    <box
      style={{
        position: "absolute",
        left: DIALOG_LEFT,
        top: DIALOG_TOP,
        width: DIALOG_WIDTH,
        height,
        border: true,
        borderStyle: "rounded",
        borderColor: palette.border,
        backgroundColor: OVERLAY_SURFACE,
        padding: 1,
        flexDirection: "column",
      }}
      title={title}
    >
      {children}
    </box>
  );
}
