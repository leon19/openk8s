import type { AppAction } from "../../app-actions";
import type { AppState, ResourceListItem, ResourceKind, ResourceRef } from "../../../lib/k8s/types";
import { deleteStatusMessage, statusLine } from "../../utils";
import { KubectlService } from "../../../lib/kubectl/kubectl-service";
import { isDown, isUp } from "./keys";
import type { ToastOptions } from "../use-notifications";

export function handleGenericEscape(
  key: { name: string },
  state: AppState,
  dispatch: React.Dispatch<AppAction>,
): boolean {
  if (key.name === "escape") {
    if (state.overlay) {
      dispatch({ type: "setOverlay", overlay: undefined });
    }
    return true;
  }
  return false;
}

export function handleOverlayNavigation(
  key: { name: string },
  state: AppState,
  dispatch: React.Dispatch<AppAction>,
  overlayIndex: number,
  setOverlayIndex: React.Dispatch<React.SetStateAction<number>>,
): boolean {
  if (!state.overlay) return false;

  const items: Array<unknown> =
    state.overlay === "cluster-switcher"
      ? state.contexts
      : state.overlay === "namespace-switcher"
        ? state.namespaces
        : state.overlay === "port-forward-list"
          ? state.activePortForwards
          : state.overlay === "container-picker"
            ? []
            : [];

  if (isUp(key)) {
    setOverlayIndex((current) => Math.max(0, current - 1));
    return true;
  }

  if (isDown(key)) {
    setOverlayIndex((current) => Math.max(0, Math.min(items.length - 1, current + 1)));
    return true;
  }

  // Cluster / namespace / container picker selection
  if (key.name === "return") {
    if (state.overlay === "container-picker") {
      return false; // handled by the caller
    }

    if (state.overlay === "cluster-switcher") {
      const selectedContext = state.contexts[overlayIndex];
      if (selectedContext) {
        dispatch({ type: "setActiveContext", activeContext: selectedContext.name });
      }
    }

    if (state.overlay === "namespace-switcher") {
      const selectedNamespace = state.namespaces[overlayIndex];
      if (selectedNamespace) {
        dispatch({ type: "setActiveNamespace", namespace: selectedNamespace.name });
      }
    }

    dispatch({ type: "setOverlay", overlay: undefined });
    return true;
  }

  return false;
}

export function handleDeleteConfirm(
  key: { name: string },
  state: AppState,
  dispatch: React.Dispatch<AppAction>,
  selectedKind: ResourceKind | undefined,
  deleteTargets: ResourceListItem[],
  kubectl: KubectlService,
  toastError: (error: unknown, options?: ToastOptions) => void,
  setManualRefreshNonce: React.Dispatch<React.SetStateAction<number>>,
): boolean {
  if (state.overlay !== "delete-confirm") return false;

  if (key.name === "return" && selectedKind && state.activeContext && deleteTargets.length > 0) {
    const context = state.activeContext;
    const namespace = state.activeNamespace;
    const namespaced = selectedKind.namespaced;
    const targets = deleteTargets.map((resource) => resource.ref);

    dispatch({ type: "setStatusMessage", message: deleteStatusMessage(targets, "Deleting") });

    void Promise.all(
      targets.map((target) => kubectl.deleteResource({ context, namespace, resourceRef: target, namespaced })),
    )
      .then(() => {
        dispatch({ type: "clearTransientViews" });
        dispatch({ type: "setSelectedResourceDetail", detail: undefined });
        dispatch({ type: "setSelectedResourceName", name: undefined });
        dispatch({ type: "clearSelectedResources" });
        dispatch({ type: "setError", error: undefined });
        dispatch({ type: "setStatusMessage", message: deleteStatusMessage(targets, "Deleted") });
        setManualRefreshNonce((current) => current + 1);
      })
      .catch((error: unknown) => {
        toastError(error);
        dispatch({ type: "setStatusMessage", message: deleteStatusMessage(targets, "Delete failed for") });
      });

    dispatch({ type: "setOverlay", overlay: undefined });
    return true;
  }

  return false;
}

export function handleContainerPicker(
  key: { name: string },
  state: AppState,
  dispatch: React.Dispatch<AppAction>,
  overlayIndex: number,
  containers: string[] | undefined,
): boolean {
  if (state.overlay !== "container-picker") return false;

  if (key.name === "return") {
    const container = (containers ?? [])[overlayIndex];
    if (container !== undefined) {
      dispatch({ type: "setLogsContainer", container });
    }
    dispatch({ type: "setOverlay", overlay: "logs" });
    return true;
  }

  return false;
}
