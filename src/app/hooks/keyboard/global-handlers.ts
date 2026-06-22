import { abortRunningProcesses } from "../../../lib/kubectl/spawn-utils";
import { isHelmRelease } from "../../../lib/kubectl/kubectl-helpers";
import type { AppAction } from "../../app-actions";
import type { AppState, ResourceRef, ResourceKind, ResourceDetail, NotificationTone } from "../../../lib/k8s/types";
import { statusLine } from "../../utils";
import type { ToastOptions } from "../use-notifications";

export function handleCtrlC(
  key: { name: string; ctrl?: boolean },
  renderer: { destroy: () => void },
): boolean {
  if (key.ctrl && key.name === "c") {
    abortRunningProcesses();
    renderer.destroy();
    return true;
  }
  return false;
}

export function handleGlobalHotkeys(
  key: { name: string; shift?: boolean; sequence?: string },
  state: AppState,
  dispatch: React.Dispatch<AppAction>,
  activeResourceRef: ResourceRef | undefined,
  selectedKind: ResourceKind | undefined,
  activeDetail: ResourceDetail | undefined,
  selectedResourcePortForwards: { length: number },
  deleteTargets: { length: number },
  visibleSelectedResourceName: string | undefined,
  setOverlayIndex: React.Dispatch<React.SetStateAction<number>>,
  openPortForwardOverlay: () => void,
  toast: (tone: NotificationTone, message: string, options?: ToastOptions) => void,
  copyToClipboard: (text: string, label?: string) => void,
  setManualRefreshNonce: React.Dispatch<React.SetStateAction<number>>,
  setScaleReplicasInput: React.Dispatch<React.SetStateAction<string>>,
): boolean {
  if (state.overlay) return false;

  // C → cluster switcher
  if (key.name === "c" && !key.shift) {
    dispatch({ type: "setOverlay", overlay: "cluster-switcher" });
    setOverlayIndex(Math.max(0, state.contexts.findIndex((context) => context.name === state.activeContext)));
    return true;
  }

  // N → namespace switcher
  if (key.name === "n" && !key.shift) {
    dispatch({ type: "setOverlay", overlay: "namespace-switcher" });
    setOverlayIndex(Math.max(0, state.namespaces.findIndex((namespace) => namespace.name === state.activeNamespace)));
    return true;
  }

  // R → refresh
  if (key.name === "r" && !key.shift) {
    toast("info", "Refreshing current view");
    setManualRefreshNonce((current) => current + 1);
    return true;
  }

  // S → summary tab
  if (key.name === "s" && !key.shift) {
    dispatch({ type: "setInspectorTab", tab: "summary" });
    return true;
  }

  // Y → yaml tab
  if (key.name === "y" && !key.shift) {
    if (state.inspectorTab === "yaml" && activeDetail?.yaml) {
      copyToClipboard(activeDetail.yaml, "YAML");
    } else {
      dispatch({ type: "setInspectorTab", tab: "yaml" });
    }
    return true;
  }

  // V → events tab
  if (key.name === "v" && !key.shift) {
    dispatch({ type: "setInspectorTab", tab: "events" });
    return true;
  }

  // I → describe tab
  if (key.name === "i" && !key.shift) {
    dispatch({ type: "setInspectorTab", tab: "describe" });
    return true;
  }

  // L → logs
  if (key.name === "l" && !key.shift) {
    if (activeResourceRef) {
      if (isHelmRelease(activeResourceRef)) {
        dispatch({ type: "setStatusMessage", message: "Logs not supported for Helm releases" });
        return true;
      }
      const containers = activeDetail?.containers ?? [];
      if (containers.length > 1 && !state.logsContainer) {
        setOverlayIndex(0);
        dispatch({ type: "setOverlay", overlay: "container-picker" });
      } else {
        dispatch({ type: "setOverlay", overlay: "logs" });
      }
      dispatch({
        type: "setStatusMessage",
        message: `Showing logs for ${statusLine({ ref: activeResourceRef })}`,
      });
    }
    return true;
  }

  // F → port-forward overlay
  if (key.name === "f" && !key.shift && activeResourceRef && selectedKind && state.activeContext && ((activeDetail?.portForwards?.length ?? 0) > 0 || selectedResourcePortForwards.length > 0)) {
    openPortForwardOverlay();
    return true;
  }

  // D → delete confirm
  if (key.name === "d" && !key.shift && selectedKind && state.activeContext && deleteTargets.length > 0) {
    dispatch({ type: "setOverlay", overlay: "delete-confirm" });
    return true;
  }

  // Space → multi-select
  if (state.activePane === "resources" && key.name === "space" && visibleSelectedResourceName) {
    dispatch({ type: "toggleSelectedResource", name: visibleSelectedResourceName });
    return true;
  }

  // Shift+S → scale dialog
  if (key.shift && key.name === "s" && activeResourceRef && selectedKind && state.activeContext) {
    setScaleReplicasInput(activeDetail?.replicas !== undefined ? String(activeDetail.replicas) : "");
    dispatch({ type: "setOverlay", overlay: "scale" });
    return true;
  }

  // Shift+N → notification history
  if (key.shift && key.name === "n") {
    dispatch({ type: "setOverlay", overlay: "notification-history" });
    return true;
  }

  // Shift+F → port forward list
  if (key.shift && key.name === "f") {
    dispatch({ type: "setOverlay", overlay: "port-forward-list" });
    setOverlayIndex(0);
    return true;
  }

  // ? → help
  if (key.sequence === "?" || (key.name === "slash" && key.shift)) {
    dispatch({ type: "setOverlay", overlay: "help" });
    return true;
  }

  return false;
}
