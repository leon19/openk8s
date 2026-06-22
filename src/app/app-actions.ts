import type {
  ActivePortForward,
  AppError,
  AppState,
  EventItem,
  LoadStatus,
  LogOptions,
  Notification,
  OverlayId,
  PaneId,
  ResourceDetail,
  ResourceKind,
  ResourceListItem,
} from "../lib/k8s/types";

export interface SetActivePaneAction {
  type: "setActivePane";
  pane: PaneId;
}

export interface CyclePaneAction {
  type: "cyclePane";
  direction: 1 | -1;
}

export interface SetOverlayAction {
  type: "setOverlay";
  overlay?: OverlayId | undefined;
}

export interface SetInspectorTabAction {
  type: "setInspectorTab";
  tab: AppState["inspectorTab"];
}

export interface SetKubectlAvailableAction {
  type: "setKubectlAvailable";
  available: boolean;
}

export interface SetStatusMessageAction {
  type: "setStatusMessage";
  message: string;
}

export interface SetErrorAction {
  type: "setError";
  error?: AppError | undefined;
}

export interface SetContextsStatusAction {
  type: "setContextsStatus";
  status: LoadStatus;
}

export interface SetContextsAction {
  type: "setContexts";
  contexts: AppState["contexts"];
  activeContext?: string | undefined;
}

export interface SetActiveContextAction {
  type: "setActiveContext";
  activeContext?: string | undefined;
}

export interface SetNamespacesStatusAction {
  type: "setNamespacesStatus";
  status: LoadStatus;
}

export interface SetNamespacesAction {
  type: "setNamespaces";
  namespaces: AppState["namespaces"];
  activeNamespace: string;
}

export interface SetActiveNamespaceAction {
  type: "setActiveNamespace";
  namespace: string;
}

export interface SetResourceKindsStatusAction {
  type: "setResourceKindsStatus";
  status: LoadStatus;
}

export interface SetResourceKindsAction {
  type: "setResourceKinds";
  resourceKinds: ResourceKind[];
  selectedKind: string;
}

export interface SetSelectedKindAction {
  type: "setSelectedKind";
  kind: string;
}

export interface SetResourcesStatusAction {
  type: "setResourcesStatus";
  status: LoadStatus;
}

export interface SetResourcesAction {
  type: "setResources";
  resources: ResourceListItem[];
  selectedResourceName?: string | undefined;
}

export interface ToggleSelectedResourceAction {
  type: "toggleSelectedResource";
  name: string;
}

export interface ClearSelectedResourcesAction {
  type: "clearSelectedResources";
}

export interface SetResourceFilterAction {
  type: "setResourceFilter";
  value: string;
}

export interface SetSelectedResourceNameAction {
  type: "setSelectedResourceName";
  name?: string | undefined;
}

export interface SetSelectedResourceDetailStatusAction {
  type: "setSelectedResourceDetailStatus";
  status: LoadStatus;
}

export interface SetSelectedResourceDetailAction {
  type: "setSelectedResourceDetail";
  detail?: ResourceDetail | undefined;
}

export interface SetEventsStatusAction {
  type: "setEventsStatus";
  status: LoadStatus;
}

export interface SetEventsAction {
  type: "setEvents";
  events: EventItem[];
}

export interface ToggleRevealDetailLineAction {
  type: "toggleRevealDetailLine";
  id: string;
}

export interface AddActivePortForwardAction {
  type: "addActivePortForward";
  forward: ActivePortForward;
}

export interface UpdateActivePortForwardAction {
  type: "updateActivePortForward";
  id: string;
  patch: Partial<ActivePortForward>;
}

export interface RemoveActivePortForwardAction {
  type: "removeActivePortForward";
  id: string;
}

export interface ClearTransientViewsAction {
  type: "clearTransientViews";
}

export interface SetLogsDataAction {
  type: "setLogsData";
  logsTarget?: string | undefined;
  logsText: string;
  logsStatus: LoadStatus;
}

export interface SetLogsContainerAction {
  type: "setLogsContainer";
  container?: string | undefined;
}

export interface SetLogsOptionsAction {
  type: "setLogsOptions";
  options: LogOptions;
}

export interface PushNotificationAction {
  type: "pushNotification";
  notification: Notification;
}

export interface DismissNotificationAction {
  type: "dismissNotification";
  id: string;
}

export interface ClearNotificationHistoryAction {
  type: "clearNotificationHistory";
}

export interface SetRevealedSecretValueAction {
  type: "setRevealedSecretValue";
  id: string;
  value: string;
}

export interface SetPodMetricsAction {
  type: "setPodMetrics";
  metrics: AppState["podMetrics"];
}

export interface SetNodeMetricsAction {
  type: "setNodeMetrics";
  metrics: AppState["nodeMetrics"];
}

export interface SetHelmRollbackRevisionAction {
  type: "setHelmRollbackRevision";
  value: string;
}

export type AppAction =
  | SetActivePaneAction
  | CyclePaneAction
  | SetOverlayAction
  | SetInspectorTabAction
  | SetKubectlAvailableAction
  | SetStatusMessageAction
  | SetErrorAction
  | SetContextsStatusAction
  | SetContextsAction
  | SetActiveContextAction
  | SetNamespacesStatusAction
  | SetNamespacesAction
  | SetActiveNamespaceAction
  | SetResourceKindsStatusAction
  | SetResourceKindsAction
  | SetSelectedKindAction
  | SetResourcesStatusAction
  | SetResourcesAction
  | ToggleSelectedResourceAction
  | ClearSelectedResourcesAction
  | SetResourceFilterAction
  | SetSelectedResourceNameAction
  | SetSelectedResourceDetailStatusAction
  | SetSelectedResourceDetailAction
  | SetEventsStatusAction
  | SetEventsAction
  | ToggleRevealDetailLineAction
  | AddActivePortForwardAction
  | UpdateActivePortForwardAction
  | RemoveActivePortForwardAction
  | ClearTransientViewsAction
  | SetLogsDataAction
  | SetLogsContainerAction
  | SetLogsOptionsAction
  | PushNotificationAction
  | DismissNotificationAction
  | ClearNotificationHistoryAction
  | SetRevealedSecretValueAction
  | SetPodMetricsAction
  | SetNodeMetricsAction
  | SetHelmRollbackRevisionAction;
