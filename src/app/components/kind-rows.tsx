import { TextAttributes, type ScrollBoxRenderable } from "@opentui/core";
import { useEffect, useRef } from "react";

import { DANGER, GLYPHS, KEY_HINT, ROW_SELECTED_ALT, TEXT_PRIMARY, TEXT_SUBTLE } from "../theme";
import { kindDescription } from "../utils";
import type { LoadStatus, ResourceKind } from "../../lib/k8s/types";

export interface KindRowsProps {
  resourceKinds: ResourceKind[];
  selectedKind: string;
  status: LoadStatus;
  onSelect: (kind: string) => void;
  onActivate: () => void;
}

export function KindRows({ resourceKinds, selectedKind, status, onSelect, onActivate }: KindRowsProps) {
  const scrollRef = useRef<ScrollBoxRenderable | null>(null);

  useEffect(() => {
    scrollRef.current?.scrollChildIntoView(`kind:${selectedKind}`);
  }, [selectedKind]);

  if (status === "error") {
    return (
      <text fg={DANGER} attributes={TextAttributes.BOLD}>
        Failed to load resources
      </text>
    );
  }

  if (resourceKinds.length === 0) {
    return (
      <text fg={TEXT_SUBTLE} attributes={TextAttributes.DIM}>
        {status === "loading" ? "Loading resources..." : "No discovered resources"}
      </text>
    );
  }

  return (
    <scrollbox ref={scrollRef} onMouseDown={onActivate} style={{ flexGrow: 1 }}>
      <box style={{ flexDirection: "column", width: "100%" }}>
        {resourceKinds.map((kind) => {
          const selected = kind.name === selectedKind;

          return (
            <box
              id={`kind:${kind.name}`}
              key={kind.name}
              onMouseDown={() => {
                onActivate();
                onSelect(kind.name);
              }}
              style={{
                width: "100%",
                flexDirection: "column",
                paddingLeft: 1,
                paddingRight: 1,
                backgroundColor: selected ? ROW_SELECTED_ALT : undefined,
              }}
            >
              <text fg={selected ? TEXT_PRIMARY : TEXT_SUBTLE} attributes={selected ? TextAttributes.BOLD : TextAttributes.DIM}>
                <span fg={selected ? KEY_HINT : "transparent"}>{GLYPHS.cursor}</span>
                {` ${kind.name}`}
              </text>
              <text fg={TEXT_SUBTLE} attributes={TextAttributes.DIM}>
                {"   "}
                {kindDescription(kind)}
              </text>
            </box>
          );
        })}
      </box>
    </scrollbox>
  );
}
