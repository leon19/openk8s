import type { AppAction } from "./app-actions";
import type { AppState, Notification, PaneId } from "../lib/k8s/types";
import { NOTIFICATION_HISTORY_LIMIT } from "./constants";

export { type AppAction } from "./app-actions";

export const DEFAULT_NAMESPACE = "default";

export const initialState: AppState = {
  activePane: "resources",
  overlay: undefined,
  inspectorTab: "summary",
  kubectlAvailable: true,
  statusMessage: "Starting workspace",
  error: undefined,
  contexts: [],
  contextsStatus: "idle",
  activeContext: undefined,
  namespaces: [],
  namespacesStatus: "idle",
  activeNamespace: DEFAULT_NAMESPACE,
  resourceKinds: [],
  resourceKindsStatus: "idle",
  selectedKind: "pods",
  resources: [],
  resourcesStatus: "idle",
  resourceFilter: "",
  selectedResourceName: undefined,
  selectedResourceNames: [],
  selectedResourceDetail: undefined,
  selectedResourceDetailStatus: "idle",
  events: [],
  eventsStatus: "idle",
  logsTarget: undefined,
  logsText: "",
  logsStatus: "idle",
  logsContainer: undefined,
  logsOptions: { tail: 120, previous: false },
  revealedDetailLineIds: [],
  revealedSecretValues: {},
  activePortForwards: [],
  notifications: [],
  notificationHistory: [],
  podMetrics: {},
  nodeMetrics: {},
  helmRollbackRevision: "",
};

const PANE_ORDER: PaneId[] = ["clusters", "resources", "inspector"];

export function reducer(state: AppState, action: AppAction): AppState {
  switch (action.type) {
    case "setActivePane":
      return { ...state, activePane: action.pane };
    case "cyclePane": {
      const currentIndex = PANE_ORDER.indexOf(state.activePane);
      const nextIndex = (currentIndex + action.direction + PANE_ORDER.length) % PANE_ORDER.length;
      return { ...state, activePane: PANE_ORDER[nextIndex] ?? state.activePane };
    }
    case "setOverlay":
      return { ...state, overlay: action.overlay };
    case "setInspectorTab":
      return { ...state, inspectorTab: action.tab };
    case "setKubectlAvailable":
      return { ...state, kubectlAvailable: action.available };
    case "setStatusMessage":
      return { ...state, statusMessage: action.message };
    case "setError":
      return { ...state, error: action.error };
    case "setContextsStatus":
      return { ...state, contextsStatus: action.status };
    case "setContexts":
      return {
        ...state,
        contexts: action.contexts,
        activeContext: action.activeContext,
      };
    case "setActiveContext":
      return { ...state, activeContext: action.activeContext };
    case "setNamespacesStatus":
      return { ...state, namespacesStatus: action.status };
    case "setNamespaces":
      return {
        ...state,
        namespaces: action.namespaces,
        activeNamespace: action.activeNamespace,
      };
    case "setActiveNamespace":
      return { ...state, activeNamespace: action.namespace };
    case "setResourceKindsStatus":
      return { ...state, resourceKindsStatus: action.status };
    case "setResourceKinds":
      return {
        ...state,
        resourceKinds: action.resourceKinds,
        selectedKind: action.selectedKind,
      };
    case "setSelectedKind":
      return {
        ...state,
        selectedKind: action.kind,
        resourceFilter: "",
        selectedResourceNames: [],
        resources: [],
        resourcesStatus: "loading",
        selectedResourceDetail: undefined,
        selectedResourceDetailStatus: "idle",
        events: [],
        eventsStatus: "idle",
      };
    case "setResourcesStatus":
      return { ...state, resourcesStatus: action.status };
    case "setResources":
      return {
        ...state,
        resources: action.resources,
        selectedResourceName: action.selectedResourceName,
        selectedResourceNames: state.selectedResourceNames.filter((name) => action.resources.some((resource) => resource.ref.name === name)),
      };
    case "toggleSelectedResource":
      return {
        ...state,
        selectedResourceNames: state.selectedResourceNames.includes(action.name)
          ? state.selectedResourceNames.filter((name) => name !== action.name)
          : [...state.selectedResourceNames, action.name],
      };
    case "clearSelectedResources":
      return { ...state, selectedResourceNames: [] };
    case "setResourceFilter":
      return { ...state, resourceFilter: action.value };
    case "setSelectedResourceName":
      return { ...state, selectedResourceName: action.name };
    case "setSelectedResourceDetailStatus":
      return { ...state, selectedResourceDetailStatus: action.status };
    case "setSelectedResourceDetail":
      return { ...state, selectedResourceDetail: action.detail };
    case "setEventsStatus":
      return { ...state, eventsStatus: action.status };
    case "setEvents":
      return { ...state, events: action.events };
    case "toggleRevealDetailLine":
      return {
        ...state,
        revealedDetailLineIds: state.revealedDetailLineIds.includes(action.id)
          ? state.revealedDetailLineIds.filter((id) => id !== action.id)
          : [...state.revealedDetailLineIds, action.id],
      };
    case "addActivePortForward":
      return {
        ...state,
        activePortForwards: [...state.activePortForwards, action.forward],
      };
    case "updateActivePortForward":
      return {
        ...state,
        activePortForwards: state.activePortForwards.map((forward) =>
          forward.id === action.id ? { ...forward, ...action.patch } : forward,
        ),
      };
    case "removeActivePortForward":
      return {
        ...state,
        activePortForwards: state.activePortForwards.filter((forward) => forward.id !== action.id),
      };
    case "clearTransientViews":
      return {
        ...state,
        events: [],
        eventsStatus: "idle",
        logsTarget: undefined,
        logsText: "",
        logsStatus: "idle",
        logsContainer: undefined,
        revealedDetailLineIds: [],
        revealedSecretValues: {},
        selectedResourceNames: [],
      };
    case "setLogsData":
      return {
        ...state,
        logsTarget: action.logsTarget,
        logsText: action.logsText,
        logsStatus: action.logsStatus,
      };
    case "setLogsContainer":
      return { ...state, logsContainer: action.container };
    case "setLogsOptions":
      return { ...state, logsOptions: action.options };
    case "pushNotification":
      return {
        ...state,
        notifications: [...state.notifications, action.notification],
      };
    case "dismissNotification": {
      const dismissed = state.notifications.find((n) => n.id === action.id);
      if (!dismissed) return state;
      const history = [dismissed, ...state.notificationHistory].slice(0, NOTIFICATION_HISTORY_LIMIT);
      return {
        ...state,
        notifications: state.notifications.filter((n) => n.id !== action.id),
        notificationHistory: history,
      };
    }
    case "clearNotificationHistory":
      return { ...state, notificationHistory: [] };
    case "setRevealedSecretValue":
      return {
        ...state,
        revealedSecretValues: {
          ...state.revealedSecretValues,
          [action.id]: action.value,
        },
      };
    case "setPodMetrics":
      return { ...state, podMetrics: action.metrics };
    case "setNodeMetrics":
      return { ...state, nodeMetrics: action.metrics };
    case "setHelmRollbackRevision":
      return { ...state, helmRollbackRevision: action.value };
    default:
      return state;
  }
}
