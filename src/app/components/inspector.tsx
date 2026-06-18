import { TextAttributes } from "@opentui/core";

import {
  GLYPHS,
  KEY_HINT,
  PANEL_BORDER,
  PANEL_BORDER_ACTIVE,
  ROW_SELECTED,
  TEXT_PRIMARY,
  TEXT_SUBTLE,
} from "../theme";
import { tokenizeYamlLine, tokenizeDescribeLine } from "./inspector-tokens";
import { EventList, DetailSectionsInternal } from "./detail-sections";
import type { EventItem, InspectorTab, PaneId, ResourceDetail } from "../../lib/k8s/types";

export const INSPECTOR_TABS: Array<{ id: InspectorTab; label: string; hotkey: string }> = [
  { id: "summary", label: "Summary", hotkey: "s" },
  { id: "yaml", label: "YAML", hotkey: "y" },
  { id: "events", label: "Events", hotkey: "v" },
  { id: "describe", label: "Describe", hotkey: "i" },
];

export interface InspectorTabsProps {
  activeTab: InspectorTab;
  activePane: PaneId;
  onSelect: (tab: InspectorTab) => void;
}

export function InspectorTabs({ activeTab, activePane, onSelect }: InspectorTabsProps) {
  return (
    <box style={{ flexDirection: "row", marginBottom: 0 }}>
      {INSPECTOR_TABS.map((tab) => {
        const selected = tab.id === activeTab;
        const isActive = selected && activePane === "inspector";

        return (
          <box key={tab.id} onMouseDown={() => onSelect(tab.id)} style={{ flexGrow: 1, flexDirection: "column" }}>
            <box
              style={{
                height: 2,
                backgroundColor: selected ? ROW_SELECTED : undefined,
                paddingLeft: 1,
                paddingRight: 1,
                justifyContent: "center",
                alignItems: "center",
              }}
            >
              <text
                fg={selected ? TEXT_PRIMARY : TEXT_SUBTLE}
                attributes={isActive ? TextAttributes.BOLD : TextAttributes.DIM}
              >
                <span fg={selected ? KEY_HINT : TEXT_SUBTLE}>
                  {selected ? GLYPHS.dot : GLYPHS.dotEmpty}
                </span>
                {` ${tab.label}`}
              </text>
            </box>
            <box
              style={{
                height: 1,
                backgroundColor: selected ? PANEL_BORDER_ACTIVE : PANEL_BORDER,
              }}
            />
          </box>
        );
      })}
    </box>
  );
}

export interface InspectorBodyProps {
  activeTab: InspectorTab;
  detail?: ResourceDetail | undefined;
  detailStatus: string;
  events: EventItem[];
  eventsStatus: string;
  fallbackLines: string[];
  active: boolean;
  onActivate: () => void;
  revealedDetailLineIds: string[];
  revealedSecretValues: Record<string, string>;
  onToggleReveal: (id: string) => void;
  onCopyText: (text: string, label?: string) => void;
}

export function InspectorBody({
  activeTab,
  detail,
  detailStatus,
  events,
  eventsStatus,
  fallbackLines,
  active,
  onActivate,
  revealedDetailLineIds,
  revealedSecretValues,
  onToggleReveal,
  onCopyText,
}: InspectorBodyProps) {
  if (activeTab === "yaml") {
    return (
      <box style={{ flexGrow: 1, flexDirection: "column" }}>
        <box style={{ height: 1 }} />
        <scrollbox
          focused={active}
          scrollX
          horizontalScrollbarOptions={{ showArrows: false }}
          onMouseDown={() => {
            onActivate();
            if (detail?.yaml) onCopyText(detail.yaml, "YAML");
          }}
          flexGrow={1}
        >
          <box style={{ flexDirection: "column", paddingRight: 1 }}>
            {detail ? (
              detail.yaml.split("\n").map((line, index) => {
                const tokens = tokenizeYamlLine(line);
                return (
                  <box key={`${index}:${line}`} style={{ flexDirection: "row" }}>
                    {tokens.map((token, tokenIndex) => (
                      <text key={tokenIndex} fg={token.fg} wrapMode="none">
                        {token.text}
                      </text>
                    ))}
                  </box>
                );
              })
            ) : detailStatus === "loading" ? (
              <text fg={TEXT_SUBTLE} attributes={TextAttributes.DIM}>
                Loading YAML...
              </text>
            ) : (
              <text fg={TEXT_SUBTLE} attributes={TextAttributes.DIM}>
                No YAML available
              </text>
            )}
          </box>
        </scrollbox>
      </box>
    );
  }

  if (activeTab === "describe") {
    return (
      <box style={{ flexGrow: 1, flexDirection: "column" }}>
        <box style={{ height: 1 }} />
        <scrollbox
          focused={active}
          scrollX
          horizontalScrollbarOptions={{ showArrows: false }}
          onMouseDown={onActivate}
          flexGrow={1}
        >
          <box style={{ flexDirection: "column", paddingRight: 1 }}>
            {detail?.describe ? (
              detail.describe.split("\n").map((line, index) => {
                const tokens = tokenizeDescribeLine(line);
                return (
                  <box key={`${index}:${line}`} style={{ flexDirection: "row" }}>
                    {tokens.map((token, tokenIndex) => (
                      <text key={tokenIndex} fg={token.fg} wrapMode="none">
                        {token.text}
                      </text>
                    ))}
                  </box>
                );
              })
            ) : detailStatus === "loading" ? (
              <text fg={TEXT_SUBTLE} attributes={TextAttributes.DIM}>
                Loading describe output...
              </text>
            ) : (
              <text fg={TEXT_SUBTLE} attributes={TextAttributes.DIM}>
                No describe output available
              </text>
            )}
          </box>
        </scrollbox>
      </box>
    );
  }

  return (
    <box style={{ flexGrow: 1, flexDirection: "column" }}>
      <box style={{ height: 1 }} />
      <scrollbox focused={active} onMouseDown={onActivate} flexGrow={1}>
        <box style={{ flexDirection: "column", width: "100%", paddingRight: 1 }}>
          {activeTab === "events" ? (
            <EventList events={events} status={eventsStatus} />
          ) : detail ? (
            <DetailSectionsInternal
              sections={detail.summarySections}
              revealedIds={revealedDetailLineIds}
              revealedSecretValues={revealedSecretValues}
              onToggleReveal={onToggleReveal}
              onCopyText={onCopyText}
            />
          ) : detailStatus === "loading" ? (
            <text fg={TEXT_SUBTLE} attributes={TextAttributes.DIM}>
              Loading resource detail...
            </text>
          ) : (
            fallbackLines.map((line, index) => (
              <text key={`${index}:${line}`} fg={TEXT_SUBTLE} attributes={TextAttributes.DIM}>
                {line}
              </text>
            ))
          )}
        </box>
      </scrollbox>
    </box>
  );
}
