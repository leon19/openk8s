import { GLYPHS, OVERLAY_SURFACE, TEXT_SUBTLE, toneStyles } from "../theme";
import type { Notification } from "../../lib/k8s/k8s-contracts";

export interface NotificationTrayProps {
  notifications: Notification[];
  onDismiss: (id: string) => void;
}

export function NotificationTray({ notifications, onDismiss }: NotificationTrayProps) {
  if (notifications.length === 0) {
    return undefined;
  }

  // Show at most 3, most recent last (rendered top-to-bottom)
  const visible = notifications.slice(-3);

  return (
    <box
      style={{
        position: "absolute",
        left: "55%",
        top: 3,
        width: "44%",
        flexDirection: "column",
        rowGap: 1,
      }}
    >
      {visible.map((notification) => {
        const palette = toneStyles(notification.tone);

        return (
          <box
            key={notification.id}
            style={{
              border: true,
              borderColor: palette.border,
              borderStyle: "rounded",
              backgroundColor: OVERLAY_SURFACE,
              paddingLeft: 1,
              paddingRight: 1,
              paddingTop: 0,
              paddingBottom: 0,
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <text fg={palette.fg} wrapMode="word" style={{ flexShrink: 1, flexGrow: 1 }}>
              {notification.message}
            </text>
            <text fg={TEXT_SUBTLE} onMouseDown={() => onDismiss(notification.id)}>
              {`  ${GLYPHS.stop}`}
            </text>
          </box>
        );
      })}
    </box>
  );
}
