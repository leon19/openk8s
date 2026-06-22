import { useCallback, useEffect, useRef } from "react";

import type { AppAction } from "../app-actions";
import type { NotificationAction, NotificationTone } from "../../lib/k8s/types";
import { loadError } from "../utils";
import { TOAST_DURATION_MS } from "../constants";

export interface ToastAction {
  label: string;
  onAction: () => void;
}

export interface ToastOptions {
  persistent?: boolean | undefined;
  actions?: ToastAction[] | undefined;
}

export interface UseNotificationsResult {
  toast: (tone: NotificationTone, message: string, options?: ToastOptions) => string;
  toastError: (error: unknown, options?: ToastOptions) => string;
  dismiss: (id: string) => void;
  executeAction: (notificationId: string, actionId: string) => void;
}

export function useNotifications(dispatch: React.Dispatch<AppAction>): UseNotificationsResult {
  const timersRef = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const actionsRef = useRef(new Map<string, Map<string, () => void>>());

  const clearTimer = useCallback((id: string): void => {
    const timer = timersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timersRef.current.delete(id);
    }
  }, []);

  const dismiss = useCallback((id: string): void => {
    clearTimer(id);
    actionsRef.current.delete(id);
    dispatch({ type: "dismissNotification", id });
  }, [clearTimer, dispatch]);

  const toast = useCallback((tone: NotificationTone, message: string, options?: ToastOptions): string => {
    const id = `notif-${crypto.randomUUID()}`;
    const persistent = options?.persistent ?? (tone === "danger");
    const actions: NotificationAction[] = (options?.actions ?? []).map((a, i) => ({
      id: `action-${i}`,
      label: a.label,
    }));

    if (options?.actions && options.actions.length > 0) {
      const actionMap = new Map<string, () => void>();
      options.actions.forEach((a, i) => actionMap.set(`action-${i}`, a.onAction));
      actionsRef.current.set(id, actionMap);
    }

    dispatch({
      type: "pushNotification",
      notification: { id, tone, message, persistent, createdAt: Date.now(), actions },
    });

    if (!persistent) {
      const timer = setTimeout(() => dismiss(id), TOAST_DURATION_MS);
      timersRef.current.set(id, timer);
    }

    return id;
  }, [dispatch, dismiss]);

  const toastError = useCallback((error: unknown, options?: ToastOptions): string => {
    return toast("danger", loadError(error).message, options);
  }, [toast]);

  const executeAction = useCallback((notificationId: string, actionId: string): void => {
    const actionMap = actionsRef.current.get(notificationId);
    const callback = actionMap?.get(actionId);
    if (callback) callback();
    dismiss(notificationId);
  }, [dismiss]);

  useEffect(() => {
    return () => {
      for (const timer of timersRef.current.values()) {
        clearTimeout(timer);
      }
      timersRef.current.clear();
      actionsRef.current.clear();
    };
  }, []);

  return { toast, toastError, dismiss, executeAction };
}
