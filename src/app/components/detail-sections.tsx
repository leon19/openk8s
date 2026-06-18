import { TextAttributes } from "@opentui/core";

import { GLYPHS, KEY_HINT, TEXT_PRIMARY, TEXT_SUBTLE, toneStyles } from "../theme";
import type { EventItem, ResourceDetailLine, ResourceDetailSection } from "../../lib/k8s/types";

export interface EventListProps {
  events: EventItem[];
  status: string;
}

export function EventList({ events, status }: EventListProps) {
  if (status === "loading") {
    return (
      <text fg={TEXT_SUBTLE} attributes={TextAttributes.DIM}>
        Loading events...
      </text>
    );
  }

  if (events.length === 0) {
    return (
      <text fg={TEXT_SUBTLE} attributes={TextAttributes.DIM}>
        No related events
      </text>
    );
  }

  return (
    <box style={{ flexDirection: "column", width: "100%" }}>
      {events.map((event, index) => {
        const isWarning = event.type.toLowerCase() === "warning";
        const palette = toneStyles(isWarning ? "warning" : "info");
        const typeGlyph = isWarning ? GLYPHS.warn : GLYPHS.dot;

        return (
          <box key={`${event.reason}:${event.age}:${index}`} style={{ flexDirection: "column", marginBottom: 1 }}>
            <text fg={palette.fg}>
              <span fg={palette.border}>{typeGlyph}</span>
              {` ${event.type}  `}
              <span fg={TEXT_SUBTLE}>{GLYPHS.sep}</span>
              {`  ${event.reason}  ${event.age}`}
            </text>
            <text fg={TEXT_SUBTLE} attributes={TextAttributes.DIM}>{`  ${event.source}  ${event.message}`}</text>
          </box>
        );
      })}
    </box>
  );
}

export interface DetailSectionsInternalProps {
  sections: ResourceDetailSection[];
  revealedIds: string[];
  revealedSecretValues: Record<string, string>;
  onToggleReveal: (id: string) => void;
  onCopyText: (text: string, label?: string) => void;
}

export function DetailSectionsInternal({ sections, revealedIds, revealedSecretValues, onToggleReveal, onCopyText }: DetailSectionsInternalProps) {
  return (
    <box style={{ flexDirection: "column", width: "100%" }}>
      {sections.map((section, sectionIndex) => (
        <box key={`${sectionIndex}:${section.title}`} style={{ flexDirection: "column", marginBottom: 1 }}>
          <text fg={KEY_HINT}>
            {"─ "}
            <span fg={TEXT_PRIMARY} attributes={TextAttributes.BOLD}>{section.title}</span>
          </text>
          {section.lines.map((line, index) => {
            const structuredLine: ResourceDetailLine | undefined =
              typeof line === "string" ? undefined : line;
            const lineId = structuredLine?.id ?? line as string;
            const isRevealable = !!(structuredLine?.revealable && structuredLine.revealedText);
            const isRevealed = isRevealable && revealedIds.includes(structuredLine!.id);

            const fetchedValue = structuredLine ? revealedSecretValues[structuredLine.id] : undefined;

            const rawText = structuredLine?.text ?? (line as string);
            const displayText = isRevealable && isRevealed
              ? (fetchedValue ?? structuredLine!.revealedText ?? rawText)
              : rawText;
            const copyValue = fetchedValue ?? structuredLine?.revealedText ?? rawText;
            const hasCopyButton = structuredLine !== undefined;

            const copyLabel: string | undefined = structuredLine
              ? (() => {
                  const eqIdx = rawText.indexOf("=");
                  if (eqIdx > 0) return rawText.slice(0, eqIdx);
                  const spaceIdx = rawText.indexOf(" ");
                  return spaceIdx > 0 ? rawText.slice(0, spaceIdx) : rawText;
                })()
              : undefined;

            return (
              <box
                key={`${section.title}:${index}:${lineId}`}
                style={{ flexDirection: "row", width: "100%" }}
              >
                <box
                  onMouseDown={isRevealable ? () => onToggleReveal(structuredLine!.id) : undefined}
                  style={{ flexGrow: 1 }}
                >
                  <text fg={TEXT_SUBTLE} attributes={TextAttributes.DIM}>
                    {"  "}
                    {displayText}
                  </text>
                </box>
                {isRevealable && (
                  <box
                    onMouseDown={() => onToggleReveal(structuredLine!.id)}
                    style={{ paddingLeft: 1 }}
                  >
                    <text fg={KEY_HINT} attributes={TextAttributes.DIM}>
                      {isRevealed ? "[hide]" : "[reveal]"}
                    </text>
                  </box>
                )}
                {hasCopyButton && (
                  <box onMouseDown={() => onCopyText(copyValue, copyLabel)} style={{ paddingLeft: 1 }}>
                    <text fg={KEY_HINT} attributes={TextAttributes.DIM}>
                      {"[copy]"}
                    </text>
                  </box>
                )}
              </box>
            );
          })}
        </box>
      ))}
    </box>
  );
}
