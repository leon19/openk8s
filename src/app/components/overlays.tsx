import { TextAttributes, type ScrollBoxRenderable } from "@opentui/core";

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
  YAML_COMMENT,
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

// ── Shared dialog position ────────────────────────────────────────────────────

const DIALOG_LEFT = "28%";
const DIALOG_TOP = "20%";
const DIALOG_WIDTH = "44%";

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
      <box style={{ flexGrow: 1 }}>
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
      <box style={{ flexDirection: "row", columnGap: 2, marginTop: 1, justifyContent: "flex-end" }}>
        <text fg={TEXT_SUBTLE} attributes={TEXT_MUTED}>
          <span fg={KEY_HINT}>{GLYPHS.enter}</span>
          {" select"}
        </text>
        <text fg={TEXT_SUBTLE} attributes={TEXT_MUTED}>
          <span fg={KEY_HINT}>{GLYPHS.esc}</span>
          {" close"}
        </text>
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
  const overlayHeight = Math.min(22, Math.max(9, targets.length + 8));

  return (
    <box
      style={{
        position: "absolute",
        left: DIALOG_LEFT,
        top: DIALOG_TOP,
        width: DIALOG_WIDTH,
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
      <box style={{ flexDirection: "row", columnGap: 2, marginTop: 1, justifyContent: "flex-end" }}>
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

export interface PortForwardEntry {
  remotePort: number;
  suggestedLocalPort: number;
  activeForward?: ActivePortForward | undefined;
}

export interface PortForwardOverlayProps {
  target: string;
  /** All ports declared on the resource, merged with active-forward status */
  entries: PortForwardEntry[];
  /** Index into entries that has keyboard focus */
  selectedIndex: number;
  /** Current value of the local-port input (for the selected inactive entry) */
  localPortValue: string;
  onChange: (value: string) => void;
}

export function buildPortForwardEntries(
  portForwards: { localPort: number; remotePort: number }[],
  activeForwards: ActivePortForward[],
): PortForwardEntry[] {
  const entries: PortForwardEntry[] = portForwards.map((pf) => ({
    remotePort: pf.remotePort,
    suggestedLocalPort: pf.localPort,
    activeForward: activeForwards.find((af) => af.remotePort === pf.remotePort),
  }));

  // Append any active forwards whose remotePort is not already in portForwards
  for (const af of activeForwards) {
    if (!entries.some((e) => e.remotePort === af.remotePort)) {
      entries.push({ remotePort: af.remotePort, suggestedLocalPort: af.localPort, activeForward: af });
    }
  }

  return entries;
}

export function PortForwardOverlay({
  target,
  entries,
  selectedIndex,
  localPortValue,
  onChange,
}: PortForwardOverlayProps) {
  const palette = toneStyles("accent");
  const selectedEntry = entries[selectedIndex];
  const selectedIsActive = Boolean(selectedEntry?.activeForward);
  const anyActive = entries.some((e) => e.activeForward);
  const anyInactive = entries.some((e) => !e.activeForward);

  // height: border(2) + padding(2) + title(1) + list rows(N) + input(4 if inactive selected) + gap(1) + hints(1)
  const inputSection = selectedEntry && !selectedIsActive ? 4 : 0;
  const overlayHeight = Math.min(26, 7 + entries.length + inputSection);

  return (
    <box
      style={{
        position: "absolute",
        left: DIALOG_LEFT,
        top: DIALOG_TOP,
        width: DIALOG_WIDTH,
        height: overlayHeight,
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

      <box style={{ flexDirection: "column", marginTop: 1 }}>
        {entries.map((entry, index) => {
          const selected = index === selectedIndex;
          const fwd = entry.activeForward;
          const fwdPalette = fwd
            ? toneStyles(fwd.status === "ready" ? "success" : "warning")
            : toneStyles("neutral");
          const statusDot = fwd ? GLYPHS.dot : GLYPHS.dotEmpty;

          return (
            <text
              key={entry.remotePort}
              fg={selected ? TEXT_PRIMARY : TEXT_SUBTLE}
              attributes={selected ? undefined : TextAttributes.DIM}
            >
              <span fg={selected ? palette.fg : "transparent"}>{GLYPHS.cursor}</span>
              {" "}
              <span fg={fwdPalette.fg}>{statusDot}</span>
              {fwd
                ? ` localhost:${fwd.localPort} → :${entry.remotePort}  `
                : ` :${entry.remotePort}  `}
              {fwd ? (
                <span fg={fwdPalette.fg} attributes={TextAttributes.DIM}>
                  {fwd.status}
                </span>
              ) : (
                <span fg={TEXT_SUBTLE} attributes={TextAttributes.DIM}>
                  {`→ local :${entry.suggestedLocalPort}`}
                </span>
              )}
            </text>
          );
        })}
      </box>

      {selectedEntry && !selectedIsActive && (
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
            placeholder={String(selectedEntry.suggestedLocalPort)}
            style={{ flexGrow: 1, marginLeft: 1 }}
            onInput={onChange}
            onChange={onChange}
          />
        </box>
      )}

      <box style={{ flexDirection: "row", columnGap: 2, marginTop: 1, justifyContent: "flex-end" }}>
        {anyInactive && (
          <text fg={TEXT_SUBTLE} attributes={TEXT_MUTED}>
            <span fg={KEY_HINT}>{GLYPHS.enter}</span>
            {" start"}
          </text>
        )}
        {anyActive && (
          <text fg={TEXT_SUBTLE} attributes={TEXT_MUTED}>
            <span fg={KEY_HINT}>{"X"}</span>
            {" stop"}
          </text>
        )}
        {entries.length > 1 && (
          <text fg={TEXT_SUBTLE} attributes={TEXT_MUTED}>
            <span fg={KEY_HINT}>{"↑↓"}</span>
            {" navigate"}
          </text>
        )}
        <text fg={TEXT_SUBTLE} attributes={TEXT_MUTED}>
          <span fg={KEY_HINT}>{GLYPHS.esc}</span>
          {" close"}
        </text>
      </box>
    </box>
  );
}

// ── LogsDialog ────────────────────────────────────────────────────────────────

function logLineColor(line: string): string {
  const lower = line.toLowerCase();
  if (/\b(error|err|fatal|panic|critical)\b/.test(lower)) return toneStyles("danger").fg;
  if (/\bwarn(?:ing)?\b/.test(lower)) return toneStyles("warning").fg;
  if (/\binfo(?:rmation)?\b/.test(lower)) return toneStyles("info").fg;
  if (/\bdebug\b/.test(lower)) return TEXT_SUBTLE;
  if (/\btrace\b/.test(lower)) return YAML_COMMENT;
  return TEXT_SUBTLE;
}

export interface LogsDialogProps {
  target?: string | undefined;
  logsText: string;
  status: LoadStatus;
  scrollRef: { current: ScrollBoxRenderable | null };
}

export function LogsDialog({ target, logsText, status, scrollRef }: LogsDialogProps) {
  const lines = logsText ? logsText.split("\n") : [];
  const palette = toneStyles("info");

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
            lines.map((line, index) => (
              <text key={`${index}:${line}`} fg={logLineColor(line)}>
                {line}
              </text>
            ))
          )}
        </box>
      </scrollbox>
      <box style={{ flexDirection: "row", columnGap: 2, marginTop: 1, justifyContent: "flex-end" }}>
        <text fg={TEXT_SUBTLE} attributes={TEXT_MUTED}>
          <span fg={KEY_HINT}>{"↑↓"}</span>
          {" scroll"}
        </text>
        <text fg={TEXT_SUBTLE} attributes={TEXT_MUTED}>
          <span fg={KEY_HINT}>{GLYPHS.esc}</span>
          {" close"}
        </text>
      </box>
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
        left: DIALOG_LEFT,
        top: DIALOG_TOP,
        width: DIALOG_WIDTH,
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
      <box style={{ flexDirection: "row", columnGap: 2, marginTop: 1, justifyContent: "flex-end" }}>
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
