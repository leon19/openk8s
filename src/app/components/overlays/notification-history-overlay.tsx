import { TextAttributes } from "@opentui/core";

import { GLYPHS, OVERLAY_SURFACE, PANEL_BORDER_ACTIVE, TEXT_PRIMARY, TEXT_SUBTLE, ATTR_DIM, toneStyles } from "../../theme";
import { DIALOG_LEFT, DIALOG_TOP, DIALOG_WIDTH, KeyHintRow } from "./shared";
import type { Notification } from "../../../lib/k8s/types";

export interface NotificationHistoryOverlayProps {
  history: Notification[];
  onClear: () => void;
}

const TONE_ICONS: Record<Notification["tone"], string> = {
  info: GLYPHS.dotEmpty,
  success: GLYPHS.dot,
  warning: GLYPHS.warn,
  danger: GLYPHS.cross,
};

function formatTimeAgo(timestamp: number): string {
  const seconds = Math.floor((Date.now() - timestamp) / 1000);
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

export function NotificationHistoryOverlay({ history, onClear }: NotificationHistoryOverlayProps) {
  return (
    <box
      style={{
        position: "absolute",
        left: DIALOG_LEFT,
        top: DIALOG_TOP,
        width: DIALOG_WIDTH,
        height: "60%",
        border: true,
        borderColor: PANEL_BORDER_ACTIVE,
        borderStyle: "rounded",
        backgroundColor: OVERLAY_SURFACE,
        padding: 1,
        flexDirection: "column",
      }}
      title="Notification History"
    >
      {history.length === 0 ? (
        <text fg={TEXT_SUBTLE} attributes={TextAttributes.DIM}>
          No notification history
        </text>
      ) : (
        <scrollbox style={{ flexGrow: 1 }} focused>
          <box style={{ flexDirection: "column", width: "100%" }}>
            {history.map((notification, index) => {
              const palette = toneStyles(notification.tone);
              const icon = TONE_ICONS[notification.tone];
              return (
                <box
                  key={`${index}:${notification.id}`}
                  style={{ flexDirection: "row", marginBottom: 0, width: "100%" }}
                >
                  <text fg={palette.fg}>{icon}</text>
                  <text fg={TEXT_PRIMARY} wrapMode="word" style={{ flexGrow: 1, marginLeft: 1 }}>
                    {notification.message}
                  </text>
                  <text fg={TEXT_SUBTLE} attributes={ATTR_DIM}>
                    {formatTimeAgo(notification.createdAt)}
                  </text>
                </box>
              );
            })}
          </box>
        </scrollbox>
      )}
      <KeyHintRow hints={[["C", "clear history"], [GLYPHS.esc, "close"]]} />
    </box>
  );
}
