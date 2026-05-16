import { YAML_COMMENT, YAML_KEY, TEXT_SUBTLE, YAML_VALUE } from "../theme";

export interface YamlToken {
  text: string;
  fg: string;
}

export function tokenizeDescribeLine(line: string): YamlToken[] {
  if (!line.trim()) {
    return [{ text: line || " ", fg: TEXT_SUBTLE }];
  }

  if (/^[A-Z][A-Za-z ]+:/.test(line.trimStart()) && !line.startsWith(" ")) {
    const colonIdx = line.indexOf(":");
    const key = line.slice(0, colonIdx);
    const rest = line.slice(colonIdx + 1);
    return [
      { text: key, fg: YAML_KEY },
      { text: ":", fg: TEXT_SUBTLE },
      { text: rest, fg: YAML_VALUE },
    ];
  }

  const colonSpaceIdx = line.indexOf(":  ");
  if (colonSpaceIdx > 0) {
    const key = line.slice(0, colonSpaceIdx);
    const value = line.slice(colonSpaceIdx + 1);
    return [
      { text: key, fg: TEXT_SUBTLE },
      { text: value, fg: YAML_VALUE },
    ];
  }

  const colonIdx = line.indexOf(":");
  if (colonIdx > 0 && colonIdx < line.length - 1) {
    const key = line.slice(0, colonIdx);
    const value = line.slice(colonIdx + 1);
    return [
      { text: key, fg: TEXT_SUBTLE },
      { text: ":", fg: TEXT_SUBTLE },
      { text: value, fg: YAML_VALUE },
    ];
  }

  return [{ text: line, fg: TEXT_SUBTLE }];
}

export function tokenizeYamlLine(line: string): YamlToken[] {
  if (!line.trim()) {
    return [{ text: line || " ", fg: TEXT_SUBTLE }];
  }

  if (/^\s*#/.test(line)) {
    return [{ text: line, fg: YAML_COMMENT }];
  }

  const indentLen = line.length - line.trimStart().length;
  const indent = line.slice(0, indentLen);
  let rest = line.trimStart();

  let listMarker = "";
  if (rest.startsWith("- ")) {
    listMarker = "- ";
    rest = rest.slice(2);
  } else if (rest === "-") {
    return [{ text: line, fg: TEXT_SUBTLE }];
  }

  const colonSpaceIdx = rest.indexOf(": ");
  const isKeyOnly = rest === rest.trimEnd() && rest.endsWith(":");

  if (colonSpaceIdx !== -1) {
    const key = rest.slice(0, colonSpaceIdx);
    const value = rest.slice(colonSpaceIdx + 2);
    return [
      { text: indent + listMarker, fg: TEXT_SUBTLE },
      { text: key, fg: YAML_KEY },
      { text: ": ", fg: TEXT_SUBTLE },
      { text: value, fg: YAML_VALUE },
    ];
  }

  if (isKeyOnly) {
    const key = rest.slice(0, -1);
    return [
      { text: indent + listMarker, fg: TEXT_SUBTLE },
      { text: key, fg: YAML_KEY },
      { text: ":", fg: TEXT_SUBTLE },
    ];
  }

  return [{ text: line, fg: TEXT_SUBTLE }];
}
