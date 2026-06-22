import { MAX_VISIBLE_NOTIFICATIONS, NOTIFICATION_WIDTH_PCT } from "../constants";
import type { Notification } from "../../lib/k8s/types";
import { NotificationCard } from "./notification-card";

export interface NotificationTrayProps {
  notifications: Notification[];
  onDismiss: (id: string) => void;
  onAction: (notificationId: string, actionId: string) => void;
}

export function NotificationTray({ notifications, onDismiss, onAction }: NotificationTrayProps) {
  if (notifications.length === 0) {
    return null;
  }

  // Show at most MAX_VISIBLE_NOTIFICATIONS, most recent last (rendered bottom-to-top)
  const visible = notifications.slice(-MAX_VISIBLE_NOTIFICATIONS);

  return (
    <box
      style={{
        position: "absolute",
        bottom: 5,
        right: 1,
        width: NOTIFICATION_WIDTH_PCT,
        flexDirection: "column",
        rowGap: 0,
      }}
    >
      {visible.map((notification) => (
        <NotificationCard
          key={notification.id}
          notification={notification}
          onDismiss={onDismiss}
          onAction={onAction}
        />
      ))}
    </box>
  );
}
