import { RGBA, SyntaxStyle } from "@opentui/core";

const C = {
  property: "#7aa2f7",
  string: "#9ece6a",
  number: "#ff9e64",
  boolean: "#ff9e64",
  constant: "#ff9e64",
  comment: "#4e5f88",
  label: "#bb9af7",
  type: "#f7768e",
  attribute: "#7dcfff",
  punctuation: "#89ddff",
  default: "#d4e1f7",
};

export const yamlSyntaxStyle = SyntaxStyle.fromStyles({
  property: { fg: RGBA.fromHex(C.property) },
  string: { fg: RGBA.fromHex(C.string) },
  number: { fg: RGBA.fromHex(C.number) },
  boolean: { fg: RGBA.fromHex(C.boolean) },
  "constant.builtin": { fg: RGBA.fromHex(C.constant) },
  comment: { fg: RGBA.fromHex(C.comment), dim: true },
  label: { fg: RGBA.fromHex(C.label) },
  type: { fg: RGBA.fromHex(C.type) },
  attribute: { fg: RGBA.fromHex(C.attribute) },
  "punctuation.delimiter": { fg: RGBA.fromHex(C.punctuation) },
  "punctuation.bracket": { fg: RGBA.fromHex(C.punctuation) },
  "punctuation.special": { fg: RGBA.fromHex(C.punctuation) },
  default: { fg: RGBA.fromHex(C.default) },
});
