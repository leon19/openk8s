import { useEffect, useRef, useState } from "react";
import { TextAttributes } from "@opentui/core";

import { GLYPHS, KEY_HINT, OVERLAY_SURFACE, TEXT_PRIMARY, TEXT_SUBTLE, toneStyles } from "../theme";
import {
  NOTIFICATION_PROGRESS_INTERVAL_MS,
  NOTIFICATION_SLIDE_FRAMES,
  NOTIFICATION_SLIDE_INTERVAL_MS,
  TOAST_DURATION_MS,
} from "../constants";
import type { Notification } from "../../lib/k8s/types";

export interface NotificationCardProps {
  notification: Notification;
  onDismiss: (id: string) => void;
  onAction: (notificationId: string, actionId: string) => void;
}

const TONE_ICONS: Record<Notification["tone"], string> = {
  info: GLYPHS.dotEmpty,
  success: GLYPHS.dot,
  warning: GLYPHS.warn,
  danger: GLYPHS.cross,
};

const SLIDE_DISTANCE = 15;

function easeOut(t: number): number {
  return 1 - Math.pow(1 - t, 2);
}

export function NotificationCard({ notification, onDismiss, onAction }: NotificationCardProps) {
  const palette = toneStyles(notification.tone);
  const icon = TONE_ICONS[notification.tone];

  const [phase, setPhase] = useState<"entering" | "visible" | "exiting">("entering");
  const [slideOffset, setSlideOffset] = useState(SLIDE_DISTANCE);
  const [progress, setProgress] = useState(1);

  const slideFrameRef = useRef(0);
  const progressRef = useRef<ReturnType<typeof setInterval> | undefined>(undefined);

  // Slide-in animation
  useEffect(() => {
    const interval = setInterval(() => {
      slideFrameRef.current += 1;
      const frame = slideFrameRef.current;
      if (frame >= NOTIFICATION_SLIDE_FRAMES) {
        setSlideOffset(0);
        setPhase("visible");
        clearInterval(interval);
        return;
      }
      const t = frame / NOTIFICATION_SLIDE_FRAMES;
      setSlideOffset(Math.round(SLIDE_DISTANCE * (1 - easeOut(t))));
    }, NOTIFICATION_SLIDE_INTERVAL_MS);
    return () => clearInterval(interval);
  }, []);

  // Progress bar (non-persistent only)
  useEffect(() => {
    if (notification.persistent || phase !== "visible") return;

    const startTime = Date.now();
    progressRef.current = setInterval(() => {
      const elapsed = Date.now() - startTime;
      const remaining = Math.max(0, 1 - elapsed / TOAST_DURATION_MS);
      setProgress(remaining);
      if (remaining <= 0) {
        if (progressRef.current) clearInterval(progressRef.current);
      }
    }, NOTIFICATION_PROGRESS_INTERVAL_MS);

    return () => {
      if (progressRef.current) clearInterval(progressRef.current);
    };
  }, [notification.persistent, phase]);

  const handleDismiss = (): void => {
    if (phase === "exiting") return;
    if (progressRef.current) clearInterval(progressRef.current);
    setPhase("exiting");
    slideFrameRef.current = 0;
    const interval = setInterval(() => {
      slideFrameRef.current += 1;
      const frame = slideFrameRef.current;
      if (frame >= NOTIFICATION_SLIDE_FRAMES) {
        clearInterval(interval);
        onDismiss(notification.id);
        return;
      }
      const t = frame / NOTIFICATION_SLIDE_FRAMES;
      setSlideOffset(Math.round(SLIDE_DISTANCE * easeOut(t)));
    }, NOTIFICATION_SLIDE_INTERVAL_MS);
  };

  const barWidth = Math.round(progress * 20);

  return (
    <box
      style={{
        border: true,
        borderColor: palette.border,
        borderStyle: "rounded",
        backgroundColor: OVERLAY_SURFACE,
        paddingLeft: 1,
        paddingRight: 1,
        flexDirection: "column",
        marginLeft: slideOffset,
      }}
      onMouseDown={handleDismiss}
    >
      <box style={{ flexDirection: "row", alignItems: "center" }}>
        <text fg={palette.fg}>
          {icon}
        </text>
        <text fg={TEXT_PRIMARY} wrapMode="word" style={{ flexGrow: 1, marginLeft: 1 }}>
          {notification.message}
        </text>
      </box>
      {notification.actions.length > 0 ? (
        <box style={{ flexDirection: "row", columnGap: 2, marginTop: 0 }}>
          {notification.actions.map((action) => (
            <text
              key={action.id}
              fg={KEY_HINT}
              attributes={TextAttributes.BOLD}
              onMouseDown={(e: unknown) => {
                (e as { stopPropagation?: () => void })?.stopPropagation?.();
                onAction(notification.id, action.id);
              }}
            >
              {`[${action.label}]`}
            </text>
          ))}
          {!notification.persistent && (
            <text fg={TEXT_SUBTLE} attributes={TextAttributes.DIM}>
              {`${"█".repeat(barWidth)}${"░".repeat(20 - barWidth)}`}
            </text>
          )}
        </box>
      ) : null}
    </box>
  );
}
