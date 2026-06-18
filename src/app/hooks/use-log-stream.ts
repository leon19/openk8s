import { useEffect, useRef } from "react";
import type { ChildProcess } from "node:child_process";

import type { AppAction } from "../app-actions";
import type { AppState, LoadStatus } from "../../lib/k8s/types";
import { loadError } from "../utils";
import { KubectlService } from "../../lib/kubectl/kubectl-service";
import { stopPersistentProcess } from "../../lib/kubectl/spawn-utils";

export function useLogStream(
  dispatch: React.Dispatch<AppAction>,
  state: Pick<AppState, "overlay" | "activeContext" | "activeNamespace" | "logsContainer" | "logsOptions">,
  activeLogsRef: { kind: string; name: string; namespaced: boolean } | undefined,
  activeLogsTarget: string | undefined,
  activeLogsKey: string | undefined,
  kubectl: KubectlService,
) {
  const logStreamRef = useRef<ChildProcess | undefined>(undefined);

  useEffect(() => {
    const context = state.activeContext;

    if (state.overlay !== "logs" || !context || !activeLogsTarget || !activeLogsRef || !activeLogsKey) {
      if (logStreamRef.current) {
        stopPersistentProcess(logStreamRef.current);
        logStreamRef.current = undefined;
      }
      return;
    }

    let cancelled = false;
    let flushTimer: ReturnType<typeof setTimeout> | undefined;
    let errorSeen = false;

    try {
      const { target, child } = kubectl.streamLogs({
        context,
        namespace: state.activeNamespace,
        resourceRef: activeLogsRef,
        namespaced: activeLogsRef.namespaced,
        container: state.logsContainer,
        logOptions: state.logsOptions,
      });

      if (logStreamRef.current) {
        stopPersistentProcess(logStreamRef.current);
      }

      logStreamRef.current = child;

      let buffer = "";

      const flush = (status: LoadStatus): void => {
        if (cancelled) {
          return;
        }
        dispatch({ type: "setLogsData", logsTarget: target, logsText: buffer, logsStatus: status });
      };

      const scheduleFlush = (status: LoadStatus): void => {
        if (flushTimer) {
          return;
        }
        flushTimer = setTimeout(() => {
          flushTimer = undefined;
          flush(status);
        }, 80);
      };

      dispatch({ type: "setLogsData", logsTarget: target, logsText: "", logsStatus: "loading" });

      child.stdout?.on("data", (chunk: Buffer | string) => {
        if (cancelled) return;
        buffer += chunk.toString();
        scheduleFlush("ready");
      });

      child.stderr?.on("data", (chunk: Buffer | string) => {
        if (cancelled) return;
        buffer += chunk.toString();
        errorSeen = true;
        scheduleFlush("error");
      });

      child.on("close", () => {
        if (cancelled) return;
        if (flushTimer) {
          clearTimeout(flushTimer);
          flushTimer = undefined;
        }
        // Preserve an error status if stderr produced output; only flush "ready" for clean exits.
        flush(errorSeen ? "error" : "ready");
      });
    } catch (error) {
      const parsed = loadError(error);
      dispatch({
        type: "setLogsData",
        logsTarget: `${activeLogsRef.kind}/${activeLogsRef.name}`,
        logsText: parsed.detail ? `${parsed.message}\n${parsed.detail}` : parsed.message,
        logsStatus: "error",
      });
    }

    return () => {
      cancelled = true;
      if (flushTimer) {
        clearTimeout(flushTimer);
      }
      if (logStreamRef.current) {
        stopPersistentProcess(logStreamRef.current);
        logStreamRef.current = undefined;
      }
    };
  }, [state.overlay, activeLogsKey, state.activeContext, state.activeNamespace, activeLogsRef, activeLogsTarget]);

  return logStreamRef;
}
