import type { AppAction } from "../../app-actions";
import type { AppState, ActivePortForward, ResourceRef, ResourceKind, ResourceDetail } from "../../../lib/k8s/types";
import type { StartPortForwardLifecycleOptions } from "../../utils";
import { parseLocalPort } from "../../utils";
import { buildPortForwardEntries } from "../../components/overlays";
import { isDown, isUp } from "./keys";

export function handlePortForwardKeys(
  key: { name: string },
  state: AppState,
  dispatch: React.Dispatch<AppAction>,
  overlayIndex: number,
  portForwardLocalPort: string,
  setOverlayIndex: React.Dispatch<React.SetStateAction<number>>,
  setPortForwardLocalPort: React.Dispatch<React.SetStateAction<string>>,
  activeResourceRef: ResourceRef | undefined,
  selectedKind: ResourceKind | undefined,
  activeDetail: ResourceDetail | undefined,
  selectedResourcePortForwards: ActivePortForward[],
  stopPortForward: (id: string) => void,
  startPortForward: (options: StartPortForwardLifecycleOptions) => void,
): boolean {
  if (state.overlay !== "port-forward") return false;

  if (key.name === "escape") {
    dispatch({ type: "setOverlay", overlay: undefined });
    return true;
  }

  const pfEntries = buildPortForwardEntries(activeDetail?.portForwards ?? [], selectedResourcePortForwards);

  if (isUp(key)) {
    setOverlayIndex((current) => {
      const newIndex = Math.max(0, current - 1);
      const entry = pfEntries[newIndex];
      if (entry && !entry.activeForward) {
        setPortForwardLocalPort(String(entry.suggestedLocalPort));
      }
      return newIndex;
    });
    return true;
  }

  if (isDown(key)) {
    setOverlayIndex((current) => {
      const newIndex = Math.min(Math.max(0, pfEntries.length - 1), current + 1);
      const entry = pfEntries[newIndex];
      if (entry && !entry.activeForward) {
        setPortForwardLocalPort(String(entry.suggestedLocalPort));
      }
      return newIndex;
    });
    return true;
  }

  const selectedEntry = pfEntries[overlayIndex];

  if (key.name === "x" && selectedEntry?.activeForward) {
    stopPortForward(selectedEntry.activeForward.id);
    return true;
  }

  if (key.name === "return" && activeResourceRef && selectedKind && state.activeContext && selectedEntry && !selectedEntry.activeForward) {
    const localPort = parseLocalPort(portForwardLocalPort) ?? selectedEntry.suggestedLocalPort;
    startPortForward({
      context: state.activeContext,
      namespace: state.activeNamespace,
      target: activeResourceRef,
      namespaced: selectedKind.namespaced,
      localPort,
      remotePort: selectedEntry.remotePort,
    });
  }

  return true;
}
