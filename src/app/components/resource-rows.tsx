import { TextAttributes, type ScrollBoxRenderable } from "@opentui/core";
import { useEffect, useRef } from "react";

import { GLYPHS, KEY_HINT, ROW_SELECTED, ROW_SELECTED_ALT, TEXT_PRIMARY, TEXT_SUBTLE, toneStyles } from "../theme";
import { resourceEmptyState, statusTone } from "../utils";
import type { LoadStatus, ResourceListItem } from "../../lib/k8s/k8s-contracts";

export interface PodMetricEntry {
  cpu: string;
  memory: string;
}

export interface NodeMetricEntry {
  cpu: string;
  memory: string;
  cpuPct: number;
  memPct: number;
}

export interface ResourceRowsProps {
  resources: ResourceListItem[];
  selectedName?: string | undefined;
  selectedNames: string[];
  status: LoadStatus;
  filter: string;
  /** Set of "kind:name" keys for resources with active port-forwards */
  activeForwardKeys: ReadonlySet<string>;
  podMetrics?: Record<string, PodMetricEntry> | undefined;
  nodeMetrics?: Record<string, NodeMetricEntry> | undefined;
  onSelect: (name?: string | undefined) => void;
  onToggleSelected: (name: string) => void;
  onActivate: () => void;
}

export function ResourceRows({
  resources,
  selectedName,
  selectedNames,
  status,
  filter,
  activeForwardKeys,
  podMetrics,
  nodeMetrics,
  onSelect,
  onToggleSelected,
  onActivate,
}: ResourceRowsProps) {
  const scrollRef = useRef<ScrollBoxRenderable | null>(null);

  useEffect(() => {
    if (selectedName) {
      scrollRef.current?.scrollChildIntoView(`resource:${selectedName}`);
    }
  }, [selectedName, resources]);

  if (resources.length === 0) {
    return (
      <text fg={TEXT_SUBTLE} attributes={TextAttributes.DIM}>
        {resourceEmptyState(status, filter)}
      </text>
    );
  }

  return (
    <scrollbox ref={scrollRef} onMouseDown={onActivate} style={{ flexGrow: 1 }}>
      <box style={{ flexDirection: "column", width: "100%" }}>
        {resources.map((resource) => {
          const selected = resource.ref.name === selectedName;
          const marked = selectedNames.includes(resource.ref.name);
          const palette = toneStyles(statusTone(resource.status));

          // Determine status glyph
          const tone = statusTone(resource.status);
          const statusGlyph =
            tone === "danger" ? GLYPHS.cross :
            tone === "warning" ? GLYPHS.warn :
            tone === "success" ? GLYPHS.dot :
            GLYPHS.dotEmpty;

          const hasActiveForward = activeForwardKeys.has(
            `${resource.ref.kind.toLowerCase()}:${resource.ref.name}`
          );

          // Metrics suffix
          const kind = resource.ref.kind.toLowerCase();
          const pm = podMetrics?.[resource.ref.name];
          const nm = nodeMetrics?.[resource.ref.name];
          let metricsSuffix = "";
          if (pm) {
            metricsSuffix = `  cpu ${pm.cpu}  mem ${pm.memory}`;
          } else if (nm) {
            const cpuTone = nm.cpuPct > 85 ? "danger" : nm.cpuPct > 60 ? "warning" : "success";
            const memTone = nm.memPct > 85 ? "danger" : nm.memPct > 60 ? "warning" : "success";
            void cpuTone; void memTone; // used in JSX below
            metricsSuffix = `  cpu ${nm.cpu} (${nm.cpuPct}%)  mem ${nm.memory} (${nm.memPct}%)`;
          }
          void kind;

          return (
            <box
              id={`resource:${resource.ref.name}`}
              key={`${resource.ref.kind}:${resource.ref.namespace ?? "cluster"}:${resource.ref.name}`}
              onMouseDown={() => {
                onActivate();
                onSelect(resource.ref.name);
              }}
              style={{
                width: "100%",
                flexDirection: "column",
                paddingLeft: 1,
                paddingRight: 1,
                backgroundColor: selected ? ROW_SELECTED : marked ? ROW_SELECTED_ALT : undefined,
              }}
            >
              {/* Name row: cursor ▶ + mark ◆/◇ + name + optional forward icon */}
              <text fg={TEXT_PRIMARY} attributes={selected ? TextAttributes.BOLD : undefined}>
                <span fg={selected ? palette.fg : "transparent"}>{GLYPHS.cursor}</span>
                {" "}
                <span
                  fg={marked ? palette.fg : TEXT_SUBTLE}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    onToggleSelected(resource.ref.name);
                  }}
                >
                  {marked ? GLYPHS.marked : GLYPHS.unmarked}
                </span>
                {` ${resource.ref.name}`}
                {hasActiveForward ? (
                  <span fg={KEY_HINT}>{` ${GLYPHS.forward}`}</span>
                ) : undefined}
              </text>
              {/* Status row: dot + status text + age + summary */}
              <text fg={palette.fg}>
                {"     "}
                <span fg={palette.fg}>{statusGlyph}</span>
                {` ${resource.status}  ${resource.age}${resource.summary ? `  ${resource.summary}` : ""}${metricsSuffix}`}
              </text>
            </box>
          );
        })}
      </box>
    </scrollbox>
  );
}
