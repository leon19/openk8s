import { useEffect } from "react";
import type { ChildProcess } from "node:child_process";

import type { AppAction } from "../app-actions";
import type { AppState } from "../../lib/k8s/types";
import type { ResourceRef } from "../../lib/k8s/types";
import { savePersistedState } from "../persistence";
import { safeKill } from "../../lib/kubectl/spawn-utils";

export function useAppSideEffects(
  state: AppState,
  dispatch: React.Dispatch<AppAction>,
  portForwardProcessesRef: React.MutableRefObject<Map<string, ChildProcess>>,
  activeResourceRef: ResourceRef | undefined,
) {
  // Kill all port-forward processes on unmount
  useEffect(() => {
    return () => {
      for (const child of portForwardProcessesRef.current.values()) {
        safeKill(child, "SIGINT");
      }
      portForwardProcessesRef.current.clear();
    };
  }, []);

  // Persist active context and namespace whenever they change
  useEffect(() => {
    savePersistedState({ activeContext: state.activeContext, activeNamespace: state.activeNamespace });
  }, [state.activeContext, state.activeNamespace]);

  // Clear selected container when the active resource changes
  useEffect(() => {
    dispatch({ type: "setLogsContainer", container: undefined });
  }, [activeResourceRef?.kind, activeResourceRef?.name, activeResourceRef?.namespace]);

  // Close port-forward-list overlay when no forwards remain
  useEffect(() => {
    if (state.overlay === "port-forward-list" && state.activePortForwards.length === 0) {
      dispatch({ type: "setOverlay", overlay: undefined });
    }
  }, [state.overlay, state.activePortForwards.length]);
}
