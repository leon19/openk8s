import type { AppAction } from "../../app-actions";
import type { AppState, ResourceRef, ResourceKind, ResourceDetail, NotificationTone } from "../../../lib/k8s/types";
import { isHelmRelease } from "../../../lib/kubectl/kubectl-helpers";
import { KubectlService } from "../../../lib/kubectl/kubectl-service";
import type { ToastOptions } from "../use-notifications";

export function handleHelmRollbackKeys(
  key: { name: string },
  state: AppState,
  dispatch: React.Dispatch<AppAction>,
  activeResourceRef: ResourceRef | undefined,
  kubectl: KubectlService,
  toast: (tone: NotificationTone, message: string, options?: ToastOptions) => void,
  toastError: (error: unknown, options?: ToastOptions) => void,
  setManualRefreshNonce: React.Dispatch<React.SetStateAction<number>>,
): boolean {
  if (state.overlay !== "helm-rollback") return false;

  if (key.name === "return" && activeResourceRef && state.activeContext) {
    const context = state.activeContext;
    const namespace = state.activeNamespace;
    const name = activeResourceRef.name;
    const revisionStr = state.helmRollbackRevision.trim();
    const parsedRevision = revisionStr ? Number.parseInt(revisionStr, 10) : undefined;
    const revision = parsedRevision !== undefined && Number.isFinite(parsedRevision) ? parsedRevision : undefined;

    dispatch({ type: "setOverlay", overlay: undefined });
    dispatch({
      type: "setStatusMessage",
      message: `Rolling back ${name}${revision !== undefined ? ` to r${revision}` : " to previous"}`,
    });

    void kubectl
      .helmRollback({ context, namespace, name, revision })
      .then(() => {
        toast("success", `${name} rolled back${revision !== undefined ? ` to r${revision}` : ""}`);
        setManualRefreshNonce((current) => current + 1);
      })
      .catch((error: unknown) => {
        toastError(error, { actions: [{ label: "retry", onAction: () => { void kubectl.helmRollback({ context, namespace, name, revision }).then(() => setManualRefreshNonce((c) => c + 1)).catch(toastError); } }] });
      });

    return true;
  }

  if (key.name === "escape") {
    dispatch({ type: "setOverlay", overlay: undefined });
    return true;
  }

  return true;
}

export function handleHelmUpgradeKeys(
  key: { name: string; shift?: boolean },
  state: AppState,
  dispatch: React.Dispatch<AppAction>,
  renderer: { suspend: () => void; resume: () => void },
  activeResourceRef: ResourceRef | undefined,
  selectedKind: ResourceKind | undefined,
  activeDetail: ResourceDetail | undefined,
  kubectl: KubectlService,
  toast: (tone: NotificationTone, message: string, options?: ToastOptions) => void,
  toastError: (error: unknown, options?: ToastOptions) => void,
  setManualRefreshNonce: React.Dispatch<React.SetStateAction<number>>,
): boolean {
  if (state.overlay) return false;

  // B → Helm rollback overlay
  if (key.name === "b" && isHelmRelease(activeResourceRef) && state.activeContext) {
    dispatch({ type: "setHelmRollbackRevision", value: "" });
    dispatch({ type: "setOverlay", overlay: "helm-rollback" });
    return true;
  }

  // U → Helm upgrade --reuse-values
  if (key.name === "u" && isHelmRelease(activeResourceRef) && selectedKind && state.activeContext) {
    const chartName = activeDetail?.helmChart ?? "";
    if (!chartName) {
      dispatch({ type: "setStatusMessage", message: "Chart name unavailable — load the detail pane first" });
      return true;
    }
    const context = state.activeContext;
    const namespace = state.activeNamespace;
    const target = activeResourceRef;

    dispatch({ type: "setStatusMessage", message: `Upgrading ${target.name}` });
    dispatch({ type: "setError", error: undefined });
    renderer.suspend();

    const upgradeChild = kubectl.helmUpgrade({ context, namespace, name: target.name, chart: chartName });
    upgradeChild.on("close", (code) => {
      renderer.resume();
      if (code === 0) {
        toast("success", `${target.name} upgraded`);
        setManualRefreshNonce((current) => current + 1);
      } else {
        dispatch({ type: "setStatusMessage", message: `Upgrade failed for ${target.name}` });
      }
    });
    upgradeChild.on("error", (err) => {
      renderer.resume();
      toastError(err, { actions: [{ label: "retry", onAction: () => { kubectl.helmUpgrade({ context, namespace, name: target.name, chart: chartName }); } }] });
    });
    return true;
  }

  return false;
}
