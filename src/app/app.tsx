import { TextAttributes, type ScrollBoxRenderable } from "@opentui/core";
import { useKeyboard, useRenderer, useTerminalDimensions } from "@opentui/react";
import { spawn } from "node:child_process";
import { unlinkSync, writeFileSync } from "node:fs";
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";

import { DEFAULT_NAMESPACE, initialState, reducer } from "./app-state";
import { loadPersistedState, savePersistedState } from "./persistence";
import {
  FILTER_BACKGROUND,
  GLYPHS,
  INSPECTOR_SURFACE,
  KEY_HINT,
  NAV_SURFACE,
  PANEL_BORDER,
  PANEL_BORDER_ACTIVE,
  RESOURCE_SURFACE,
  SURFACE,
  SURFACE_ACCENT,
  TEXT_MUTED,
  TEXT_PRIMARY,
  TEXT_SUBTLE,
  paneBorder,
  toneStyles,
} from "./theme";
import {
  currentKindLabel,
  defaultNamespace,
  deleteStatusMessage,
  filterResources,
  loadError,
  nextVisibleResourceName,
  parseLocalPort,
  portForwardId,
  resourcePreview,
  selectedForwardsForRef,
  selectedRef,
  statusLine,
} from "./utils";
import { usePollingTick } from "./use-polling-tick";
import { InspectorBody, InspectorTabs, INSPECTOR_TABS } from "./components/inspector";
import { KindRows } from "./components/kind-rows";
import { ResourceRows } from "./components/resource-rows";
import {
  DeleteConfirmOverlay,
  HelmRollbackOverlay,
  LogsDialog,
  type LogsDialogActions,
  PortForwardOverlay,
  ScaleDialog,
  SelectOverlay,
  buildPortForwardEntries,
} from "./components/overlays";
import { PortForwardsTray } from "./components/port-forwards-tray";
import { NotificationTray } from "./components/notification-tray";
import { KubectlService } from "../lib/kubectl/kubectl-service";
import type {
  ActivePortForward,
  ClusterContext,
  LoadStatus,
  NamespaceItem,
  OverlayId,
  PaneId,
  ResourceDetail,
  ResourceDetailLine,
} from "../lib/k8s/k8s-contracts";
import type { StartPortForwardLifecycleOptions } from "./utils";

const kubectl = new KubectlService();

const PANE_TITLES: Record<PaneId, string> = {
  clusters: "Navigation",
  resources: "Resources",
  inspector: "Inspector",
};

const OVERLAY_TITLES: Record<OverlayId, string> = {
  "cluster-switcher": "Cluster Switcher",
  "namespace-switcher": "Namespace Switcher",
  "delete-confirm": "Confirm Delete",
  "port-forward": "Port Forward",
  logs: "Logs",
  scale: "Scale",
  "container-picker": "Select Container",
  "helm-rollback": "Helm Rollback",
};

export function App() {
  const renderer = useRenderer();
  const dims = useTerminalDimensions();
  const [state, dispatch] = useReducer(reducer, undefined, (): typeof initialState => {
    const { activeContext, activeNamespace } = loadPersistedState();
    return {
      ...initialState,
      ...(activeContext !== undefined ? { activeContext } : {}),
      ...(activeNamespace !== undefined ? { activeNamespace } : {}),
    };
  });
  const [overlayIndex, setOverlayIndex] = useState(0);
  const [manualRefreshNonce, setManualRefreshNonce] = useState(0);
  const [filterMode, setFilterMode] = useState(false);
  const [portForwardLocalPort, setPortForwardLocalPort] = useState("");
  const [scaleReplicasInput, setScaleReplicasInput] = useState("");
  const [logsInputMode, setLogsInputMode] = useState<"tail" | "since" | undefined>(undefined);
  const [logsInputValue, setLogsInputValue] = useState("");
  const [logsSearchMode, setLogsSearchMode] = useState(false);
  const [logsSearchText, setLogsSearchText] = useState("");

  const logStreamRef = useRef<import("node:child_process").ChildProcess | undefined>(undefined);
  const logsScrollRef = useRef<ScrollBoxRenderable | null>(null);
  const logsActionsRef = useRef<LogsDialogActions | null>(null);
  const portForwardProcessesRef = useRef(new Map<string, import("node:child_process").ChildProcess>());
  const notificationTimersRef = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  // Refs used to read current state inside effects without adding to dep arrays (avoids infinite loops)
  const resourcesLengthRef = useRef(state.resources.length);
  resourcesLengthRef.current = state.resources.length;
  const selectedResourceNameRef = useRef(state.selectedResourceName);
  selectedResourceNameRef.current = state.selectedResourceName;
  const selectedResourceDetailRef = useRef(state.selectedResourceDetail);
  selectedResourceDetailRef.current = state.selectedResourceDetail;
  const eventsLengthRef = useRef(state.events.length);
  eventsLengthRef.current = state.events.length;

  const clusterPollTick = usePollingTick({ enabled: Boolean(state.activeContext), intervalMs: 30_000 });
  const viewPollTick = usePollingTick({ enabled: Boolean(state.activeContext), intervalMs: 5_000 });
  const metricsPollTick = usePollingTick({ enabled: Boolean(state.activeContext), intervalMs: 15_000 });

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

  const activeLogsRef = useMemo(
    () =>
      activeResourceRef && selectedKind
        ? { kind: activeResourceRef.kind, name: activeResourceRef.name, namespaced: selectedKind.namespaced }
        : undefined,
    [activeResourceRef?.kind, activeResourceRef?.name, selectedKind?.namespaced],
  );

  const activeLogsTarget = useMemo(
    () => (activeResourceRef ? `${activeResourceRef.kind}/${activeResourceRef.name}` : undefined),
    [activeResourceRef],
  );

  const activeLogsKey = useMemo(
    () =>
      state.activeContext && activeLogsTarget && activeLogsRef
        ? [
            state.activeContext,
            state.activeNamespace,
            activeLogsTarget,
            activeLogsRef.namespaced ? "ns" : "cluster",
            state.logsContainer ?? "",
            String(state.logsOptions.tail),
            state.logsOptions.since ?? "",
            state.logsOptions.previous ? "1" : "0",
          ].join(":")
        : undefined,
    [state.activeContext, state.activeNamespace, activeLogsRef, activeLogsTarget, state.logsContainer, state.logsOptions],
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

  const activeForwardKeys = useMemo(
    () => new Set(state.activePortForwards.map((f) => `${f.ref.kind.toLowerCase()}:${f.ref.name}`)),
    [state.activePortForwards],
  );

  const footerPalette = toneStyles("neutral");

  // ── Helpers ───────────────────────────────────────────────────────────────

  const stopPortForward = (id: string): void => {
    const child = portForwardProcessesRef.current.get(id);

    if (!child) {
      dispatch({ type: "removeActivePortForward", id });
      return;
    }

    child.kill("SIGINT");
  };

  const openPortForwardOverlay = (): void => {
    const portForwards = activeDetail?.portForwards ?? [];
    const firstInactive = portForwards.find(
      (pf) => !selectedResourcePortForwards.some((af) => af.remotePort === pf.remotePort),
    );
    setPortForwardLocalPort(String((firstInactive ?? portForwards[0])?.localPort ?? ""));
    setOverlayIndex(0);
    dispatch({ type: "setOverlay", overlay: "port-forward" });
  };

  const toast = useCallback((tone: import("../lib/k8s/k8s-contracts").NotificationTone, message: string): void => {
    const id = `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    dispatch({ type: "pushNotification", notification: { id, tone, message } });
    dispatch({ type: "setStatusMessage", message });
    const timer = setTimeout(() => {
      notificationTimersRef.current.delete(id);
      dispatch({ type: "dismissNotification", id });
    }, 2_500);
    notificationTimersRef.current.set(id, timer);
  }, []);

  const copyToClipboard = useCallback((text: string, label?: string): void => {
    let cmd: string;
    let args: string[];

    if (process.env.WAYLAND_DISPLAY) {
      cmd = "wl-copy";
      args = [];
    } else if (process.env.DISPLAY) {
      cmd = "xclip";
      args = ["-selection", "clipboard"];
    } else if (process.platform === "darwin") {
      cmd = "pbcopy";
      args = [];
    } else {
      dispatch({ type: "setStatusMessage", message: "Clipboard not available on this platform" });
      return;
    }

    const toastMessage = label ? `${label} copied to clipboard` : "Copied to clipboard";

    try {
      const child = spawn(cmd, args, { stdio: ["pipe", "ignore", "ignore"] });
      child.stdin?.write(text);
      child.stdin?.end();
      child.on("error", () => {
        dispatch({ type: "setStatusMessage", message: `Copy failed — is ${cmd} installed?` });
      });
      child.on("close", (code) => {
        if (code === 0) {
          toast("success", toastMessage);
        }
      });
    } catch {
      dispatch({ type: "setStatusMessage", message: `Copy failed — is ${cmd} installed?` });
    }
  }, [toast]);

  const toastError = useCallback((error: unknown): void => {
    toast("danger", loadError(error).message);
  }, [toast]);

  const handleToggleReveal = useCallback(
    (id: string): void => {
      // Find the line in the current detail
      const allLines = activeDetail?.summarySections.flatMap((s) => s.lines) ?? [];
      const line = allLines.find((l): l is ResourceDetailLine => typeof l !== "string" && l.id === id);

      // Toggle the visual reveal state
      dispatch({ type: "toggleRevealDetailLine", id });

      // If backed by a secret and not yet fetched, fetch the real value now
      if (line?.secretRef && !state.revealedSecretValues[id] && state.activeContext) {
        const context = state.activeContext;
        const namespace = state.activeNamespace;
        const { name, key } = line.secretRef;

        void (async () => {
          try {
            let value: string;

            if (key !== undefined) {
              value = await kubectl.getSecretValue({ context, namespace, name, key });
            } else {
              const allValues = await kubectl.getAllSecretValues({ context, namespace, name });
              value = Object.entries(allValues)
                .map(([k, v]) => `${k}=${v}`)
                .join("  ");
            }

            dispatch({ type: "setRevealedSecretValue", id, value });
          } catch (error: unknown) {
            toastError(error);
          }
        })();
      }
    },
    [activeDetail, state.revealedSecretValues, state.activeContext, state.activeNamespace, toastError],
  );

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
      dispatch({
        type: "setStatusMessage",
        message: `Port-forward failed for ${statusLine({ ref: options.target })}`,
      });
    });

    child.on("error", (error) => {
      portForwardProcessesRef.current.delete(id);
      dispatch({ type: "removeActivePortForward", id });
      toastError(error);
      dispatch({
        type: "setStatusMessage",
        message: `Port-forward failed for ${statusLine({ ref: options.target })}`,
      });
    });
  };

  // ── Effects ───────────────────────────────────────────────────────────────

  // Clamp visible selection to the filtered list when filter changes
  useEffect(() => {
    const nextSelection = nextVisibleResourceName({
      resources: filteredResources,
      selectedName: state.selectedResourceName,
    });

    if (nextSelection !== state.selectedResourceName) {
      dispatch({ type: "setSelectedResourceName", name: nextSelection });
    }
  }, [filteredResources, state.selectedResourceName]);

  // Exit filter mode when leaving the resources pane or opening an overlay
  useEffect(() => {
    if (state.activePane !== "resources" || state.overlay) {
      setFilterMode(false);
    }
  }, [state.activePane, state.overlay]);

  // Kill all port-forward processes and cancel notification timers on unmount
  useEffect(() => {
    return () => {
      for (const child of portForwardProcessesRef.current.values()) {
        child.kill("SIGINT");
      }
      portForwardProcessesRef.current.clear();
      for (const timer of notificationTimersRef.current.values()) {
        clearTimeout(timer);
      }
      notificationTimersRef.current.clear();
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

  // Bootstrap: check kubectl availability and load contexts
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

  // Load namespaces and resource kinds whenever the context changes or cluster poll ticks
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
  }, [
    state.activeContext,
    state.kubectlAvailable,
    clusterPollTick,
    manualRefreshNonce,
    state.activeNamespace,
    state.selectedKind,
  ]);

  // Load the resource list. Bug-fix: removed state.resources.length and state.selectedResourceName
  // from deps (they caused re-fetches on every load/cursor-move). Read via refs instead.
  useEffect(() => {
    const context = state.activeContext;

    if (!context || !selectedKind) {
      return;
    }

    const activeContext = context;
    const activeKind = selectedKind;
    const activeNamespace = state.activeNamespace;
    let cancelled = false;

    async function loadResources(): Promise<void> {
      if (resourcesLengthRef.current === 0) {
        dispatch({ type: "setResourcesStatus", status: "loading" });
      }

      try {
        const resources = await kubectl.listResources({
          context: activeContext,
          namespace: activeNamespace,
          resourceKind: activeKind,
        });

        if (cancelled) {
          return;
        }

        const preservedSelection = resources.find(
          (resource) => resource.ref.name === selectedResourceNameRef.current,
        )?.ref.name;

        dispatch({
          type: "setResources",
          resources,
          selectedResourceName: preservedSelection ?? resources[0]?.ref.name,
        });
        dispatch({ type: "setResourcesStatus", status: "ready" });
        dispatch({ type: "setError", error: undefined });
        dispatch({
          type: "setStatusMessage",
          message: `${activeContext} / ${activeNamespace} / ${activeKind.name}`,
        });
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
  }, [selectedKind, state.activeContext, state.activeNamespace, viewPollTick, manualRefreshNonce]);

  // Load detail for the selected resource. Bug-fix: removed state.selectedResourceDetail from deps
  // (it caused an infinite re-fetch loop). Read via ref instead.
  useEffect(() => {
    const context = state.activeContext;
    const selectedName = state.selectedResourceName;

    if (!context || !selectedName || !selectedKind) {
      return;
    }

    const activeContext = context;
    const activeKind = selectedKind;
    const activeName = selectedName;
    const activeNamespace = state.activeNamespace;
    let cancelled = false;

    async function loadDetail(): Promise<void> {
      const currentDetail = selectedResourceDetailRef.current;
      const isSameDetail =
        currentDetail?.ref.name === activeName &&
        currentDetail?.ref.kind === activeKind.name &&
        (currentDetail?.ref.namespace ?? "") === activeNamespace;

      if (!isSameDetail) {
        dispatch({ type: "setSelectedResourceDetailStatus", status: "loading" });
      }

      try {
        const detail = await kubectl.getResourceDetail({
          context: activeContext,
          namespace: activeNamespace,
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
  }, [selectedKind, state.activeContext, state.activeNamespace, state.selectedResourceName, viewPollTick, manualRefreshNonce]);

  // Load events for the active resource. Bug-fix: removed state.events.length from deps
  // (it caused re-fetches after every successful load). Read via ref instead.
  useEffect(() => {
    const context = state.activeContext;

    if (!context || !activeResourceRef || !selectedKind || state.inspectorTab !== "events") {
      return;
    }

    const activeContext = context;
    const activeResource = activeResourceRef;
    const activeKind = selectedKind;
    const activeNamespace = state.activeNamespace;
    let cancelled = false;

    async function loadEvents(): Promise<void> {
      if (eventsLengthRef.current === 0) {
        dispatch({ type: "setEventsStatus", status: "loading" });
      }

      try {
        const events = await kubectl.listResourceEvents({
          context: activeContext,
          namespace: activeNamespace,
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
  }, [activeResourceRef, selectedKind, state.activeContext, state.activeNamespace, state.inspectorTab, viewPollTick, manualRefreshNonce]);

  // Poll pod metrics when viewing pods (silent degradation on error)
  useEffect(() => {
    const context = state.activeContext;
    if (!context || state.selectedKind !== "pods") return;
    void kubectl
      .getPodMetrics({ context, namespace: state.activeNamespace })
      .then((metrics) => dispatch({ type: "setPodMetrics", metrics }))
      .catch(() => {/* metrics-server absent — silent degradation */});
  }, [state.activeContext, state.activeNamespace, state.selectedKind, metricsPollTick]);

  // Poll node metrics when viewing nodes (silent degradation on error)
  useEffect(() => {
    const context = state.activeContext;
    if (!context || state.selectedKind !== "nodes") return;
    void kubectl
      .getNodeMetrics({ context })
      .then((metrics) => dispatch({ type: "setNodeMetrics", metrics }))
      .catch(() => {/* metrics-server absent — silent degradation */});
  }, [state.activeContext, state.selectedKind, metricsPollTick]);

  // Stream logs when the logs overlay is open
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
        container: state.logsContainer,
        logOptions: state.logsOptions,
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
        scheduleFlush("error");
      });

      child.on("close", () => {
        if (cancelled) return;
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

  // ── Keyboard ──────────────────────────────────────────────────────────────
  useKeyboard((key) => {
    // Exit immediately on Ctrl+C — one press, no ambiguity
    if (key.ctrl && key.name === "c") {
      renderer.destroy();
      return;
    }

    if (key.name === "tab") {
      dispatch({ type: "cyclePane", direction: key.shift ? -1 : 1 });
      return;
    }

    if (filterMode && key.name === "escape") {
      setFilterMode(false);
      return;
    }

    // Port-forward overlay: ESC closes; Up/Down navigate port list; Enter starts; X stops
    if (state.overlay === "port-forward") {
      if (key.name === "escape") {
        dispatch({ type: "setOverlay", overlay: undefined });
        return;
      }
      const pfEntries = buildPortForwardEntries(activeDetail?.portForwards ?? [], selectedResourcePortForwards);
      if (key.name === "up" || key.name === "k") {
        const newIndex = Math.max(0, overlayIndex - 1);
        setOverlayIndex(newIndex);
        const entry = pfEntries[newIndex];
        if (entry && !entry.activeForward) {
          setPortForwardLocalPort(String(entry.suggestedLocalPort));
        }
        return;
      }
      if (key.name === "down" || key.name === "j") {
        const newIndex = Math.min(Math.max(0, pfEntries.length - 1), overlayIndex + 1);
        setOverlayIndex(newIndex);
        const entry = pfEntries[newIndex];
        if (entry && !entry.activeForward) {
          setPortForwardLocalPort(String(entry.suggestedLocalPort));
        }
        return;
      }
      const selectedEntry = pfEntries[overlayIndex];
      if (key.name === "x" && selectedEntry?.activeForward) {
        stopPortForward(selectedEntry.activeForward.id);
        return;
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
      return;
    }

    // Scale overlay: Enter confirms, everything else is swallowed
    if (state.overlay === "scale") {
      if (key.name === "return" && activeResourceRef && selectedKind && state.activeContext) {
        const replicas = Number.parseInt(scaleReplicasInput, 10);

        if (!Number.isNaN(replicas) && replicas >= 0) {
          const context = state.activeContext;
          const namespace = state.activeNamespace;
          const namespaced = selectedKind.namespaced;
          const target = activeResourceRef;

          dispatch({ type: "setStatusMessage", message: `Scaling ${statusLine({ ref: target })} to ${replicas}` });
          dispatch({ type: "setError", error: undefined });
          dispatch({ type: "setOverlay", overlay: undefined });

          void kubectl
            .scaleResource({ context, namespace, resourceRef: target, namespaced, replicas })
            .then(() => {
              dispatch({
                type: "setStatusMessage",
                message: `Scaled ${statusLine({ ref: target })} to ${replicas}`,
              });
              setManualRefreshNonce((current) => current + 1);
            })
            .catch((error: unknown) => {
              toastError(error);
              dispatch({
                type: "setStatusMessage",
                message: `Scale failed for ${statusLine({ ref: target })}`,
              });
            });
        }
      }
      return;
    }

    // Logs overlay: multi-level ESC, scroll, and option/search hotkeys
    // This block must come BEFORE the generic escape so multi-level ESC works correctly.
    if (state.overlay === "logs") {
      if (key.name === "escape") {
        if (logsInputMode !== undefined) {
          setLogsInputMode(undefined);
          setLogsInputValue("");
          return;
        }
        if (logsSearchMode) {
          setLogsSearchMode(false);
          setLogsSearchText("");
          return;
        }
        // Fall through to generic escape below, which closes the overlay
      } else {
        // All non-escape keys are handled then swallowed
        if (!logsInputMode && !logsSearchMode) {
          if (key.name === "up" || key.name === "k") {
            logsScrollRef.current?.scrollBy(-3);
          } else if (key.name === "down" || key.name === "j") {
            logsScrollRef.current?.scrollBy(3);
          } else if (key.name === "c") {
            const containers = activeDetail?.containers ?? [];
            if (containers.length > 1) {
              setOverlayIndex(0);
              dispatch({ type: "setOverlay", overlay: "container-picker" });
            }
          } else if (key.name === "p") {
            dispatch({ type: "setLogsOptions", options: { ...state.logsOptions, previous: !state.logsOptions.previous } });
          } else if (key.name === "t") {
            setLogsInputMode("tail");
            setLogsInputValue(String(state.logsOptions.tail));
          } else if (key.name === "s") {
            setLogsInputMode("since");
            setLogsInputValue(state.logsOptions.since ?? "");
          } else if (key.sequence === "/" || key.name === "slash") {
            setLogsSearchMode(true);
          } else if (key.name === "n" && !key.shift) {
            logsActionsRef.current?.nextMatch();
          } else if (key.shift && key.name === "n") {
            logsActionsRef.current?.prevMatch();
          }
        } else if (logsInputMode && key.name === "return") {
          if (logsInputMode === "tail") {
            const tail = Number.parseInt(logsInputValue, 10);
            if (!Number.isNaN(tail) && tail > 0) {
              dispatch({ type: "setLogsOptions", options: { ...state.logsOptions, tail } });
            }
          } else if (logsInputMode === "since") {
            dispatch({ type: "setLogsOptions", options: { ...state.logsOptions, since: logsInputValue || undefined } });
          }
          setLogsInputMode(undefined);
          setLogsInputValue("");
        } else if (logsSearchMode && key.name === "return") {
          setLogsSearchMode(false);
        }
        return;
      }
    }

    // Helm rollback overlay: Enter confirms, ESC closes
    if (state.overlay === "helm-rollback") {
      if (key.name === "return" && activeResourceRef && state.activeContext) {
        const context = state.activeContext;
        const namespace = state.activeNamespace;
        const name = activeResourceRef.name;
        const revisionStr = state.helmRollbackRevision.trim();
        const revision = revisionStr ? Number.parseInt(revisionStr, 10) : undefined;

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
          .catch(toastError);
      }
      if (key.name === "escape") {
        dispatch({ type: "setOverlay", overlay: undefined });
      }
      return;
    }

    if (key.name === "escape") {
      if (state.overlay) {
        dispatch({ type: "setOverlay", overlay: undefined });
      }
      return;
    }

    // Generic list-overlay navigation (cluster-switcher, namespace-switcher, container-picker)
    if (state.overlay) {
      const items: Array<unknown> =
        state.overlay === "cluster-switcher"
          ? state.contexts
          : state.overlay === "namespace-switcher"
            ? state.namespaces
            : state.overlay === "container-picker"
              ? (activeDetail?.containers ?? [])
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
        }
        return;
      }

      if (key.name === "return") {
        if (state.overlay === "container-picker") {
          const container = (activeDetail?.containers ?? [])[overlayIndex];
          if (container !== undefined) {
            dispatch({ type: "setLogsContainer", container });
          }
          dispatch({ type: "setOverlay", overlay: "logs" });
          return;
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
      }
      return;
    }

    // Filter mode input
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

    // Global hotkeys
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

    if (key.name === "r" && !key.shift) {
      dispatch({ type: "setStatusMessage", message: "Refreshing current view" });
      setManualRefreshNonce((current) => current + 1);
      return;
    }

    if (key.name === "s" && !key.shift) {
      dispatch({ type: "setInspectorTab", tab: "summary" });
      return;
    }

    if (key.name === "y") {
      // y when already on yaml tab → copy full YAML to clipboard
      if (state.inspectorTab === "yaml" && activeDetail?.yaml) {
        copyToClipboard(activeDetail.yaml, "YAML");
      } else {
        dispatch({ type: "setInspectorTab", tab: "yaml" });
      }
      return;
    }

    if (key.name === "v") {
      dispatch({ type: "setInspectorTab", tab: "events" });
      return;
    }

    if (key.name === "i") {
      dispatch({ type: "setInspectorTab", tab: "describe" });
      return;
    }

    // B → Helm rollback overlay (helmreleases only)
    if (key.name === "b" && activeResourceRef?.kind.toLowerCase() === "helmreleases" && state.activeContext) {
      dispatch({ type: "setHelmRollbackRevision", value: "" });
      dispatch({ type: "setOverlay", overlay: "helm-rollback" });
      return;
    }

    // U → Helm upgrade --reuse-values (helmreleases only)
    if (key.name === "u" && activeResourceRef?.kind.toLowerCase() === "helmreleases" && selectedKind && state.activeContext) {
      const chartName = activeDetail?.helmChart ?? "";
      if (!chartName) {
        dispatch({ type: "setStatusMessage", message: "Chart name unavailable — load the detail pane first" });
        return;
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
        toastError(err);
      });
      return;
    }

    if (key.name === "l") {
      if (activeResourceRef) {
        if (activeResourceRef.kind.toLowerCase() === "helmreleases") {
          dispatch({ type: "setStatusMessage", message: "Logs not supported for Helm releases" });
          return;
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
      return;
    }

    if (key.name === "f" && activeResourceRef && selectedKind && state.activeContext && ((activeDetail?.portForwards?.length ?? 0) > 0 || selectedResourcePortForwards.length > 0)) {
      openPortForwardOverlay();
      return;
    }

    if (key.name === "d" && selectedKind && state.activeContext && deleteTargets.length > 0) {
      dispatch({ type: "setOverlay", overlay: "delete-confirm" });
      return;
    }

    if (state.activePane === "resources" && !filterMode && key.name === "space" && visibleSelectedResourceName) {
      dispatch({ type: "toggleSelectedResource", name: visibleSelectedResourceName });
      return;
    }

    if (key.name === "x" && activeResourceRef && selectedKind && state.activeContext) {
      if (activeResourceRef.kind.toLowerCase() === "helmreleases") {
        dispatch({ type: "setStatusMessage", message: "Shell not supported for Helm releases" });
        return;
      }
      dispatch({ type: "setStatusMessage", message: `Opening shell in ${statusLine({ ref: activeResourceRef })}` });
      dispatch({ type: "setError", error: undefined });
      renderer.suspend();

      const context = state.activeContext;
      const namespace = state.activeNamespace;
      const namespaced = selectedKind.namespaced;
      const target = activeResourceRef;

      const child = kubectl.startShell({ context, namespace, resourceRef: target, namespaced });
      child.on("close", () => {
        renderer.resume();
        dispatch({ type: "setError", error: undefined });
        dispatch({ type: "setStatusMessage", message: `Returned from shell in ${statusLine({ ref: target })}` });
        setManualRefreshNonce((current) => current + 1);
      });
      child.on("error", (error) => {
        renderer.resume();
        toastError(error);
        dispatch({ type: "setStatusMessage", message: `Shell failed for ${statusLine({ ref: target })}` });
      });
      return;
    }

    // E → edit resource (kubectl edit) or edit helm values ($EDITOR + helm upgrade)
    if (key.name === "e" && !key.shift && activeResourceRef && selectedKind && state.activeContext) {
      const context = state.activeContext;
      const namespace = state.activeNamespace;
      const namespaced = selectedKind.namespaced;
      const target = activeResourceRef;
      const isHelm = target.kind.toLowerCase() === "helmreleases";

      if (isHelm) {
        const chartName = activeDetail?.helmChart ?? "";
        const values = activeDetail?.yaml ?? "";
        const tmpPath = `/tmp/openk8s-${target.name}-${Date.now()}.yaml`;
        const cleanupTmp = (): void => { try { unlinkSync(tmpPath); } catch { /* ignore */ } };

        if (!chartName) {
          dispatch({ type: "setStatusMessage", message: "Chart name unavailable — load the detail pane first" });
          return;
        }

        try {
          writeFileSync(tmpPath, values, "utf8");
        } catch (err) {
          toastError(err);
          return;
        }

        dispatch({ type: "setStatusMessage", message: `Editing values for ${target.name}` });
        dispatch({ type: "setError", error: undefined });
        renderer.suspend();

        const editor = process.env.EDITOR ?? process.env.VISUAL ?? "vi";
        const editorChild = spawn(editor, [tmpPath], { env: process.env, stdio: "inherit" });

        editorChild.on("close", (code) => {
          if (code === 0) {
            kubectl
              .helmUpgradeValues({ context, namespace, name: target.name, chart: chartName, valuesFile: tmpPath })
              .then(() => {
                renderer.resume();
                toast("success", `${target.name} upgraded`);
                setManualRefreshNonce((current) => current + 1);
              })
              .catch((err: unknown) => {
                renderer.resume();
                toastError(err);
              })
              .finally(cleanupTmp);
          } else {
            renderer.resume();
            dispatch({ type: "setStatusMessage", message: "Edit cancelled" });
            cleanupTmp();
          }
        });

        editorChild.on("error", (err) => {
          renderer.resume();
          toastError(err);
          cleanupTmp();
        });
      } else {
        dispatch({ type: "setStatusMessage", message: `Editing ${statusLine({ ref: target })}` });
        dispatch({ type: "setError", error: undefined });
        renderer.suspend();

        const editChild = kubectl.editResource({ context, namespace, resourceRef: target, namespaced });

        editChild.on("close", (code) => {
          renderer.resume();
          if (code === 0) {
            dispatch({ type: "setStatusMessage", message: `Saved ${statusLine({ ref: target })}` });
            setManualRefreshNonce((current) => current + 1);
          } else if (code !== null) {
            dispatch({ type: "setStatusMessage", message: `Edit cancelled for ${statusLine({ ref: target })}` });
          }
        });

        editChild.on("error", (err) => {
          renderer.resume();
          toastError(err);
          dispatch({ type: "setStatusMessage", message: `Edit failed for ${statusLine({ ref: target })}` });
        });
      }
      return;
    }

    // Shift+S → scale dialog
    if (key.shift && key.name === "s" && activeResourceRef && selectedKind && state.activeContext && kubectl.canScale(activeResourceRef)) {
      setScaleReplicasInput(activeDetail?.replicas !== undefined ? String(activeDetail.replicas) : "");
      dispatch({ type: "setOverlay", overlay: "scale" });
      return;
    }

    // Shift+R → rollout restart (direct, no overlay); always captured to provide feedback
    if (key.shift && key.name === "r") {
      if (activeResourceRef && selectedKind && state.activeContext && kubectl.canRolloutRestart(activeResourceRef)) {
        const context = state.activeContext;
        const namespace = state.activeNamespace;
        const namespaced = selectedKind.namespaced;
        const target = activeResourceRef;

        dispatch({ type: "setStatusMessage", message: `Restarting ${statusLine({ ref: target })}` });
        dispatch({ type: "setError", error: undefined });

        void kubectl
          .rolloutRestart({ context, namespace, resourceRef: target, namespaced })
          .then(() => {
            dispatch({ type: "setStatusMessage", message: `Restarted ${statusLine({ ref: target })}` });
            setManualRefreshNonce((current) => current + 1);
          })
          .catch((error: unknown) => {
            toastError(error);
            dispatch({
              type: "setStatusMessage",
              message: `Rollout restart failed for ${statusLine({ ref: target })}`,
            });
          });
      } else {
        dispatch({ type: "setStatusMessage", message: "Rollout restart not supported for this resource" });
      }
      return;
    }

    // Pane navigation
    if (state.activePane === "clusters") {
      const currentIndex = Math.max(0, state.resourceKinds.findIndex((kind) => kind.name === state.selectedKind));

      if ((key.name === "up" || key.name === "k") && currentIndex > 0) {
        const nextKind = state.resourceKinds[currentIndex - 1];
        if (nextKind) {
          dispatch({ type: "setSelectedKind", kind: nextKind.name });
        }
        return;
      }

      if ((key.name === "down" || key.name === "j") && currentIndex < state.resourceKinds.length - 1) {
        const nextKind = state.resourceKinds[currentIndex + 1];
        if (nextKind) {
          dispatch({ type: "setSelectedKind", kind: nextKind.name });
        }
        return;
      }

      if (key.name === "right") {
        dispatch({ type: "setActivePane", pane: "resources" });
        return;
      }
    }

    if (state.activePane === "resources") {
      const currentIndex = Math.max(
        0,
        filteredResources.findIndex((resource) => resource.ref.name === visibleSelectedResourceName),
      );

      if ((key.name === "up" || key.name === "k") && currentIndex > 0) {
        const nextResource = filteredResources[currentIndex - 1];
        if (nextResource) {
          dispatch({ type: "setSelectedResourceName", name: nextResource.ref.name });
        }
        return;
      }

      if ((key.name === "down" || key.name === "j") && currentIndex < filteredResources.length - 1) {
        const nextResource = filteredResources[currentIndex + 1];
        if (nextResource) {
          dispatch({ type: "setSelectedResourceName", name: nextResource.ref.name });
        }
        return;
      }

      if (key.name === "left" || key.name === "h") {
        dispatch({ type: "setActivePane", pane: "clusters" });
        return;
      }

      if (key.name === "right") {
        dispatch({ type: "setActivePane", pane: "inspector" });
        return;
      }
    }

    if (state.activePane === "inspector") {
      // left/right (and h) navigate between tabs; left on first tab → back to resources pane
      if (key.name === "left" || key.name === "h") {
        const currentIndex = INSPECTOR_TABS.findIndex((tab) => tab.id === state.inspectorTab);
        if (currentIndex > 0) {
          const prevTab = INSPECTOR_TABS[currentIndex - 1];
          if (prevTab) dispatch({ type: "setInspectorTab", tab: prevTab.id });
        } else {
          dispatch({ type: "setActivePane", pane: "resources" });
        }
        return;
      }

      if (key.name === "right") {
        const currentIndex = INSPECTOR_TABS.findIndex((tab) => tab.id === state.inspectorTab);
        const nextTab = INSPECTOR_TABS[currentIndex + 1];
        if (nextTab) {
          dispatch({ type: "setInspectorTab", tab: nextTab.id });
        }
        return;
      }
      // up/down are NOT intercepted here — they fall through to the focused scrollbox
    }
  });

  // ── Derived overlay data ───────────────────────────────────────────────────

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
        : state.overlay === "container-picker"
          ? (activeDetail?.containers ?? []).map((name) => ({
              name,
              description: name === state.logsContainer ? "currently selected" : "container",
            }))
          : [];

  // ── Footer hints (context-aware) ─────────────────────────────────────────

  const footerHints = useMemo((): [string, string][] => {
    // Filter mode: only show filter-specific controls
    if (filterMode) {
      return [
        [GLYPHS.enter, "confirm"],
        [GLYPHS.esc, "cancel"],
        ["^U", "clear"],
      ];
    }

    const isHelm = activeResourceRef?.kind.toLowerCase() === "helmreleases";
    const hasResource = Boolean(activeResourceRef);
    const hasPortForwards =
      (activeDetail?.portForwards?.length ?? 0) > 0 || selectedResourcePortForwards.length > 0;

    // Clusters pane: kind-list navigation only
    if (state.activePane === "clusters") {
      return [
        [GLYPHS.tab, "panes"],
        ["↑↓", "kinds"],
        ["R", "refresh"],
      ];
    }

    // Inspector pane: navigation back, refresh
    if (state.activePane === "inspector") {
      return [
        [GLYPHS.tab, "panes"],
        ["←", "back"],
        ["R", "refresh"],
      ];
    }

    // Resources pane — base hints always present
    const hints: [string, string][] = [
      [GLYPHS.tab, "panes"],
      ["↑↓", "navigate"],
      ["/", "filter"],
      ["R", "refresh"],
    ];

    if (!hasResource) return hints;

    if (isHelm) {
      hints.push(
        ["E", "edit values"],
        ...(deleteTargets.length > 0 ? [["D", "delete"] as [string, string]] : []),
        ["B", "rollback"],
        ["U", "upgrade"],
      );
    } else {
      hints.push(["L", "logs"], ["E", "edit"], ["X", "shell"]);
      if (hasPortForwards) hints.push(["F", "forward"]);
      if (deleteTargets.length > 0) hints.push(["D", "delete"]);
      if (activeResourceRef && kubectl.canScale(activeResourceRef)) hints.push(["⇧S", "scale"]);
      if (activeResourceRef && kubectl.canRolloutRestart(activeResourceRef)) hints.push(["⇧R", "restart"]);
    }

    return hints;
  }, [
    filterMode,
    state.activePane,
    activeResourceRef,
    activeDetail,
    selectedResourcePortForwards,
    deleteTargets,
  ]);

  // Split footerHints across two rows so hints never overflow.
  // Row 1: hints that fit alongside the status message.
  // Row 2: remaining hints get the full inner width.
  // Each badge: key.length + label.length + 3 chars; columnGap: 2 between items.
  const { footerHintsRow1, footerHintsRow2 } = useMemo(() => {
    const innerWidth = dims.width - 4; // 2 border + 2 padding
    const statusLen = state.statusMessage.length;
    const avail1 = Math.max(0, innerWidth - statusLen - 2); // row 1: after status + gap
    const avail2 = innerWidth;                               // row 2: full width
    const row1: [string, string][] = [];
    const row2: [string, string][] = [];
    let used1 = 0;
    let used2 = 0;
    for (const [key, label] of footerHints) {
      const w = key.length + label.length + 3;
      const gap1 = row1.length === 0 ? 0 : 2;
      const gap2 = row2.length === 0 ? 0 : 2;
      if (used1 + gap1 + w <= avail1) {
        used1 += gap1 + w;
        row1.push([key, label]);
      } else if (used2 + gap2 + w <= avail2) {
        used2 += gap2 + w;
        row2.push([key, label]);
      }
      // else drop — can't fit either row
    }
    return { footerHintsRow1: row1, footerHintsRow2: row2 };
  }, [footerHints, dims.width, state.statusMessage]);

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <box style={{ flexDirection: "column", flexGrow: 1, backgroundColor: SURFACE }}>
      {/* Header bar */}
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
          justifyContent: "center",
          alignItems: "center",
          flexDirection: "row",
        }}
      >
        <text fg={TEXT_SUBTLE} attributes={TextAttributes.DIM}>
          {state.statusMessage}
        </text>
      </box>

      {/* Footer bar — status + hotkeys across two rows */}
      <box
        style={{
          height: 4,
          border: true,
          borderColor: footerPalette.border,
          borderStyle: "rounded",
          backgroundColor: footerPalette.bg,
          paddingLeft: 1,
          paddingRight: 1,
          flexDirection: "column",
        }}
      >
        {/* Row 1: status message left, first set of hints right */}
        <box style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", flexGrow: 1 }}>
          <text fg={footerPalette.fg} attributes={TextAttributes.DIM}>
            {state.statusMessage}
          </text>
          <box style={{ flexDirection: "row", columnGap: 2 }}>
            {footerHintsRow1.map(([key, label]) => (
              <text key={`${key}:${label}`} fg={TEXT_SUBTLE} attributes={TEXT_MUTED}>
                {"["}
                <span fg={KEY_HINT}>{key}</span>
                {`] ${label}`}
              </text>
            ))}
          </box>
        </box>
        {/* Row 2: overflow hints, right-aligned */}
        <box style={{ flexDirection: "row", justifyContent: "flex-end", alignItems: "center", flexGrow: 1 }}>
          <box style={{ flexDirection: "row", columnGap: 2 }}>
            {footerHintsRow2.map(([key, label]) => (
              <text key={`${key}:${label}`} fg={TEXT_SUBTLE} attributes={TEXT_MUTED}>
                {"["}
                <span fg={KEY_HINT}>{key}</span>
                {`] ${label}`}
              </text>
            ))}
          </box>
        </box>
      </box>

      {/* Main content area */}
      <box style={{ flexGrow: 1, flexDirection: "row", columnGap: 1, padding: 1, backgroundColor: SURFACE }}>
        {/* Navigation pane */}
        <box
          title={PANE_TITLES.clusters}
          onMouseDown={() => dispatch({ type: "setActivePane", pane: "clusters" })}
          style={{
            width: 34,
            border: true,
            borderColor: paneBorder(state.activePane === "clusters"),
            borderStyle: "rounded",
            backgroundColor: NAV_SURFACE,
            flexDirection: "column",
            padding: 1,
          }}
        >
          <text fg={TEXT_PRIMARY}>
            <span fg={KEY_HINT}>{GLYPHS.cluster}</span>
            {` ${state.activeContext ?? "none"}`}
          </text>
          <text fg={TEXT_SUBTLE} attributes={TEXT_MUTED}>
            <span fg={KEY_HINT}>{GLYPHS.ns}</span>
            {` ${state.activeNamespace}`}
          </text>
          <KindRows
            resourceKinds={state.resourceKinds}
            selectedKind={state.selectedKind}
            onActivate={() => dispatch({ type: "setActivePane", pane: "clusters" })}
            onSelect={(kind) => dispatch({ type: "setSelectedKind", kind })}
          />
          <text fg={TEXT_SUBTLE} attributes={TEXT_MUTED}>
            {"["}
            <span fg={KEY_HINT}>C</span>
            {"] cluster  ["}
            <span fg={KEY_HINT}>N</span>
            {"] namespace"}
          </text>
        </box>

        {/* Resources pane */}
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
          <box
            onMouseDown={() => {
              dispatch({ type: "setActivePane", pane: "resources" });
              setFilterMode(true);
            }}
            style={{
              border: true,
              borderColor: filterMode || state.activePane === "resources" ? PANEL_BORDER_ACTIVE : PANEL_BORDER,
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
            <text fg={TEXT_SUBTLE} attributes={TextAttributes.DIM}>
              Filter:
            </text>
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
            activeForwardKeys={activeForwardKeys}
            podMetrics={state.podMetrics}
            nodeMetrics={state.nodeMetrics}
            onActivate={() => dispatch({ type: "setActivePane", pane: "resources" })}
            onSelect={(name) => dispatch({ type: "setSelectedResourceName", name })}
            onToggleSelected={(name) => dispatch({ type: "toggleSelectedResource", name })}
          />
        </box>

        {/* Inspector pane — hidden when terminal is too narrow */}
        {dims.width >= 110 && (
        <box
          title={PANE_TITLES.inspector}
          onMouseDown={() => dispatch({ type: "setActivePane", pane: "inspector" })}
          style={{
            width: 52,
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
            revealedSecretValues={state.revealedSecretValues}
            onToggleReveal={handleToggleReveal}
            onCopyText={copyToClipboard}
          />
        </box>
        )}
      </box>

      <PortForwardsTray forwards={state.activePortForwards} onStop={stopPortForward} />

      <NotificationTray
        notifications={state.notifications}
        onDismiss={(id) => {
          const timer = notificationTimersRef.current.get(id);
          if (timer) {
            clearTimeout(timer);
            notificationTimersRef.current.delete(id);
          }
          dispatch({ type: "dismissNotification", id });
        }}
      />

      {/* Overlays */}
      {state.overlay ? (
        state.overlay === "delete-confirm" ? (
          <DeleteConfirmOverlay targets={deleteTargets.map((resource) => resource.ref)} />
        ) : state.overlay === "logs" ? (
          <LogsDialog
            target={state.logsTarget}
            logsText={state.logsText}
            status={state.logsStatus}
            scrollRef={logsScrollRef}
            logsOptions={state.logsOptions}
            logsContainer={state.logsContainer}
            containers={activeDetail?.containers}
            inputMode={logsInputMode}
            inputValue={logsInputValue}
            onOptionInputChange={setLogsInputValue}
            searchMode={logsSearchMode}
            searchText={logsSearchText}
            onSearchChange={setLogsSearchText}
            actionsRef={logsActionsRef}
          />
        ) : state.overlay === "port-forward" && activeResourceRef ? (
          <PortForwardOverlay
            target={statusLine({ ref: activeResourceRef })}
            entries={buildPortForwardEntries(activeDetail?.portForwards ?? [], selectedResourcePortForwards)}
            selectedIndex={overlayIndex}
            localPortValue={portForwardLocalPort}
            onChange={setPortForwardLocalPort}
          />
        ) : state.overlay === "scale" && activeResourceRef ? (
          <ScaleDialog
            target={statusLine({ ref: activeResourceRef })}
            currentReplicas={activeDetail?.replicas}
            replicasValue={scaleReplicasInput}
            onChange={setScaleReplicasInput}
          />
        ) : state.overlay === "helm-rollback" && activeResourceRef ? (
          <HelmRollbackOverlay
            releaseName={activeResourceRef.name}
            revisionValue={state.helmRollbackRevision}
            onChange={(value) => dispatch({ type: "setHelmRollbackRevision", value })}
          />
        ) : (
          <SelectOverlay
            title={OVERLAY_TITLES[state.overlay]}
            items={overlayItems}
            selectedIndex={overlayIndex}
            onChange={setOverlayIndex}
          />
        )
      ) : undefined}
    </box>
  );
}
