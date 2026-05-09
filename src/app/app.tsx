import { TextAttributes, type ScrollBoxRenderable } from "@opentui/core";
import { useKeyboard, useRenderer } from "@opentui/react";
import { useEffect, useMemo, useReducer, useRef, useState } from "react";

import { DEFAULT_NAMESPACE, initialState, reducer } from "./app-state";
import { KubectlService } from "../lib/kubectl/kubectl-service";
import type {
  ActivePortForward,
  ClusterContext,
  EventItem,
  InspectorTab,
  LoadStatus,
  NamespaceItem,
  OverlayId,
  PaneId,
  ResourceDetail,
  ResourceDetailLine,
  ResourceDetailSection,
  ResourceKind,
  ResourceListItem,
  ResourceRef,
} from "../lib/k8s/k8s-contracts";

const kubectl = new KubectlService();

export function App() {
  const renderer = useRenderer();
  const [state, dispatch] = useReducer(reducer, initialState);
  const [overlayIndex, setOverlayIndex] = useState(0);
  const [manualRefreshNonce, setManualRefreshNonce] = useState(0);
  const [filterMode, setFilterMode] = useState(false);
  const [portForwardLocalPort, setPortForwardLocalPort] = useState("");
  const logStreamRef = useRef<import("node:child_process").ChildProcess | undefined>(undefined);
  const logsScrollRef = useRef<ScrollBoxRenderable | null>(null);
  const portForwardProcessesRef = useRef(new Map<string, import("node:child_process").ChildProcess>());

  const clusterPollTick = usePollingTick({ enabled: Boolean(state.activeContext), intervalMs: 30_000 });
  const viewPollTick = usePollingTick({ enabled: Boolean(state.activeContext), intervalMs: 5_000 });

  const selectedKind = useMemo(
    () => state.resourceKinds.find((kind) => kind.name === state.selectedKind),
    [state.resourceKinds, state.selectedKind],
  );

  const filteredResources = useMemo(
    () => filterResources({ resources: state.resources, filter: state.resourceFilter }),
    [state.resourceFilter, state.resources],
  );

  const visibleSelectedResourceName = useMemo(
    () => nextVisibleResourceName({ resources: filteredResources, selectedName: state.selectedResourceName }),
    [filteredResources, state.selectedResourceName],
  );

  const visibleSelectedResource = useMemo(
    () => filteredResources.find((resource) => resource.ref.name === visibleSelectedResourceName),
    [filteredResources, visibleSelectedResourceName],
  );

  const activeDetail = useMemo(() => {
    if (!state.selectedResourceDetail || !visibleSelectedResource) {
      return undefined;
    }

    return state.selectedResourceDetail.ref.name === visibleSelectedResource.ref.name &&
      state.selectedResourceDetail.ref.kind === visibleSelectedResource.ref.kind &&
      (state.selectedResourceDetail.ref.namespace ?? "") === (visibleSelectedResource.ref.namespace ?? "")
      ? state.selectedResourceDetail
      : undefined;
  }, [state.selectedResourceDetail, visibleSelectedResource]);

  const activeResourceRef = useMemo(
    () => selectedRef({ detail: activeDetail, resource: visibleSelectedResource }),
    [activeDetail, visibleSelectedResource],
  );

  const activeLogsTarget = useMemo(
    () => (activeResourceRef ? `${activeResourceRef.kind}/${activeResourceRef.name}` : undefined),
    [activeResourceRef],
  );

  const activeLogsRef = useMemo(
    () =>
      activeResourceRef && selectedKind
        ? {
            kind: activeResourceRef.kind,
            name: activeResourceRef.name,
            namespaced: selectedKind.namespaced,
          }
        : undefined,
    [activeResourceRef?.kind, activeResourceRef?.name, selectedKind?.namespaced],
  );

  const activeLogsKey = useMemo(
    () =>
      state.activeContext && activeLogsTarget && activeLogsRef
        ? `${state.activeContext}:${state.activeNamespace}:${activeLogsTarget}:${activeLogsRef.namespaced ? "ns" : "cluster"}`
        : undefined,
    [state.activeContext, state.activeNamespace, activeLogsRef, activeLogsTarget],
  );

  const selectedResourcePortForwards = useMemo(
    () => selectedForwardsForRef({ forwards: state.activePortForwards, ref: activeResourceRef }),
    [state.activePortForwards, activeResourceRef],
  );

  const selectedResources = useMemo(
    () => state.resources.filter((resource) => state.selectedResourceNames.includes(resource.ref.name)),
    [state.resources, state.selectedResourceNames],
  );

  const deleteTargets = useMemo(
    () => (selectedResources.length > 0 ? selectedResources : visibleSelectedResource ? [visibleSelectedResource] : []),
    [selectedResources, visibleSelectedResource],
  );

  const footerPalette = toneStyles(state.error ? "danger" : "neutral");

  const stopPortForward = (id: string) => {
    const child = portForwardProcessesRef.current.get(id);

    if (!child) {
      dispatch({ type: "removeActivePortForward", id });
      return;
    }

    child.kill("SIGINT");
  };

  const openPortForwardOverlay = (portForward: ResourceDetail["portForward"]): void => {
    if (!portForward) {
      return;
    }

    setPortForwardLocalPort(String(portForward.localPort));
    dispatch({ type: "setOverlay", overlay: "port-forward" });
  };

  const runAction = (actionId: ActionId): void => {
    if (!activeResourceRef || !selectedKind || !state.activeContext) {
      return;
    }

    const context = state.activeContext;
    const namespace = state.activeNamespace;
    const namespaced = selectedKind.namespaced;
    const target = activeResourceRef;

    if (actionId === "toggle-logs") {
      dispatch({ type: "setOverlay", overlay: "logs" });
      dispatch({ type: "setStatusMessage", message: `Showing logs for ${statusLine({ ref: target })}` });
      return;
    }

    if (actionId === "port-forward" && activeDetail?.portForward) {
      openPortForwardOverlay(activeDetail.portForward);
      return;
    }

    if (actionId === "delete") {
      if (deleteTargets.length === 0) {
        return;
      }

      dispatch({ type: "setOverlay", overlay: "delete-confirm" });
      return;
    }

    if (actionId === "open-shell") {
      dispatch({ type: "setStatusMessage", message: `Opening shell in ${statusLine({ ref: target })}` });
      dispatch({ type: "setError", error: undefined });
      renderer.suspend();
      const child = kubectl.startShell({ context, namespace, resourceRef: target, namespaced });
      child.on("close", () => {
        renderer.resume();
        dispatch({ type: "setError", error: undefined });
        dispatch({ type: "setStatusMessage", message: `Returned from shell in ${statusLine({ ref: target })}` });
        setManualRefreshNonce((current) => current + 1);
      });
      child.on("error", (error) => {
        renderer.resume();
        dispatch({ type: "setError", error: loadError(error) });
        dispatch({ type: "setStatusMessage", message: `Shell failed for ${statusLine({ ref: target })}` });
      });
    }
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

    const handleOutput = (chunk: Buffer | string) => {
      const text = chunk.toString();

      if (text.includes("Forwarding from")) {
        dispatch({
          type: "updateActivePortForward",
          id,
          patch: {
            status: "ready",
            message: text.trim(),
          },
        });
        dispatch({
          type: "setStatusMessage",
          message: `Forwarding ${statusLine({ ref: options.target })} on localhost:${options.localPort} -> ${options.remotePort}`,
        });
      }
    };

    child.stdout?.on("data", handleOutput);
    child.stderr?.on("data", handleOutput);

    child.on("close", (code, signal) => {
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
      dispatch({ type: "setStatusMessage", message: `Port-forward failed for ${statusLine({ ref: options.target })}` });
    });

    child.on("error", (error) => {
      portForwardProcessesRef.current.delete(id);
      dispatch({ type: "removeActivePortForward", id });
      dispatch({ type: "setError", error: loadError(error) });
      dispatch({ type: "setStatusMessage", message: `Port-forward failed for ${statusLine({ ref: options.target })}` });
    });
  };

  useEffect(() => {
    const nextSelection = nextVisibleResourceName({
      resources: filteredResources,
      selectedName: state.selectedResourceName,
    });

    if (nextSelection !== state.selectedResourceName) {
      dispatch({ type: "setSelectedResourceName", name: nextSelection });
    }
  }, [filteredResources, state.selectedResourceName]);

  useEffect(() => {
    if (state.activePane !== "resources" || state.overlay) {
      setFilterMode(false);
    }
  }, [state.activePane, state.overlay]);

  useEffect(() => {
    let cancelled = false;

    async function bootstrap(): Promise<void> {
      dispatch({ type: "setStatusMessage", message: "Checking kubectl" });
      const available = await kubectl.isAvailable();

      if (cancelled) {
        return;
      }

      dispatch({ type: "setKubectlAvailable", available });

      if (!available) {
        dispatch({
          type: "setError",
          error: {
            message: "kubectl is not installed or not on PATH",
            detail: "Install kubectl to enable cluster discovery and resource browsing.",
          },
        });
        dispatch({ type: "setStatusMessage", message: "kubectl unavailable" });
        return;
      }

      dispatch({ type: "setContextsStatus", status: "loading" });

      try {
        const contexts = await kubectl.listContexts();

        if (cancelled) {
          return;
        }

        const activeContext =
          contexts.find((context) => context.name === state.activeContext)?.name ??
          contexts.find((context) => context.isCurrent)?.name ??
          contexts[0]?.name;

        dispatch({ type: "setContexts", contexts, activeContext });
        dispatch({ type: "setContextsStatus", status: "ready" });
        dispatch({ type: "setError", error: undefined });
        dispatch({
          type: "setStatusMessage",
          message: activeContext ? `Connected to ${activeContext}` : "No contexts found",
        });
      } catch (error) {
        if (cancelled) {
          return;
        }

        dispatch({ type: "setContextsStatus", status: "error" });
        dispatch({ type: "setError", error: loadError(error) });
        dispatch({ type: "setStatusMessage", message: "Failed to load contexts" });
      }
    }

    void bootstrap();

    return () => {
      cancelled = true;
    };
  }, [manualRefreshNonce, state.activeContext]);

  useEffect(() => {
    return () => {
      for (const child of portForwardProcessesRef.current.values()) {
        child.kill("SIGINT");
      }

      portForwardProcessesRef.current.clear();
    };
  }, []);

  useEffect(() => {
    const context = state.activeContext;

    if (!context || !state.kubectlAvailable) {
      return;
    }

    const activeContext = context;

    let cancelled = false;

    async function loadClusterData(): Promise<void> {
      dispatch({ type: "setNamespacesStatus", status: "loading" });
      dispatch({ type: "setResourceKindsStatus", status: "loading" });

      try {
        const [namespaces, resourceKinds] = await Promise.all([
          kubectl.listNamespaces({ context: activeContext }),
          kubectl.listResourceKinds({ context: activeContext }),
        ]);

        if (cancelled) {
          return;
        }

        const nextNamespace = defaultNamespace({ namespaces, currentNamespace: state.activeNamespace });
        const nextSelectedKind =
          resourceKinds.find((kind) => kind.name === state.selectedKind)?.name ?? resourceKinds[0]?.name ?? "pods";

        dispatch({ type: "setNamespaces", namespaces, activeNamespace: nextNamespace });
        dispatch({ type: "setNamespacesStatus", status: "ready" });
        dispatch({ type: "setResourceKinds", resourceKinds, selectedKind: nextSelectedKind });
        dispatch({ type: "setResourceKindsStatus", status: "ready" });
        dispatch({ type: "setError", error: undefined });
        dispatch({ type: "setStatusMessage", message: `Loaded ${activeContext}` });
      } catch (error) {
        if (cancelled) {
          return;
        }

        dispatch({ type: "setNamespacesStatus", status: "error" });
        dispatch({ type: "setResourceKindsStatus", status: "error" });
        dispatch({ type: "setError", error: loadError(error) });
        dispatch({ type: "setStatusMessage", message: "Failed to load cluster metadata" });
      }
    }

    void loadClusterData();

    return () => {
      cancelled = true;
    };
  }, [state.activeContext, state.kubectlAvailable, clusterPollTick, manualRefreshNonce, state.activeNamespace, state.selectedKind]);

  useEffect(() => {
    const context = state.activeContext;

    if (!context || !selectedKind) {
      return;
    }

    const activeContext = context;
    const activeKind = selectedKind;

    let cancelled = false;

    async function loadResources(): Promise<void> {
      if (state.resources.length === 0) {
        dispatch({ type: "setResourcesStatus", status: "loading" });
      }

      try {
        const resources = await kubectl.listResources({
          context: activeContext,
          namespace: state.activeNamespace,
          resourceKind: activeKind,
        });

        if (cancelled) {
          return;
        }

        const preservedSelection = resources.find((resource) => resource.ref.name === state.selectedResourceName)?.ref.name;

        dispatch({
          type: "setResources",
          resources,
          selectedResourceName: preservedSelection ?? resources[0]?.ref.name,
        });
        dispatch({ type: "setResourcesStatus", status: "ready" });
        dispatch({ type: "setError", error: undefined });
        dispatch({ type: "setStatusMessage", message: `${activeContext} / ${state.activeNamespace} / ${activeKind.name}` });
      } catch (error) {
        if (cancelled) {
          return;
        }

        dispatch({ type: "setResourcesStatus", status: "error" });
        dispatch({ type: "setError", error: loadError(error) });
        dispatch({ type: "setStatusMessage", message: `Failed to load ${activeKind.name}` });
      }
    }

    void loadResources();

    return () => {
      cancelled = true;
    };
  }, [selectedKind, state.activeContext, state.activeNamespace, state.resources.length, state.selectedResourceName, viewPollTick, manualRefreshNonce]);

  useEffect(() => {
    const context = state.activeContext;
    const selectedName = state.selectedResourceName;

    if (!context || !selectedName || !selectedKind) {
      return;
    }

    const activeContext = context;
    const activeKind = selectedKind;
    const activeName = selectedName;

    let cancelled = false;

    async function loadDetail(): Promise<void> {
      const isSameDetail =
        state.selectedResourceDetail?.ref.name === selectedName &&
        state.selectedResourceDetail?.ref.kind === activeKind.name &&
        (state.selectedResourceDetail?.ref.namespace ?? "") === state.activeNamespace;

      if (!isSameDetail) {
        dispatch({ type: "setSelectedResourceDetailStatus", status: "loading" });
      }

      try {
        const detail = await kubectl.getResourceDetail({
          context: activeContext,
          namespace: state.activeNamespace,
          resourceKind: activeKind,
          name: activeName,
        });

        if (cancelled) {
          return;
        }

        dispatch({ type: "setSelectedResourceDetail", detail });
        dispatch({ type: "setSelectedResourceDetailStatus", status: "ready" });
        dispatch({ type: "setError", error: undefined });
      } catch (error) {
        if (cancelled) {
          return;
        }

        dispatch({ type: "setSelectedResourceDetailStatus", status: "error" });
        dispatch({ type: "setError", error: loadError(error) });
      }
    }

    void loadDetail();

    return () => {
      cancelled = true;
    };
  }, [selectedKind, state.activeContext, state.activeNamespace, state.selectedResourceName, viewPollTick, manualRefreshNonce, state.selectedResourceDetail]);

  useEffect(() => {
    const context = state.activeContext;

    if (!context || !activeResourceRef || !selectedKind || state.inspectorTab !== "events") {
      return;
    }

    const activeContext = context;
    const activeResource = activeResourceRef;
    const activeKind = selectedKind;

    let cancelled = false;

    async function loadEvents(): Promise<void> {
      if (state.events.length === 0) {
        dispatch({ type: "setEventsStatus", status: "loading" });
      }

      try {
        const events = await kubectl.listResourceEvents({
          context: activeContext,
          namespace: state.activeNamespace,
          resourceRef: activeResource,
          namespaced: activeKind.namespaced,
        });

        if (cancelled) {
          return;
        }

        dispatch({ type: "setEvents", events });
        dispatch({ type: "setEventsStatus", status: "ready" });
        dispatch({ type: "setError", error: undefined });
      } catch (error) {
        if (cancelled) {
          return;
        }

        dispatch({ type: "setEventsStatus", status: "error" });
        dispatch({ type: "setError", error: loadError(error) });
      }
    }

    void loadEvents();

    return () => {
      cancelled = true;
    };
  }, [activeResourceRef, selectedKind, state.activeContext, state.activeNamespace, state.inspectorTab, viewPollTick, manualRefreshNonce, state.events.length]);

  useEffect(() => {
    const context = state.activeContext;

    if (state.overlay !== "logs" || !context || !activeLogsTarget || !activeLogsRef || !activeLogsKey) {
      if (logStreamRef.current) {
        logStreamRef.current.kill();
        logStreamRef.current = undefined;
      }
      return;
    }

    let cancelled = false;
    let flushTimer: ReturnType<typeof setTimeout> | undefined;

    try {
      const { target, child } = kubectl.streamLogs({
        context,
        namespace: state.activeNamespace,
        resourceRef: activeLogsRef,
        namespaced: activeLogsRef.namespaced,
      });

      if (logStreamRef.current) {
        logStreamRef.current.kill();
      }

      logStreamRef.current = child;

      let buffer = "";
      const flush = (status: LoadStatus): void => {
        if (cancelled) {
          return;
        }

        dispatch({
          type: "setLogsData",
          logsTarget: target,
          logsText: buffer,
          logsStatus: status,
        });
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

      dispatch({
        type: "setLogsData",
        logsTarget: target,
        logsText: "",
        logsStatus: "loading",
      });

      child.stdout?.on("data", (chunk: Buffer | string) => {
        if (cancelled) {
          return;
        }

        buffer += chunk.toString();
        scheduleFlush("ready");
      });

      child.stderr?.on("data", (chunk: Buffer | string) => {
        if (cancelled) {
          return;
        }

        buffer += chunk.toString();
        scheduleFlush("error");
      });

      child.on("close", () => {
        if (cancelled) {
          return;
        }

        if (flushTimer) {
          clearTimeout(flushTimer);
          flushTimer = undefined;
        }

        flush("ready");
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
        logStreamRef.current.kill();
        logStreamRef.current = undefined;
      }
    };
  }, [state.overlay, activeLogsKey, state.activeContext, state.activeNamespace, activeLogsRef, activeLogsTarget]);

  useKeyboard((key) => {
    if (key.name === "tab") {
      dispatch({ type: "cyclePane", direction: key.shift ? -1 : 1 });
      return;
    }

    if (filterMode && key.name === "escape") {
      setFilterMode(false);
      return;
    }

    if (state.overlay === "port-forward") {
      if (key.name === "return" && activeResourceRef && selectedKind && state.activeContext && activeDetail?.portForward) {
        const localPort = parseLocalPort(portForwardLocalPort) ?? activeDetail.portForward.localPort;

        startPortForward({
          context: state.activeContext,
          namespace: state.activeNamespace,
          target: activeResourceRef,
          namespaced: selectedKind.namespaced,
          localPort,
          remotePort: activeDetail.portForward.remotePort,
        });
        return;
      }

      return;
    }

    if (key.name === "escape") {
      if (state.overlay) {
        dispatch({ type: "setOverlay", overlay: undefined });
        return;
      }
      return;
    }

    if (state.overlay) {
      const items =
        state.overlay === "cluster-switcher"
          ? state.contexts
          : state.overlay === "namespace-switcher"
            ? state.namespaces
            : [];

      if (key.name === "up") {
        setOverlayIndex((current) => Math.max(0, current - 1));
        return;
      }

      if (key.name === "down") {
        setOverlayIndex((current) => Math.min(items.length - 1, current + 1));
        return;
      }

      if (state.overlay === "delete-confirm") {
        if (key.name === "return" && selectedKind && state.activeContext && deleteTargets.length > 0) {
          const context = state.activeContext;
          const namespace = state.activeNamespace;
          const namespaced = selectedKind.namespaced;
          const targets = deleteTargets.map((resource) => resource.ref);
          dispatch({ type: "setStatusMessage", message: deleteStatusMessage(targets, "Deleting") });
          void Promise.all(targets.map((target) => kubectl.deleteResource({ context, namespace, resourceRef: target, namespaced })))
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
              dispatch({ type: "setError", error: loadError(error) });
              dispatch({ type: "setStatusMessage", message: deleteStatusMessage(targets, "Delete failed for") });
            });
          dispatch({ type: "setOverlay", overlay: undefined });
        }
        return;
      }

      if (key.name === "return") {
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
      }
      return;
    }

    if (state.activePane === "resources" && (key.sequence === "/" || key.name === "slash")) {
      setFilterMode(true);
      return;
    }

    if (filterMode && state.activePane === "resources") {
      if (key.ctrl && key.name === "u") {
        dispatch({ type: "setResourceFilter", value: "" });
        return;
      }

      if (key.name === "return") {
        setFilterMode(false);
        return;
      }

      return;
    }

    if (state.activePane === "resources" && !filterMode && key.ctrl && key.name === "u") {
      dispatch({ type: "setResourceFilter", value: "" });
      return;
    }

    if (key.name === "c") {
      dispatch({ type: "setOverlay", overlay: "cluster-switcher" });
      setOverlayIndex(Math.max(0, state.contexts.findIndex((context) => context.name === state.activeContext)));
      return;
    }

    if (key.name === "n") {
      dispatch({ type: "setOverlay", overlay: "namespace-switcher" });
      setOverlayIndex(Math.max(0, state.namespaces.findIndex((namespace) => namespace.name === state.activeNamespace)));
      return;
    }

    if (key.name === "r") {
      dispatch({ type: "setStatusMessage", message: "Refreshing current view" });
      setManualRefreshNonce((current) => current + 1);
      return;
    }

    if (key.name === "s") {
      dispatch({ type: "setInspectorTab", tab: "summary" });
      return;
    }

    if (key.name === "y") {
      dispatch({ type: "setInspectorTab", tab: "yaml" });
      return;
    }

    if (key.name === "v") {
      dispatch({ type: "setInspectorTab", tab: "events" });
      return;
    }

    if (key.name === "l") {
      if (activeResourceRef) {
        dispatch({ type: "setOverlay", overlay: "logs" });
        dispatch({ type: "setStatusMessage", message: `Showing logs for ${statusLine({ ref: activeResourceRef })}` });
      }
      return;
    }

    if (key.name === "f" && activeResourceRef && selectedKind && state.activeContext && activeDetail?.portForward) {
      openPortForwardOverlay(activeDetail.portForward);
      return;
    }

    if (key.name === "d" && selectedKind && state.activeContext && deleteTargets.length > 0) {
      runAction("delete");
      return;
    }

    if (state.activePane === "resources" && !filterMode && key.name === "space" && visibleSelectedResourceName) {
      dispatch({ type: "toggleSelectedResource", name: visibleSelectedResourceName });
      return;
    }

    if (key.name === "x" && activeResourceRef && selectedKind && state.activeContext) {
      runAction("open-shell");
      return;
    }

    if (state.activePane === "clusters") {
      const currentIndex = Math.max(0, state.resourceKinds.findIndex((kind) => kind.name === state.selectedKind));

      if (key.name === "up" && currentIndex > 0) {
        const nextKind = state.resourceKinds[currentIndex - 1];
        if (nextKind) {
          dispatch({ type: "setSelectedKind", kind: nextKind.name });
        }
        return;
      }

      if (key.name === "down" && currentIndex < state.resourceKinds.length - 1) {
        const nextKind = state.resourceKinds[currentIndex + 1];
        if (nextKind) {
          dispatch({ type: "setSelectedKind", kind: nextKind.name });
        }
        return;
      }
    }

    if (state.activePane === "resources") {
      const currentIndex = Math.max(
        0,
        filteredResources.findIndex((resource) => resource.ref.name === visibleSelectedResourceName),
      );

      if (key.name === "up" && currentIndex > 0) {
        const nextResource = filteredResources[currentIndex - 1];
        if (nextResource) {
          dispatch({ type: "setSelectedResourceName", name: nextResource.ref.name });
        }
        return;
      }

      if (key.name === "down" && currentIndex < filteredResources.length - 1) {
        const nextResource = filteredResources[currentIndex + 1];
        if (nextResource) {
          dispatch({ type: "setSelectedResourceName", name: nextResource.ref.name });
        }
        return;
      }

      if (key.name === "left") {
        dispatch({ type: "setActivePane", pane: "clusters" });
        return;
      }

      if (key.name === "right") {
        dispatch({ type: "setActivePane", pane: "inspector" });
        return;
      }
    }

    if (state.activePane === "clusters") {
      if (key.name === "right") {
        dispatch({ type: "setActivePane", pane: "resources" });
        return;
      }
    }

    if (state.activePane === "inspector") {
      if (key.name === "left") {
        dispatch({ type: "setActivePane", pane: "resources" });
        return;
      }

      if (key.name === "up") {
        const currentIndex = INSPECTOR_TABS.findIndex((tab) => tab.id === state.inspectorTab);
        const nextTab = INSPECTOR_TABS[Math.max(0, currentIndex - 1)];

        if (nextTab) {
          dispatch({ type: "setInspectorTab", tab: nextTab.id });
        }
        return;
      }

      if (key.name === "down") {
        const currentIndex = INSPECTOR_TABS.findIndex((tab) => tab.id === state.inspectorTab);
        const nextTab = INSPECTOR_TABS[Math.min(INSPECTOR_TABS.length - 1, currentIndex + 1)];

        if (nextTab) {
          dispatch({ type: "setInspectorTab", tab: nextTab.id });
        }
        return;
      }
    }
  });

  const overlayItems =
    state.overlay === "cluster-switcher"
      ? state.contexts.map((context: ClusterContext) => ({
          name: context.name,
          description: context.name === state.activeContext ? "active context" : "available context",
        }))
      : state.overlay === "namespace-switcher"
        ? state.namespaces.map((namespace: NamespaceItem) => ({
            name: namespace.name,
            description: namespace.name === state.activeNamespace ? "active namespace" : "namespace",
          }))
        : [];

  const overlayTitle: Record<OverlayId, string> = {
    "cluster-switcher": "Cluster Switcher",
    "namespace-switcher": "Namespace Switcher",
    "delete-confirm": "Confirm Delete",
    "port-forward": "Port Forward",
    logs: "Logs",
  };

  return (
    <box style={{ flexDirection: "column", flexGrow: 1, backgroundColor: SURFACE }}>
      <box
        onMouseDown={() => dispatch({ type: "setActivePane", pane: "clusters" })}
        style={{
          height: 3,
          border: true,
          borderColor: PANEL_BORDER,
          borderStyle: "rounded",
          backgroundColor: SURFACE_ACCENT,
          paddingLeft: 1,
          paddingRight: 1,
          justifyContent: "space-between",
          alignItems: "center",
          flexDirection: "row",
        }}
      >
        <text fg={TEXT_PRIMARY}>{`cluster ${state.activeContext ?? "none"}  namespace ${state.activeNamespace}`}</text>
        <text fg={TEXT_SUBTLE} attributes={TextAttributes.DIM}>{state.statusMessage}</text>
      </box>

      <box
        style={{
          minHeight: 4,
          border: true,
          borderColor: footerPalette.border,
          borderStyle: "rounded",
          backgroundColor: footerPalette.bg,
          paddingLeft: 1,
          paddingRight: 1,
          paddingTop: 0,
          paddingBottom: 0,
          flexDirection: "column",
        }}
      >
        <text fg={footerPalette.fg} attributes={state.error ? TextAttributes.BOLD : TextAttributes.DIM} wrapMode="word">
          {state.error ? `${state.error.message}${state.error.detail ? ` | ${state.error.detail}` : ""}` : "Ready"}
        </text>
        <text fg={TEXT_SUBTLE} attributes={TextAttributes.DIM}>tab panes  l logs  / filter  x shell  f forward  d delete</text>
      </box>

      <box style={{ flexGrow: 1, flexDirection: "row", columnGap: 1, padding: 1, backgroundColor: SURFACE }}>
        <box
          title={PANE_TITLES.clusters}
          onMouseDown={() => dispatch({ type: "setActivePane", pane: "clusters" })}
          style={{
            width: 28,
            border: true,
            borderColor: paneBorder(state.activePane === "clusters"),
            borderStyle: "rounded",
            backgroundColor: NAV_SURFACE,
            flexDirection: "column",
            padding: 1,
          }}
        >
          <text fg={TEXT_PRIMARY}>{`Context: ${state.activeContext ?? "none"}`}</text>
          <text fg={TEXT_SUBTLE} attributes={TEXT_MUTED}>{`Namespace ${state.activeNamespace}`}</text>
          <KindRows
            resourceKinds={state.resourceKinds}
            selectedKind={state.selectedKind}
            onActivate={() => dispatch({ type: "setActivePane", pane: "clusters" })}
            onSelect={(kind) => dispatch({ type: "setSelectedKind", kind })}
          />
          <text fg={TEXT_SUBTLE} attributes={TEXT_MUTED}>c cluster  n namespace</text>
        </box>

        <box
          title={`${PANE_TITLES.resources}: ${currentKindLabel({ resourceKinds: state.resourceKinds, selectedKind: state.selectedKind })}`}
          onMouseDown={() => dispatch({ type: "setActivePane", pane: "resources" })}
          style={{
            flexGrow: 1,
            border: true,
            borderColor: paneBorder(state.activePane === "resources"),
            borderStyle: "rounded",
            backgroundColor: RESOURCE_SURFACE,
            flexDirection: "column",
            padding: 1,
          }}
        >
          <box style={{ flexDirection: "row", justifyContent: "flex-end", marginBottom: 1 }}>
            <text fg={TEXT_SUBTLE} attributes={TEXT_MUTED}>{resourceSelectionHint(state.selectedResourceNames.length)}</text>
          </box>
          <box
            onMouseDown={() => {
              dispatch({ type: "setActivePane", pane: "resources" });
              setFilterMode(true);
            }}
            style={{
              border: true,
              borderColor: filterMode
                ? PANEL_BORDER_ACTIVE
                : state.activePane === "resources"
                  ? PANEL_BORDER_ACTIVE
                  : PANEL_BORDER,
              borderStyle: "rounded",
              backgroundColor: FILTER_BACKGROUND,
              paddingLeft: 1,
              paddingRight: 1,
              marginBottom: 1,
              height: 3,
              justifyContent: "center",
              alignItems: "center",
              flexDirection: "row",
            }}
          >
            <text fg={TEXT_SUBTLE} attributes={TextAttributes.DIM}>Filter:</text>
            <input
              focused={filterMode}
              value={state.resourceFilter}
              placeholder="type to filter resources"
              style={{ flexGrow: 1, marginLeft: 1 }}
              onInput={(value) => dispatch({ type: "setResourceFilter", value })}
              onChange={(value) => dispatch({ type: "setResourceFilter", value })}
              onSubmit={() => setFilterMode(false)}
            />
          </box>
          <ResourceRows
            resources={filteredResources}
            selectedName={visibleSelectedResourceName}
            selectedNames={state.selectedResourceNames}
            status={state.resourcesStatus}
            filter={state.resourceFilter}
            onActivate={() => dispatch({ type: "setActivePane", pane: "resources" })}
            onSelect={(name) => dispatch({ type: "setSelectedResourceName", name })}
            onToggleSelected={(name) => dispatch({ type: "toggleSelectedResource", name })}
          />
        </box>

        <box
          title={PANE_TITLES.inspector}
          onMouseDown={() => dispatch({ type: "setActivePane", pane: "inspector" })}
          style={{
            width: "38%",
            border: true,
            borderColor: paneBorder(state.activePane === "inspector"),
            borderStyle: "rounded",
            backgroundColor: INSPECTOR_SURFACE,
            flexDirection: "column",
            padding: 1,
          }}
        >
          <InspectorTabs
            activeTab={state.inspectorTab}
            activePane={state.activePane}
            onSelect={(tab) => {
              dispatch({ type: "setActivePane", pane: "inspector" });
              dispatch({ type: "setInspectorTab", tab });
            }}
          />
          <InspectorBody
            activeTab={state.inspectorTab}
            detail={activeDetail}
            detailStatus={state.selectedResourceDetailStatus}
            events={state.events}
            eventsStatus={state.eventsStatus}
            fallbackLines={resourcePreview({ resource: visibleSelectedResource })}
            active={state.activePane === "inspector"}
            onActivate={() => dispatch({ type: "setActivePane", pane: "inspector" })}
            revealedDetailLineIds={state.revealedDetailLineIds}
            onToggleReveal={(id) => dispatch({ type: "toggleRevealDetailLine", id })}
          />
        </box>
      </box>

      <PortForwardsTray forwards={state.activePortForwards} onStop={stopPortForward} />

      {state.overlay ? (
        state.overlay === "delete-confirm" ? (
          <DeleteConfirmOverlay targets={deleteTargets.map((resource) => resource.ref)} />
        ) : state.overlay === "logs" ? (
          <LogsDialog
            target={state.logsTarget}
            logsText={state.logsText}
            status={state.logsStatus}
            scrollRef={logsScrollRef}
          />
        ) : state.overlay === "port-forward" && activeResourceRef && activeDetail?.portForward ? (
          <PortForwardOverlay
            target={statusLine({ ref: activeResourceRef })}
            suggestedLocalPort={activeDetail.portForward.localPort}
            remotePort={activeDetail.portForward.remotePort}
            localPortValue={portForwardLocalPort}
            onChange={setPortForwardLocalPort}
          />
        ) : (
          <SelectOverlay
            title={overlayTitle[state.overlay]}
            items={overlayItems}
            selectedIndex={overlayIndex}
            onChange={setOverlayIndex}
          />
        )
      ) : undefined}
    </box>
  );
}

type Tone = "neutral" | "info" | "success" | "warning" | "danger" | "accent";

type ActionId = "open-shell" | "port-forward" | "toggle-logs" | "delete";

interface ToneStyle {
  border: string;
  bg: string;
  fg: string;
}

interface SelectedRefOptions {
  detail?: ResourceDetail | undefined;
  resource?: ResourceListItem | undefined;
}

interface SelectedForwardsForRefOptions {
  forwards: ActivePortForward[];
  ref?: ResourceRef | undefined;
}

interface DeleteStatusMessageOptions {
  targets: ResourceRef[];
  prefix: string;
}

interface StatusLineOptions {
  ref?: ResourceRef | undefined;
}

interface ResourceDetailTextResult {
  id: string;
  text: string;
  revealable: boolean;
}

interface UsePollingTickOptions {
  enabled: boolean;
  intervalMs: number;
}

interface DefaultNamespaceOptions {
  namespaces: NamespaceItem[];
  currentNamespace: string;
}

interface FilterResourcesOptions {
  resources: ResourceListItem[];
  filter: string;
}

interface NextVisibleResourceNameOptions {
  resources: ResourceListItem[];
  selectedName?: string | undefined;
}

interface ResourcePreviewOptions {
  resource?: ResourceListItem | undefined;
}

interface CurrentKindLabelOptions {
  resourceKinds: ResourceKind[];
  selectedKind: string;
}

interface PortForwardIdOptions {
  context: string;
  namespace: string;
  ref: ResourceRef;
  localPort: number;
  remotePort: number;
}

interface StartPortForwardLifecycleOptions {
  context: string;
  namespace: string;
  target: ResourceRef;
  namespaced: boolean;
  localPort: number;
  remotePort: number;
}

const PANE_TITLES: Record<PaneId, string> = {
  clusters: "Navigation",
  resources: "Resources",
  inspector: "Inspector",
};

const SURFACE = "#0c0f13";
const SURFACE_ACCENT = "#12161b";
const NAV_SURFACE = "#101419";
const RESOURCE_SURFACE = "#11161c";
const INSPECTOR_SURFACE = "#12171d";
const OVERLAY_SURFACE = "#151a20";
const PANEL_BORDER = "#2a3139";
const PANEL_BORDER_ACTIVE = "#434f5d";
const ROW_SELECTED = "#1d252e";
const ROW_SELECTED_ALT = "#1a222b";
const TEXT_MUTED = TextAttributes.DIM;
const FILTER_BACKGROUND = "#0f1419";
const TEXT_PRIMARY = "#d3d9e0";
const TEXT_SUBTLE = "#818b97";
const INFO = "#68788a";
const SUCCESS = "#708576";
const WARNING = "#927b57";
const DANGER = "#966766";
const ACCENT = "#737f8d";

const TONE_STYLES: Record<Tone, ToneStyle> = {
  neutral: { border: PANEL_BORDER, bg: "#12171d", fg: TEXT_SUBTLE },
  info: { border: INFO, bg: "#151b22", fg: "#a5b0bb" },
  success: { border: SUCCESS, bg: "#151a17", fg: "#aab9ad" },
  warning: { border: WARNING, bg: "#1d1914", fg: "#bfaf8f" },
  danger: { border: DANGER, bg: "#201617", fg: "#c9a7a7" },
  accent: { border: ACCENT, bg: "#171c22", fg: "#adb5bf" },
};

const INSPECTOR_TABS: Array<{ id: InspectorTab; label: string; hotkey: string }> = [
  { id: "summary", label: "Summary", hotkey: "s" },
  { id: "yaml", label: "YAML", hotkey: "y" },
  { id: "events", label: "Events", hotkey: "v" },
];

function loadError(error: unknown): { message: string; detail?: string | undefined } {
  if (error instanceof Error) {
    return { message: error.message };
  }

  return { message: "Unexpected error" };
}

function paneBorder(active: boolean): string {
  return active ? PANEL_BORDER_ACTIVE : PANEL_BORDER;
}

function toneStyles(tone: Tone): ToneStyle {
  return TONE_STYLES[tone];
}

function statusTone(status: string): Tone {
  const normalized = status.toLowerCase();

  if (["fail", "error", "backoff", "crash", "evicted", "terminated", "stopped"].some((value) => normalized.includes(value))) {
    return "danger";
  }

  if (["pending", "init", "terminating", "notready"].some((value) => normalized.includes(value))) {
    return "warning";
  }

  if (["running", "ready", "complete", "succeeded", "available"].some((value) => normalized.includes(value))) {
    return "success";
  }

  return "info";
}

function kindDescription(kind: ResourceKind): string {
  const scope = kind.namespaced ? "Namespaced" : "Cluster";
  const shortNames = kind.shortNames.length > 0 ? `  ${kind.shortNames.join(",")}` : "";
  return `${scope}${shortNames}`;
}

function currentKindLabel(options: CurrentKindLabelOptions): string {
  return options.resourceKinds.find((kind) => kind.name === options.selectedKind)?.name ?? options.selectedKind;
}

function resourcePreview(options: ResourcePreviewOptions): string[] {
  if (!options.resource) {
    return ["Select a resource to inspect it."];
  }

  return [
    `kind: ${options.resource.ref.kind}`,
    `name: ${options.resource.ref.name}`,
    `namespace: ${options.resource.ref.namespace ?? "cluster"}`,
    `status: ${options.resource.status}`,
    `age: ${options.resource.age}`,
    options.resource.summary ? `summary: ${options.resource.summary}` : "summary: -",
  ];
}

function normalizeFilter(value: string): string {
  return value.trim().toLowerCase();
}

function filterResources(options: FilterResourcesOptions): ResourceListItem[] {
  const query = normalizeFilter(options.filter);

  if (!query) {
    return options.resources;
  }

  return options.resources.filter((resource) => {
    const searchBlob = [resource.ref.name, resource.status, resource.summary, resource.ref.namespace, resource.ref.kind]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();

    return searchBlob.includes(query);
  });
}

function nextVisibleResourceName(options: NextVisibleResourceNameOptions): string | undefined {
  if (options.resources.length === 0) {
    return undefined;
  }

  if (options.selectedName && options.resources.some((resource) => resource.ref.name === options.selectedName)) {
    return options.selectedName;
  }

  return options.resources[0]?.ref.name;
}

function usePollingTick(options: UsePollingTickOptions): number {
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!options.enabled) {
      return;
    }

    const interval = setInterval(() => {
      setTick((current) => current + 1);
    }, options.intervalMs);

    return () => {
      clearInterval(interval);
    };
  }, [options.enabled, options.intervalMs]);

  return tick;
}

function defaultNamespace(options: DefaultNamespaceOptions): string {
  if (options.namespaces.some((namespace) => namespace.name === options.currentNamespace)) {
    return options.currentNamespace;
  }

  if (options.namespaces.some((namespace) => namespace.name === "openk8s-demo")) {
    return "openk8s-demo";
  }

  return options.namespaces[0]?.name ?? DEFAULT_NAMESPACE;
}

function selectedRef(options: SelectedRefOptions): ResourceRef | undefined {
  if (
    options.detail &&
    options.resource &&
    options.detail.ref.name === options.resource.ref.name &&
    options.detail.ref.kind === options.resource.ref.kind &&
    (options.detail.ref.namespace ?? "") === (options.resource.ref.namespace ?? "")
  ) {
    return options.detail.ref;
  }

  return options.resource?.ref;
}

function selectedForwardsForRef(options: SelectedForwardsForRefOptions): ActivePortForward[] {
  if (!options.ref) {
    return [];
  }

  return options.forwards.filter(
    (forward) =>
      forward.ref.kind === options.ref?.kind &&
      forward.ref.name === options.ref?.name &&
      (forward.ref.namespace ?? "") === (options.ref?.namespace ?? ""),
  );
}

function statusLine(options: StatusLineOptions): string {
  if (!options.ref) {
    return "No selection";
  }

  return `${options.ref.kind} ${options.ref.namespace ? `${options.ref.namespace}/` : ""}${options.ref.name}`;
}

function deleteStatusMessage(targets: ResourceRef[], prefix: string): string {
  if (targets.length === 0) {
    return `${prefix} no selection`;
  }

  if (targets.length === 1) {
    return `${prefix} ${statusLine({ ref: targets[0] })}`;
  }

  return `${prefix} ${targets.length} resources`;
}

function resourceSelectionHint(selectedCount: number): string {
  return selectedCount > 0 ? `/ filter  Space select  d delete ${selectedCount}` : "/ filter  Space select";
}

function resourceEmptyState(status: LoadStatus, filter: string): string {
  if (status === "loading") {
    return "Loading resources...";
  }

  return filter ? `No resources match "${filter}"` : "No resources loaded";
}

function resourceDetailText(line: string | ResourceDetailLine, revealedIds: string[]): ResourceDetailTextResult {
  if (typeof line === "string") {
    return {
      id: line,
      text: line,
      revealable: false,
    };
  }

  if (!line.revealable || !line.concealedText) {
    return {
      id: line.id,
      text: line.text,
      revealable: false,
    };
  }

  return {
    id: line.id,
    text: revealedIds.includes(line.id) ? line.concealedText : `${line.text}  [click to reveal]`,
    revealable: true,
  };
}

function portForwardRoute(portForward: NonNullable<ResourceDetail["portForward"]>): string {
  return `localhost:${portForward.localPort} -> ${portForward.remotePort}`;
}

function activePortForwardRoute(portForward: ActivePortForward): string {
  return `localhost:${portForward.localPort} -> ${portForward.remotePort}`;
}

function activePortForwardLabel(portForward: ActivePortForward): string {
  return `${statusLine({ ref: portForward.ref })}  ${activePortForwardRoute(portForward)}`;
}

function portForwardId(options: PortForwardIdOptions): string {
  return `${options.context}:${options.namespace}:${options.ref.kind}:${options.ref.name}:${options.localPort}:${options.remotePort}`;
}

function parseLocalPort(value: string): number | undefined {
  if (!/^\d+$/.test(value.trim())) {
    return undefined;
  }

  const parsed = Number.parseInt(value.trim(), 10);
  return parsed > 0 && parsed <= 65_535 ? parsed : undefined;
}

function DetailSectionsInternal({
  sections,
  revealedIds,
  onToggleReveal,
}: {
  sections: ResourceDetailSection[];
  revealedIds: string[];
  onToggleReveal: (id: string) => void;
}) {
  return (
    <box style={{ flexDirection: "column", width: "100%" }}>
      {sections.map((section) => (
        <box key={section.title} style={{ flexDirection: "column", marginBottom: 1 }}>
          <text fg={TEXT_PRIMARY} attributes={TextAttributes.DIM}>
            {section.title}
          </text>
          {section.lines.map((line, index) => {
            const detailLine = resourceDetailText(line, revealedIds);

            return (
              <box
                key={`${section.title}:${index}:${detailLine.id}`}
                onMouseDown={detailLine.revealable ? () => onToggleReveal(detailLine.id) : undefined}
                style={{ width: "100%" }}
              >
                <text fg={TEXT_SUBTLE} attributes={TextAttributes.DIM}>
                  {detailLine.text}
                </text>
              </box>
            );
          })}
        </box>
      ))}
    </box>
  );
}

function SelectOverlay({
  title,
  items,
  selectedIndex,
  onChange,
}: {
  title: string;
  items: Array<{ name: string; description: string }>;
  selectedIndex: number;
  onChange: (index: number) => void;
}) {
  return (
    <box
      style={{
        position: "absolute",
        left: "20%",
        top: "15%",
        width: "60%",
        height: "70%",
        border: true,
        borderColor: PANEL_BORDER_ACTIVE,
        borderStyle: "rounded",
        backgroundColor: OVERLAY_SURFACE,
        padding: 1,
        flexDirection: "column",
      }}
      title={title}
    >
      <text fg={TEXT_SUBTLE} attributes={TextAttributes.DIM}>
        Enter to select, Esc to close
      </text>
      <box style={{ flexGrow: 1, marginTop: 1 }}>
        <select
          focused
          style={{ flexGrow: 1 }}
          backgroundColor={OVERLAY_SURFACE}
          focusedBackgroundColor={OVERLAY_SURFACE}
          textColor={TEXT_PRIMARY}
          focusedTextColor={TEXT_PRIMARY}
          selectedBackgroundColor={ROW_SELECTED}
          selectedTextColor={TEXT_PRIMARY}
          descriptionColor={TEXT_SUBTLE}
          selectedDescriptionColor={TEXT_PRIMARY}
          showDescription
          showScrollIndicator
          selectedIndex={selectedIndex}
          options={items}
          onChange={(index) => onChange(index)}
        />
      </box>
    </box>
  );
}

function KindRows({
  resourceKinds,
  selectedKind,
  onSelect,
  onActivate,
}: {
  resourceKinds: ResourceKind[];
  selectedKind: string;
  onSelect: (kind: string) => void;
  onActivate: () => void;
}) {
  const scrollRef = useRef<ScrollBoxRenderable | null>(null);

  useEffect(() => {
    scrollRef.current?.scrollChildIntoView(`kind:${selectedKind}`);
  }, [selectedKind]);

  if (resourceKinds.length === 0) {
    return <text fg={TEXT_SUBTLE} attributes={TextAttributes.DIM}>No discovered resources</text>;
  }

  return (
    <scrollbox ref={scrollRef} onMouseDown={onActivate} style={{ flexGrow: 1 }}>
      <box style={{ flexDirection: "column", width: "100%" }}>
        {resourceKinds.map((kind) => {
          const selected = kind.name === selectedKind;

          return (
            <box
              id={`kind:${kind.name}`}
              key={kind.name}
              onMouseDown={() => {
                onActivate();
                onSelect(kind.name);
              }}
              style={{
                width: "100%",
                flexDirection: "column",
                paddingLeft: 1,
                paddingRight: 1,
                backgroundColor: selected ? ROW_SELECTED_ALT : undefined,
              }}
            >
              <text fg={TEXT_PRIMARY} attributes={selected ? TextAttributes.BOLD : TextAttributes.DIM}>{kind.name}</text>
              <text fg={TEXT_SUBTLE} attributes={TextAttributes.DIM}>{kindDescription(kind)}</text>
            </box>
          );
        })}
      </box>
    </scrollbox>
  );
}

function ResourceRows({
  resources,
  selectedName,
  selectedNames,
  status,
  filter,
  onSelect,
  onToggleSelected,
  onActivate,
}: {
  resources: ResourceListItem[];
  selectedName?: string | undefined;
  selectedNames: string[];
  status: string;
  filter: string;
  onSelect: (name?: string | undefined) => void;
  onToggleSelected: (name: string) => void;
  onActivate: () => void;
}) {
  const scrollRef = useRef<ScrollBoxRenderable | null>(null);

  useEffect(() => {
    if (selectedName) {
      scrollRef.current?.scrollChildIntoView(`resource:${selectedName}`);
    }
  }, [selectedName, resources]);

  if (resources.length === 0) {
    return <text fg={TEXT_SUBTLE} attributes={TextAttributes.DIM}>{resourceEmptyState(status as LoadStatus, filter)}</text>;
  }

  return (
    <scrollbox ref={scrollRef} onMouseDown={onActivate} style={{ flexGrow: 1 }}>
      <box style={{ flexDirection: "column", width: "100%" }}>
        {resources.map((resource) => {
          const selected = resource.ref.name === selectedName;
          const marked = selectedNames.includes(resource.ref.name);
          const palette = toneStyles(statusTone(resource.status));

          return (
            <box
              id={`resource:${resource.ref.name}`}
              key={`${resource.ref.kind}:${resource.ref.namespace ?? "cluster"}:${resource.ref.name}`}
              onMouseDown={() => {
                onActivate();
                onSelect(resource.ref.name);
              }}
              style={{
                width: "100%",
                flexDirection: "column",
                paddingLeft: 1,
                paddingRight: 1,
                backgroundColor: selected ? ROW_SELECTED : marked ? ROW_SELECTED_ALT : undefined,
              }}
            >
              <box style={{ flexDirection: "row", width: "100%", justifyContent: "space-between" }}>
                <text fg={TEXT_PRIMARY} attributes={selected ? TextAttributes.BOLD : undefined}>{`${marked ? "[x]" : "[ ]"} ${resource.ref.name}`}</text>
                <text fg={TEXT_SUBTLE} attributes={TextAttributes.DIM} onMouseDown={() => onToggleSelected(resource.ref.name)}>mark</text>
              </box>
              <text fg={palette.fg}>{`${resource.status}  ${resource.age}${resource.summary ? `  ${resource.summary}` : ""}`}</text>
            </box>
          );
        })}
      </box>
    </scrollbox>
  );
}

function InspectorTabs({
  activeTab,
  activePane,
  onSelect,
}: {
  activeTab: InspectorTab;
  activePane: PaneId;
  onSelect: (tab: InspectorTab) => void;
}) {
  return (
    <box style={{ flexDirection: "row", marginBottom: 1 }}>
      {INSPECTOR_TABS.map((tab) => {
        const selected = tab.id === activeTab;

        return (
          <box
            key={tab.id}
            onMouseDown={() => onSelect(tab.id)}
            style={{
              flexGrow: 1,
              flexDirection: "column",
            }}
          >
            <box
              style={{
                height: 2,
                backgroundColor: selected ? ROW_SELECTED : undefined,
                paddingLeft: 1,
                paddingRight: 1,
                justifyContent: "center",
                alignItems: "center",
              }}
            >
              <text
                fg={selected ? TEXT_PRIMARY : TEXT_SUBTLE}
                attributes={selected && activePane === "inspector" ? TextAttributes.BOLD : TextAttributes.DIM}
              >
                {tab.label}
              </text>
            </box>
            <box
              style={{
                height: 1,
                backgroundColor: selected ? PANEL_BORDER_ACTIVE : PANEL_BORDER,
              }}
            />
          </box>
        );
      })}
    </box>
  );
}

function EventList({ events, status }: { events: EventItem[]; status: string }) {
  if (status === "loading") {
    return <text fg={TEXT_SUBTLE} attributes={TextAttributes.DIM}>Loading events...</text>;
  }

  if (events.length === 0) {
    return <text fg={TEXT_SUBTLE} attributes={TextAttributes.DIM}>No related events</text>;
  }

  return (
    <box style={{ flexDirection: "column", width: "100%" }}>
      {events.map((event, index) => {
        const palette = toneStyles(event.type.toLowerCase() === "warning" ? "warning" : "info");

        return (
          <box key={`${event.reason}:${event.age}:${index}`} style={{ flexDirection: "column", marginBottom: 1 }}>
            <text fg={palette.fg}>{`${event.type} ${event.reason}  ${event.age}`}</text>
            <text fg={TEXT_SUBTLE} attributes={TextAttributes.DIM}>{`${event.source}  ${event.message}`}</text>
          </box>
        );
      })}
    </box>
  );
}

function InspectorBody({
  activeTab,
  detail,
  detailStatus,
  events,
  eventsStatus,
  fallbackLines,
  active,
  onActivate,
  revealedDetailLineIds,
  onToggleReveal,
}: {
  activeTab: InspectorTab;
  detail?: ResourceDetail | undefined;
  detailStatus: string;
  events: EventItem[];
  eventsStatus: string;
  fallbackLines: string[];
  active: boolean;
  onActivate: () => void;
  revealedDetailLineIds: string[];
  onToggleReveal: (id: string) => void;
}) {
  return (
    <scrollbox focused={active} onMouseDown={onActivate} style={{ flexGrow: 1 }}>
      <box style={{ flexDirection: "column", width: "100%", paddingRight: 1 }}>
        {activeTab === "events" ? (
          <EventList events={events} status={eventsStatus} />
        ) : detail ? (
          activeTab === "yaml" ? (
            <scrollbox scrollX style={{ flexGrow: 1 }}>
              <box style={{ flexDirection: "column", width: "100%", minWidth: "100%" }}>
                {detail.yaml.split("\n").map((line, index) => (
                  <text key={`${index}:${line}`} fg={TEXT_SUBTLE} attributes={TextAttributes.DIM} wrapMode="none">
                    {line}
                  </text>
                ))}
              </box>
            </scrollbox>
          ) : (
            <DetailSectionsInternal
              sections={detail.summarySections}
              revealedIds={revealedDetailLineIds}
              onToggleReveal={onToggleReveal}
            />
          )
        ) : detailStatus === "loading" ? (
          <text fg={TEXT_SUBTLE} attributes={TextAttributes.DIM}>Loading resource detail...</text>
        ) : (
          fallbackLines.map((line) => (
            <text key={line} fg={TEXT_SUBTLE} attributes={TextAttributes.DIM}>
              {line}
            </text>
          ))
        )}
      </box>
    </scrollbox>
  );
}

function DeleteConfirmOverlay({ targets }: { targets: ResourceRef[] }) {
  const palette = toneStyles("danger");
  const title =
    targets.length <= 1
      ? `Delete ${statusLine({ ref: targets[0] })}?`
      : `Delete ${targets.length} selected resources?`;
  const overlayHeight = Math.min(16, Math.max(9, targets.length + 6));

  return (
    <box
      style={{
        position: "absolute",
        left: "28%",
        top: "28%",
        width: "44%",
        height: overlayHeight,
        border: true,
        borderStyle: "rounded",
        borderColor: palette.border,
        backgroundColor: OVERLAY_SURFACE,
        padding: 1,
        flexDirection: "column",
      }}
      title="Confirm Delete"
    >
      <text fg={palette.fg} attributes={TextAttributes.BOLD}>{title}</text>
      <text fg={TEXT_SUBTLE} attributes={TEXT_MUTED}>Press Enter to confirm or Esc to cancel.</text>
      {targets.length <= 1 ? (
        <text fg={TEXT_SUBTLE} attributes={TEXT_MUTED}>This runs kubectl delete against the current selection.</text>
      ) : (
        <scrollbox style={{ flexGrow: 1, marginTop: 1 }}>
          <box style={{ flexDirection: "column", width: "100%" }}>
            {targets.map((target) => (
              <text key={`${target.kind}:${target.namespace ?? "cluster"}:${target.name}`} fg={TEXT_SUBTLE} attributes={TEXT_MUTED}>
                {statusLine({ ref: target })}
              </text>
            ))}
          </box>
        </scrollbox>
      )}
    </box>
  );
}

function PortForwardOverlay({
  target,
  suggestedLocalPort,
  remotePort,
  localPortValue,
  onChange,
}: {
  target: string;
  suggestedLocalPort: number;
  remotePort: number;
  localPortValue: string;
  onChange: (value: string) => void;
}) {
  const palette = toneStyles("accent");

  return (
    <box
      style={{
        position: "absolute",
        left: "28%",
        top: "24%",
        width: "44%",
        height: 11,
        border: true,
        borderStyle: "rounded",
        borderColor: palette.border,
        backgroundColor: OVERLAY_SURFACE,
        padding: 1,
        flexDirection: "column",
      }}
      title="Port Forward"
    >
      <text fg={palette.fg} attributes={TextAttributes.BOLD}>{target}</text>
      <text fg={TEXT_SUBTLE} attributes={TEXT_MUTED}>{`Remote port ${remotePort}  Suggested local ${suggestedLocalPort}`}</text>
      <box
        style={{
          border: true,
          borderColor: PANEL_BORDER_ACTIVE,
          borderStyle: "rounded",
          backgroundColor: FILTER_BACKGROUND,
          paddingLeft: 1,
          paddingRight: 1,
          marginTop: 1,
          height: 3,
          justifyContent: "center",
          alignItems: "center",
          flexDirection: "row",
        }}
      >
        <text fg={TEXT_SUBTLE} attributes={TextAttributes.DIM}>Local:</text>
        <input
          focused
          value={localPortValue}
          placeholder={String(suggestedLocalPort)}
          style={{ flexGrow: 1, marginLeft: 1 }}
          onInput={onChange}
          onChange={onChange}
        />
      </box>
      <text fg={TEXT_SUBTLE} attributes={TEXT_MUTED}>Enter to start, Esc to cancel</text>
    </box>
  );
}

function LogsDialog({
  target,
  logsText,
  status,
  scrollRef,
}: {
  target?: string | undefined;
  logsText: string;
  status: string;
  scrollRef: { current: ScrollBoxRenderable | null };
}) {
  const lines = logsText ? logsText.split("\n") : [];
  const palette = toneStyles("neutral");

  useEffect(() => {
    scrollRef.current?.scrollTo({ x: 0, y: Number.MAX_SAFE_INTEGER });
  }, [logsText, status, target]);

  return (
    <box
      style={{
        position: "absolute",
        left: "10%",
        top: "8%",
        width: "80%",
        height: "84%",
        border: true,
        borderColor: palette.border,
        borderStyle: "rounded",
        backgroundColor: OVERLAY_SURFACE,
        paddingLeft: 1,
        paddingRight: 1,
        paddingTop: 1,
        paddingBottom: 1,
        flexDirection: "column",
      }}
      title={`Logs ${target ?? ""}`}
    >
      <text fg={TEXT_SUBTLE} attributes={TextAttributes.DIM}>Esc to close. Streaming starts at the latest line.</text>
      <scrollbox ref={scrollRef} style={{ flexGrow: 1 }}>
        <box style={{ flexDirection: "column", width: "100%" }}>
          {status === "loading" ? (
            <text fg={TEXT_SUBTLE} attributes={TextAttributes.DIM}>Loading logs...</text>
          ) : lines.length === 0 ? (
            <text fg={TEXT_SUBTLE} attributes={TextAttributes.DIM}>No logs loaded</text>
          ) : (
            lines.map((line, index) => (
              <text key={`${index}:${line}`} fg={TEXT_SUBTLE} attributes={TextAttributes.DIM}>
                {line}
              </text>
            ))
          )}
        </box>
      </scrollbox>
    </box>
  );
}

function PortForwardsTray({
  forwards,
  onStop,
}: {
  forwards: ActivePortForward[];
  onStop: (id: string) => void;
}) {
  if (forwards.length === 0) {
    return undefined;
  }

  return (
    <box
      style={{
        border: true,
        borderColor: PANEL_BORDER,
        borderStyle: "rounded",
        backgroundColor: OVERLAY_SURFACE,
        paddingLeft: 1,
        paddingRight: 1,
        flexDirection: "column",
      }}
      title="Port Forwards"
    >
      <text fg={TEXT_SUBTLE} attributes={TextAttributes.DIM}>Active forwards</text>
      <box style={{ flexDirection: "column", width: "100%" }}>
        {forwards.map((forward) => (
          <box key={forward.id} style={{ flexDirection: "row", justifyContent: "space-between", width: "100%" }}>
            <text fg={forward.status === "ready" ? TEXT_PRIMARY : TEXT_SUBTLE}>
              {`${activePortForwardLabel(forward)}  ${forward.status}`}
            </text>
            <text fg={DANGER} onMouseDown={() => onStop(forward.id)}>stop</text>
          </box>
        ))}
      </box>
    </box>
  );
}
