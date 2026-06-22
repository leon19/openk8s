import { useRef } from "react";
import type { ChildProcess } from "node:child_process";

import type { AppAction } from "../app-actions";
import type { ActivePortForward, ResourceDetail, ResourceRef } from "../../lib/k8s/types";
import type { StartPortForwardLifecycleOptions } from "../utils";
import { portForwardId, statusLine } from "../utils";
import { KubectlService } from "../../lib/kubectl/kubectl-service";
import { safeKill } from "../../lib/kubectl/spawn-utils";
import type { ToastOptions } from "./use-notifications";

export function usePortForward(
  dispatch: React.Dispatch<AppAction>,
  kubectl: KubectlService,
  toastError: (error: unknown, options?: ToastOptions) => void,
) {
  const portForwardProcessesRef = useRef(new Map<string, ChildProcess>());

  const stopPortForward = (id: string): void => {
    const child = portForwardProcessesRef.current.get(id);

    if (!child) {
      dispatch({ type: "removeActivePortForward", id });
      return;
    }

    safeKill(child, "SIGINT");
  };

  const openPortForwardOverlay = (
    activeDetail: ResourceDetail | undefined,
    selectedResourcePortForwards: ActivePortForward[],
    setPortForwardLocalPort: (value: string) => void,
    setOverlayIndex: (value: number) => void,
    dispatch: React.Dispatch<AppAction>,
  ): void => {
    const portForwards = activeDetail?.portForwards ?? [];
    const firstInactive = portForwards.find(
      (pf) => !selectedResourcePortForwards.some((af) => af.remotePort === pf.remotePort),
    );
    setPortForwardLocalPort(String((firstInactive ?? portForwards[0])?.localPort ?? ""));
    setOverlayIndex(0);
    dispatch({ type: "setOverlay", overlay: "port-forward" });
  };

  const startPortForward = (options: StartPortForwardLifecycleOptions): void => {
    const id = portForwardId({
      context: options.context,
      namespace: options.namespace,
      ref: options.target,
      localPort: options.localPort,
      remotePort: options.remotePort,
    });

    if (portForwardProcessesRef.current.has(id)) {
      dispatch({
        type: "setStatusMessage",
        message: `Already forwarding ${statusLine({ ref: options.target })} on localhost:${options.localPort}`,
      });
      dispatch({ type: "setOverlay", overlay: undefined });
      return;
    }

    const forward: ActivePortForward = {
      id,
      context: options.context,
      namespace: options.namespace,
      namespaced: options.namespaced,
      ref: options.target,
      localPort: options.localPort,
      remotePort: options.remotePort,
      status: "starting",
    };

    dispatch({ type: "addActivePortForward", forward });
    dispatch({
      type: "setStatusMessage",
      message: `Starting forward for ${statusLine({ ref: options.target })} on localhost:${options.localPort}`,
    });
    dispatch({ type: "setError", error: undefined });
    dispatch({ type: "setOverlay", overlay: undefined });

    const child = kubectl.startPortForward({
      context: options.context,
      namespace: options.namespace,
      resourceRef: options.target,
      namespaced: options.namespaced,
      localPort: options.localPort,
      remotePort: options.remotePort,
    });

    portForwardProcessesRef.current.set(id, child);

    const handleOutput = (chunk: Buffer | string): void => {
      const text = chunk.toString();

      if (text.includes("Forwarding from")) {
        dispatch({
          type: "updateActivePortForward",
          id,
          patch: { status: "ready", message: text.trim() },
        });
        dispatch({
          type: "setStatusMessage",
          message: `Forwarding ${statusLine({ ref: options.target })} on localhost:${options.localPort} -> ${options.remotePort}`,
        });
      }
    };

    child.stdout?.on("data", handleOutput);
    child.stderr?.on("data", handleOutput);

    let handled = false;
    const reportFailure = (): void => {
      if (handled) return;
      handled = true;
      portForwardProcessesRef.current.delete(id);
      dispatch({ type: "removeActivePortForward", id });
    };

    child.on("close", (code, signal) => {
      if (handled) {
        portForwardProcessesRef.current.delete(id);
        dispatch({ type: "removeActivePortForward", id });
        return;
      }
      handled = true;
      portForwardProcessesRef.current.delete(id);
      dispatch({ type: "removeActivePortForward", id });

      if (code === 0 || code === 130 || signal === "SIGINT") {
        dispatch({ type: "setError", error: undefined });
        dispatch({
          type: "setStatusMessage",
          message: `Stopped forwarding ${statusLine({ ref: options.target })} on localhost:${options.localPort}`,
        });
        return;
      }

      dispatch({
        type: "setError",
        error: {
          message: `Port-forward failed for ${statusLine({ ref: options.target })}`,
          detail: code !== null ? `Exit code ${code}` : signal ? `Signal ${signal}` : undefined,
        },
      });
      dispatch({
        type: "setStatusMessage",
        message: `Port-forward failed for ${statusLine({ ref: options.target })}`,
      });
    });

    child.on("error", (error) => {
      reportFailure();
      toastError(error);
      dispatch({
        type: "setStatusMessage",
        message: `Port-forward failed for ${statusLine({ ref: options.target })}`,
      });
    });
  };

  return { portForwardProcessesRef, stopPortForward, startPortForward, openPortForwardOverlay };
}
