import { TextAttributes, type ScrollBoxRenderable } from "@opentui/core";
import { useEffect, useRef } from "react";

import {
  DANGER,
  FILTER_BACKGROUND,
  GLYPHS,
  KEY_HINT,
  OVERLAY_SURFACE,
  PANEL_BORDER,
  PANEL_BORDER_ACTIVE,
  ROW_SELECTED,
  TEXT_MUTED,
  TEXT_PRIMARY,
  TEXT_SUBTLE,
  toneStyles,
} from "../theme";
import { statusLine } from "../utils";
import type { ActivePortForward, LoadStatus, ResourceRef } from "../../lib/k8s/k8s-contracts";

// ── Shared key-hint row ───────────────────────────────────────────────────────

function KeyHintRow({ hints }: { hints: [string, string][] }) {
  return (
    <box style={{ flexDirection: "row", columnGap: 2, marginTop: 1 }}>
      {hints.map(([key, label]) => (
        <text key={key} fg={TEXT_SUBTLE} attributes={TEXT_MUTED}>
          <span fg={KEY_HINT}>{GLYPHS.enter === key || GLYPHS.esc === key ? key : key}</span>
          {` ${label}`}
        </text>
      ))}
    </box>
  );
}

// ── SelectOverlay ─────────────────────────────────────────────────────────────

export interface SelectOverlayProps {
  title: string;
  items: Array<{ name: string; description: string }>;
  selectedIndex: number;
  onChange: (index: number) => void;
}

export function SelectOverlay({ title, items, selectedIndex, onChange }: SelectOverlayProps) {
  return (
    <box
      style={{
        position: "absolute",
        left: "20%",
        top: "15%",
        width: "60%",
        height: "70%",
        border: true,
        borderColor: PANEL_BORDER_ACTIVE,
        borderStyle: "rounded",
        backgroundColor: OVERLAY_SURFACE,
        padding: 1,
        flexDirection: "column",
      }}
      title={title}
    >
      <box style={{ flexDirection: "row", columnGap: 2 }}>
        <text fg={TEXT_SUBTLE} attributes={TEXT_MUTED}>
          <span fg={KEY_HINT}>{GLYPHS.enter}</span>
          {" select"}
        </text>
        <text fg={TEXT_SUBTLE} attributes={TEXT_MUTED}>
          <span fg={KEY_HINT}>{GLYPHS.esc}</span>
          {" close"}
        </text>
      </box>
      <box style={{ flexGrow: 1, marginTop: 1 }}>
        <select
          focused
          style={{ flexGrow: 1 }}
          backgroundColor={OVERLAY_SURFACE}
          focusedBackgroundColor={OVERLAY_SURFACE}
          textColor={TEXT_PRIMARY}
          focusedTextColor={TEXT_PRIMARY}
          selectedBackgroundColor={ROW_SELECTED}
          selectedTextColor={TEXT_PRIMARY}
          descriptionColor={TEXT_SUBTLE}
          selectedDescriptionColor={TEXT_PRIMARY}
          showDescription
          showScrollIndicator
          selectedIndex={selectedIndex}
          options={items}
          onChange={(index) => onChange(index)}
        />
      </box>
    </box>
  );
}

// ── DeleteConfirmOverlay ──────────────────────────────────────────────────────

export interface DeleteConfirmOverlayProps {
  targets: ResourceRef[];
}

export function DeleteConfirmOverlay({ targets }: DeleteConfirmOverlayProps) {
  const palette = toneStyles("danger");
  const title =
    targets.length <= 1 ? `Delete ${statusLine({ ref: targets[0] })}?` : `Delete ${targets.length} selected resources?`;
  const overlayHeight = Math.min(16, Math.max(9, targets.length + 6));

  return (
    <box
      style={{
        position: "absolute",
        left: "28%",
        top: "28%",
        width: "44%",
        height: overlayHeight,
        border: true,
        borderStyle: "rounded",
        borderColor: palette.border,
        backgroundColor: OVERLAY_SURFACE,
        padding: 1,
        flexDirection: "column",
      }}
      title="Confirm Delete"
    >
      <text fg={palette.fg} attributes={TextAttributes.BOLD}>
        {title}
      </text>
      {targets.length <= 1 ? (
        <text fg={TEXT_SUBTLE} attributes={TEXT_MUTED}>
          Runs kubectl delete on the current selection.
        </text>
      ) : (
        <scrollbox style={{ flexGrow: 1, marginTop: 1 }}>
          <box style={{ flexDirection: "column", width: "100%" }}>
            {targets.map((target) => (
              <text
                key={`${target.kind}:${target.namespace ?? "cluster"}:${target.name}`}
                fg={TEXT_SUBTLE}
                attributes={TEXT_MUTED}
              >
                <span fg={DANGER}>{GLYPHS.cross}</span>
                {" "}
                {statusLine({ ref: target })}
              </text>
            ))}
          </box>
        </scrollbox>
      )}
      <box style={{ flexDirection: "row", columnGap: 2, marginTop: 1 }}>
        <text fg={TEXT_SUBTLE} attributes={TEXT_MUTED}>
          <span fg={DANGER}>{GLYPHS.enter}</span>
          {" confirm"}
        </text>
        <text fg={TEXT_SUBTLE} attributes={TEXT_MUTED}>
          <span fg={KEY_HINT}>{GLYPHS.esc}</span>
          {" cancel"}
        </text>
      </box>
    </box>
  );
}

// ── PortForwardOverlay ────────────────────────────────────────────────────────

export interface PortForwardOverlayProps {
  target: string;
  suggestedLocalPort: number;
  remotePort: number;
  localPortValue: string;
  onChange: (value: string) => void;
}

export function PortForwardOverlay({
  target,
  suggestedLocalPort,
  remotePort,
  localPortValue,
  onChange,
}: PortForwardOverlayProps) {
  const palette = toneStyles("accent");

  return (
    <box
      style={{
        position: "absolute",
        left: "28%",
        top: "24%",
        width: "44%",
        height: 12,
        border: true,
        borderStyle: "rounded",
        borderColor: palette.border,
        backgroundColor: OVERLAY_SURFACE,
        padding: 1,
        flexDirection: "column",
      }}
      title="Port Forward"
    >
      <text fg={palette.fg} attributes={TextAttributes.BOLD}>
        <span fg={KEY_HINT}>{GLYPHS.forward}</span>
        {`  ${target}`}
      </text>
      <text fg={TEXT_SUBTLE} attributes={TEXT_MUTED}>
        {`Remote `}
        <span fg={TEXT_PRIMARY}>{remotePort}</span>
        {`  ${GLYPHS.sep}  Suggested local `}
        <span fg={TEXT_PRIMARY}>{suggestedLocalPort}</span>
      </text>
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
          Local:
        </text>
        <input
          focused
          value={localPortValue}
          placeholder={String(suggestedLocalPort)}
          style={{ flexGrow: 1, marginLeft: 1 }}
          onInput={onChange}
          onChange={onChange}
        />
      </box>
      <box style={{ flexDirection: "row", columnGap: 2, marginTop: 1 }}>
        <text fg={TEXT_SUBTLE} attributes={TEXT_MUTED}>
          <span fg={KEY_HINT}>{GLYPHS.enter}</span>
          {" start"}
        </text>
        <text fg={TEXT_SUBTLE} attributes={TEXT_MUTED}>
          <span fg={KEY_HINT}>{GLYPHS.esc}</span>
          {" cancel"}
        </text>
      </box>
    </box>
  );
}

// ── LogsDialog ────────────────────────────────────────────────────────────────

export interface LogsDialogProps {
  target?: string | undefined;
  logsText: string;
  status: LoadStatus;
  scrollRef: { current: ScrollBoxRenderable | null };
}

export function LogsDialog({ target, logsText, status, scrollRef }: LogsDialogProps) {
  const lines = logsText ? logsText.split("\n") : [];
  const palette = toneStyles("neutral");

  useEffect(() => {
    scrollRef.current?.scrollTo({ x: 0, y: Number.MAX_SAFE_INTEGER });
  }, [logsText, status, target]);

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
      title={`Logs  ${target ?? ""}`}
    >
      <box style={{ flexDirection: "row", columnGap: 2, marginBottom: 1 }}>
        <text fg={TEXT_SUBTLE} attributes={TEXT_MUTED}>
          Streaming from latest line.
        </text>
        <text fg={TEXT_SUBTLE} attributes={TEXT_MUTED}>
          <span fg={KEY_HINT}>{GLYPHS.esc}</span>
          {" close"}
        </text>
      </box>
      <scrollbox ref={scrollRef} style={{ flexGrow: 1 }}>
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
            lines.map((line, index) => (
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

// ── ScaleDialog ───────────────────────────────────────────────────────────────

export interface ScaleDialogProps {
  target: string;
  currentReplicas?: number | undefined;
  replicasValue: string;
  onChange: (value: string) => void;
}

export function ScaleDialog({ target, currentReplicas, replicasValue, onChange }: ScaleDialogProps) {
  const palette = toneStyles("accent");

  return (
    <box
      style={{
        position: "absolute",
        left: "28%",
        top: "30%",
        width: "44%",
        height: 12,
        border: true,
        borderStyle: "rounded",
        borderColor: palette.border,
        backgroundColor: OVERLAY_SURFACE,
        padding: 1,
        flexDirection: "column",
      }}
      title="Scale Replicas"
    >
      <text fg={palette.fg} attributes={TextAttributes.BOLD}>
        {target}
      </text>
      <text fg={TEXT_SUBTLE} attributes={TEXT_MUTED}>
        {currentReplicas !== undefined ? (
          <>
            {"Current  "}
            <span fg={TEXT_PRIMARY} attributes={TextAttributes.BOLD}>{currentReplicas}</span>
            {" replicas"}
          </>
        ) : (
          "Replicas unknown"
        )}
      </text>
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
          Target:
        </text>
        <input
          focused
          value={replicasValue}
          placeholder={currentReplicas !== undefined ? String(currentReplicas) : "0"}
          style={{ flexGrow: 1, marginLeft: 1 }}
          onInput={onChange}
          onChange={onChange}
        />
      </box>
      <box style={{ flexDirection: "row", columnGap: 2, marginTop: 1 }}>
        <text fg={TEXT_SUBTLE} attributes={TEXT_MUTED}>
          <span fg={KEY_HINT}>{GLYPHS.enter}</span>
          {" scale"}
        </text>
        <text fg={TEXT_SUBTLE} attributes={TEXT_MUTED}>
          <span fg={KEY_HINT}>{GLYPHS.esc}</span>
          {" cancel"}
        </text>
      </box>
    </box>
  );
}
