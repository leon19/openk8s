import { useKeyboard, useRenderer } from "@opentui/react";
import type { ScrollBoxRenderable } from "@opentui/core";
import type { ChildProcess } from "node:child_process";

import type { AppAction } from "../app-actions";
import type { AppState } from "../../lib/k8s/types";
import type { ActivePortForward, NotificationTone, ResourceDetail, ResourceKind, ResourceListItem, ResourceRef } from "../../lib/k8s/types";
import type { LogsDialogActions } from "../components/overlays";
import type { StartPortForwardLifecycleOptions } from "../utils";
import type { ToastOptions } from "./use-notifications";
import { KubectlService } from "../../lib/kubectl/kubectl-service";

import { handleCtrlC } from "./keyboard/global-handlers";
import { handleGlobalHotkeys } from "./keyboard/global-handlers";
import { handleFilterKeys } from "./keyboard/filter-handlers";
import { handlePaneNavigation } from "./keyboard/navigation-handlers";
import { handleGenericEscape, handleOverlayNavigation, handleDeleteConfirm, handleContainerPicker } from "./keyboard/overlay-handlers";
import { handleLogsKeys } from "./keyboard/logs-handlers";
import { handlePortForwardKeys } from "./keyboard/port-forward-handlers";
import { handleHelmRollbackKeys, handleHelmUpgradeKeys } from "./keyboard/helm-handlers";
import { handleShellKeys, handleEditKeys, handleScaleKeys, handleRolloutRestartKeys } from "./keyboard/shell-edit-handlers";

type Renderer = ReturnType<typeof useRenderer>;

export function useAppKeyboard(
  state: AppState,
  dispatch: React.Dispatch<AppAction>,
  renderer: Renderer,
  filteredResources: ResourceListItem[],
  visibleSelectedResourceName: string | undefined,
  activeDetail: ResourceDetail | undefined,
  activeResourceRef: ResourceRef | undefined,
  activeLogsRef: { kind: string; name: string; namespaced: boolean } | undefined,
  selectedKind: ResourceKind | undefined,
  deleteTargets: ResourceListItem[],
  selectedResourcePortForwards: ActivePortForward[],
  portForwardProcessesRef: React.MutableRefObject<Map<string, ChildProcess>>,
  kubectl: KubectlService,
  filterMode: boolean,
  overlayIndex: number,
  portForwardLocalPort: string,
  scaleReplicasInput: string,
  logsInputMode: "tail" | "since" | undefined,
  logsInputValue: string,
  logsSearchMode: boolean,
  setOverlayIndex: React.Dispatch<React.SetStateAction<number>>,
  setFilterMode: React.Dispatch<React.SetStateAction<boolean>>,
  setPortForwardLocalPort: React.Dispatch<React.SetStateAction<string>>,
  setScaleReplicasInput: React.Dispatch<React.SetStateAction<string>>,
  setLogsInputMode: React.Dispatch<React.SetStateAction<"tail" | "since" | undefined>>,
  setLogsInputValue: React.Dispatch<React.SetStateAction<string>>,
  setLogsSearchMode: React.Dispatch<React.SetStateAction<boolean>>,
  setLogsSearchText: React.Dispatch<React.SetStateAction<string>>,
  setManualRefreshNonce: React.Dispatch<React.SetStateAction<number>>,
  stopPortForward: (id: string) => void,
  startPortForward: (options: StartPortForwardLifecycleOptions) => void,
  openPortForwardOverlay: () => void,
  toast: (tone: NotificationTone, message: string, options?: ToastOptions) => void,
  toastError: (error: unknown, options?: ToastOptions) => void,
  copyToClipboard: (text: string, label?: string) => void,
  handleToggleReveal: (id: string) => void,
  logsScrollRef: React.MutableRefObject<ScrollBoxRenderable | null>,
  logsActionsRef: React.MutableRefObject<LogsDialogActions | null>,
) {
  useKeyboard((key) => {
    if (handleCtrlC(key, renderer)) return;

    // Logs overlay: special multi-level escape handling
    if (state.overlay === "logs") {
      if (handleLogsKeys(key, state, dispatch, logsInputMode, logsInputValue, logsSearchMode,
        setLogsInputMode, setLogsInputValue, setLogsSearchMode, setLogsSearchText,
        setOverlayIndex, logsScrollRef, logsActionsRef, activeDetail?.containers)) {
        return;
      }
    }

    // Port-forward overlay
    if (state.overlay === "port-forward") {
      if (handlePortForwardKeys(key, state, dispatch, overlayIndex, portForwardLocalPort,
        setOverlayIndex, setPortForwardLocalPort, activeResourceRef, selectedKind,
        activeDetail, selectedResourcePortForwards, stopPortForward, startPortForward)) {
        return;
      }
    }

    // Scale overlay
    if (state.overlay === "scale") {
      if (handleScaleKeys(key, state, dispatch, activeResourceRef, selectedKind,
        scaleReplicasInput, kubectl, toastError, setManualRefreshNonce)) {
        return;
      }
    }

    // Helm rollback overlay
    if (state.overlay === "helm-rollback") {
      if (handleHelmRollbackKeys(key, state, dispatch, activeResourceRef, kubectl,
        toast, toastError, setManualRefreshNonce)) {
        return;
      }
    }

    // Generic escape
    if (handleGenericEscape(key, state, dispatch)) {
      return;
    }

    // Generic overlay navigation
    if (state.overlay) {
      if (handleOverlayNavigation(key, state, dispatch, overlayIndex, setOverlayIndex)) return;

      if (state.overlay === "delete-confirm") {
        if (handleDeleteConfirm(key, state, dispatch, selectedKind, deleteTargets, kubectl, toastError, setManualRefreshNonce)) return;
      }

      if (state.overlay === "container-picker") {
        if (handleContainerPicker(key, state, dispatch, overlayIndex, activeDetail?.containers)) return;
      }

      if (state.overlay === "notification-history") {
        if (key.name === "c" && !key.shift) {
          dispatch({ type: "clearNotificationHistory" });
          return;
        }
      }

      if (state.overlay === "port-forward-list") {
        if (key.name === "x" && !key.shift) {
          const forward = state.activePortForwards[overlayIndex];
          if (forward) stopPortForward(forward.id);
          return;
        }
        if (key.name === "c" && !key.shift) {
          for (const f of state.activePortForwards) stopPortForward(f.id);
          return;
        }
      }

      return;
    }

    // Filter mode
    if (handleFilterKeys(key, filterMode, state.activePane, dispatch, setFilterMode)) return;

    // Global hotkeys
    if (handleGlobalHotkeys(key, state, dispatch, activeResourceRef, selectedKind, activeDetail,
      selectedResourcePortForwards, deleteTargets, visibleSelectedResourceName,
      setOverlayIndex, openPortForwardOverlay, toast, copyToClipboard, setManualRefreshNonce, setScaleReplicasInput)) {
      return;
    }

    // Helm upgrade
    if (handleHelmUpgradeKeys(key, state, dispatch, renderer, activeResourceRef, selectedKind,
      activeDetail, kubectl, toast, toastError, setManualRefreshNonce)) {
      return;
    }

    // Shell
    if (handleShellKeys(key, state, dispatch, renderer, activeResourceRef, selectedKind,
      kubectl, toastError, setManualRefreshNonce)) {
      return;
    }

    // Edit
    if (handleEditKeys(key, state, dispatch, renderer, activeResourceRef, selectedKind,
      activeDetail, kubectl, toast, toastError, setManualRefreshNonce)) {
      return;
    }

    // Rollout restart
    if (handleRolloutRestartKeys(key, state, dispatch, activeResourceRef, selectedKind,
      kubectl, toastError, setManualRefreshNonce)) {
      return;
    }

    // Pane navigation
    if (handlePaneNavigation(key, state, dispatch, filteredResources, visibleSelectedResourceName)) return;
  });
}
