import { useEffect, useMemo, useState } from "react";
import { TextAttributes, type ScrollBoxRenderable } from "@opentui/core";

import {
  FILTER_BACKGROUND,
  GLYPHS,
  KEY_HINT,
  OVERLAY_SURFACE,
  PANEL_BORDER_ACTIVE,
  TEXT_MUTED,
  TEXT_SUBTLE,
  YAML_COMMENT,
  toneStyles,
} from "../../theme";
import type { LoadStatus, LogOptions } from "../../../lib/k8s/types";

function logLineColor(line: string): string {
  const lower = line.toLowerCase();
  if (/\b(error|err|fatal|panic|critical)\b/.test(lower)) return toneStyles("danger").fg;
  if (/\bwarn(?:ing)?\b/.test(lower)) return toneStyles("warning").fg;
  if (/\binfo(?:rmation)?\b/.test(lower)) return toneStyles("info").fg;
  if (/\bdebug\b/.test(lower)) return TEXT_SUBTLE;
  if (/\btrace\b/.test(lower)) return YAML_COMMENT;
  return TEXT_SUBTLE;
}

export interface LogsDialogActions {
  nextMatch: () => void;
  prevMatch: () => void;
}

export interface LogsDialogProps {
  target?: string | undefined;
  logsText: string;
  status: LoadStatus;
  scrollRef: { current: ScrollBoxRenderable | null };
  logsOptions: LogOptions;
  logsContainer?: string | undefined;
  containers?: string[] | undefined;
  inputMode?: "tail" | "since" | undefined;
  inputValue?: string | undefined;
  onOptionInputChange?: ((value: string) => void) | undefined;
  searchMode?: boolean | undefined;
  searchText?: string | undefined;
  onSearchChange?: ((value: string) => void) | undefined;
  actionsRef?: React.MutableRefObject<LogsDialogActions | null> | undefined;
}

export function LogsDialog({
  target,
  logsText,
  status,
  scrollRef,
  logsOptions,
  logsContainer,
  containers,
  inputMode,
  inputValue,
  onOptionInputChange,
  searchMode,
  searchText,
  onSearchChange,
  actionsRef,
}: LogsDialogProps) {
  const lines = logsText ? logsText.split("\n") : [];
  const palette = toneStyles("info");
  const [currentMatchIdx, setCurrentMatchIdx] = useState(0);

  const matchIndices = useMemo(() => {
    if (!searchText) return [];
    const lower = searchText.toLowerCase();
    return lines.reduce<number[]>((acc, line, i) => {
      if (line.toLowerCase().includes(lower)) acc.push(i);
      return acc;
    }, []);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [logsText, searchText]);

  useEffect(() => {
    if (!searchText) return;
    setCurrentMatchIdx(0);
    const firstLine = matchIndices[0];
    if (firstLine !== undefined) {
      scrollRef.current?.scrollTo(firstLine);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchText]);

  const nextMatch = () => {
    if (matchIndices.length === 0) return;
    const next = (currentMatchIdx + 1) % matchIndices.length;
    setCurrentMatchIdx(next);
    const lineIdx = matchIndices[next];
    if (lineIdx !== undefined) scrollRef.current?.scrollTo(lineIdx);
  };

  const prevMatch = () => {
    if (matchIndices.length === 0) return;
    const prev = (currentMatchIdx - 1 + matchIndices.length) % matchIndices.length;
    setCurrentMatchIdx(prev);
    const lineIdx = matchIndices[prev];
    if (lineIdx !== undefined) scrollRef.current?.scrollTo(lineIdx);
  };

  if (actionsRef) {
    actionsRef.current = { nextMatch, prevMatch };
  }

  const warningFg = toneStyles("warning").fg;
  const multiContainer = (containers?.length ?? 0) > 1;

  return (
    <box
      style={{
        position: "absolute",
        left: "10%",
        top: "8%",
        width: "80%",
        height: "84%",
        border: true,
        borderColor: palette.border,
        borderStyle: "rounded",
        backgroundColor: OVERLAY_SURFACE,
        paddingLeft: 1,
        paddingRight: 1,
        paddingTop: 1,
        paddingBottom: 1,
        flexDirection: "column",
      }}
      title={`Logs  ${target ?? ""}${logsContainer ? `  [${logsContainer}]` : ""}`}
    >
      {/* Options status bar */}
      <box style={{ flexDirection: "row", columnGap: 2, marginBottom: 0 }}>
        <text fg={logsOptions.previous ? warningFg : TEXT_SUBTLE} attributes={TEXT_MUTED}>
          <span fg={KEY_HINT}>P</span>
          {` prev:${logsOptions.previous ? "on" : "off"}`}
        </text>
        <text fg={TEXT_SUBTLE} attributes={TEXT_MUTED}>
          <span fg={KEY_HINT}>T</span>
          {` tail:${logsOptions.tail}`}
        </text>
        {logsOptions.since ? (
          <text fg={TEXT_SUBTLE} attributes={TEXT_MUTED}>
            <span fg={KEY_HINT}>S</span>
            {` since:${logsOptions.since}`}
          </text>
        ) : undefined}
        {multiContainer ? (
          <text fg={TEXT_SUBTLE} attributes={TEXT_MUTED}>
            <span fg={KEY_HINT}>C</span>
            {logsContainer ? ` ctr:${logsContainer}` : " all-ctrs"}
          </text>
        ) : undefined}
      </box>

      {/* Log content */}
      <scrollbox ref={scrollRef} style={{ flexGrow: 1 }} stickyScroll stickyStart="bottom">
        <box style={{ flexDirection: "column", width: "100%" }}>
          {status === "loading" ? (
            <text fg={TEXT_SUBTLE} attributes={TextAttributes.DIM}>
              <span fg={KEY_HINT}>{GLYPHS.dotEmpty}</span>
              {" Loading logs..."}
            </text>
          ) : lines.length === 0 ? (
            <text fg={TEXT_SUBTLE} attributes={TextAttributes.DIM}>
              No logs loaded
            </text>
          ) : (
            lines.map((line, index) => {
              if (searchText) {
                const lowerLine = line.toLowerCase();
                const lowerSearch = searchText.toLowerCase();
                const isMatch = lowerLine.includes(lowerSearch);
                if (!isMatch) {
                  return (
                    <text key={`${index}:${line}`} fg={YAML_COMMENT} attributes={TextAttributes.DIM}>
                      {line}
                    </text>
                  );
                }
                const isCurrentMatch = matchIndices[currentMatchIdx] === index;
                const matchStart = lowerLine.indexOf(lowerSearch);
                const before = line.slice(0, matchStart);
                const matched = line.slice(matchStart, matchStart + searchText.length);
                const after = line.slice(matchStart + searchText.length);
                return (
                  <text key={`${index}:${line}`} fg={logLineColor(line)}>
                    {before}
                    <span fg={warningFg} attributes={isCurrentMatch ? TextAttributes.BOLD : TextAttributes.DIM}>
                      {matched}
                    </span>
                    {after}
                  </text>
                );
              }
              return (
                <text key={`${index}:${line}`} fg={logLineColor(line)}>
                  {line}
                </text>
              );
            })
          )}
        </box>
      </scrollbox>

      {/* Option input row */}
      {inputMode ? (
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
            {inputMode === "tail" ? "Tail lines:" : "Since (e.g. 1h, 30m):"}
          </text>
          <input
            focused
            value={inputValue ?? ""}
            placeholder={inputMode === "tail" ? "120" : "1h"}
            style={{ flexGrow: 1, marginLeft: 1 }}
            onInput={onOptionInputChange}
            onChange={onOptionInputChange}
          />
        </box>
      ) : undefined}

      {/* Search input row */}
      {searchMode ? (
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
          <text fg={KEY_HINT}>/</text>
          <input
            focused
            value={searchText ?? ""}
            placeholder="search..."
            style={{ flexGrow: 1, marginLeft: 1 }}
            onInput={onSearchChange}
            onChange={onSearchChange}
          />
          {matchIndices.length > 0 ? (
            <text fg={TEXT_SUBTLE} attributes={TEXT_MUTED}>
              {` ${currentMatchIdx + 1}/${matchIndices.length}`}
            </text>
          ) : searchText ? (
            <text fg={toneStyles("danger").fg} attributes={TEXT_MUTED}>
              {" no match"}
            </text>
          ) : undefined}
        </box>
      ) : undefined}

      {/* Hints */}
      <box style={{ flexDirection: "row", columnGap: 2, marginTop: 1, justifyContent: "flex-end" }}>
        {inputMode || searchMode ? (
          <text fg={TEXT_SUBTLE} attributes={TEXT_MUTED}>
            <span fg={KEY_HINT}>{GLYPHS.enter}</span>
            {" confirm"}
          </text>
        ) : (
          <>
            <text fg={TEXT_SUBTLE} attributes={TEXT_MUTED}>
              <span fg={KEY_HINT}>{"/"}</span>
              {" search"}
            </text>
            <text fg={TEXT_SUBTLE} attributes={TEXT_MUTED}>
              <span fg={KEY_HINT}>{"↑↓"}</span>
              {" scroll"}
            </text>
          </>
        )}
        <text fg={TEXT_SUBTLE} attributes={TEXT_MUTED}>
          <span fg={KEY_HINT}>{GLYPHS.esc}</span>
          {" close"}
        </text>
      </box>
    </box>
  );
}

export { logLineColor };
