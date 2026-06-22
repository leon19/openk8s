export type PaneId = "clusters" | "resources" | "inspector";

export type OverlayId = "cluster-switcher" | "namespace-switcher" | "delete-confirm" | "port-forward" | "port-forward-list" | "logs" | "scale" | "container-picker" | "helm-rollback" | "notification-history" | "help";

export type InspectorTab = "summary" | "yaml" | "events" | "describe";

export type LoadStatus = "idle" | "loading" | "ready" | "error";

export type PortForwardStatus = "starting" | "ready";

export interface LogOptions {
  tail: number;
  since?: string | undefined;
  previous: boolean;
}

export interface ClusterContext {
  name: string;
  isCurrent: boolean;
}

export interface NamespaceItem {
  name: string;
}

export interface ResourceKind {
  name: string;
  namespaced: boolean;
  group?: string | undefined;
  shortNames: string[];
}

export interface ResourceRef {
  kind: string;
  name: string;
  namespace?: string | undefined;
}

export interface ResourceListItem {
  ref: ResourceRef;
  status: string;
  age: string;
  summary: string;
}

export interface ResourcePortForward {
  localPort: number;
  remotePort: number;
}

export interface ResourceDetailLine {
  id: string;
  text: string;
  /** The actual value shown when the user reveals a concealed line (e.g. a secret reference). */
  revealedText?: string | undefined;
  revealable?: boolean | undefined;
  /**
   * Present when this line is backed by a Kubernetes Secret.
   * key is set for a specific key ref; omitted for envFrom (all keys).
   */
  secretRef?: { name: string; key?: string | undefined } | undefined;
}

export interface ResourceDetailSection {
  title: string;
  lines: Array<string | ResourceDetailLine>;
}

export interface ResourceDetail {
  ref: ResourceRef;
  summaryLines: string[];
  summarySections: ResourceDetailSection[];
  yaml: string;
  describe?: string | undefined;
  replicas?: number | undefined;
  portForwards?: ResourcePortForward[] | undefined;
  containers?: string[] | undefined;
  helmChart?: string | undefined;
}

export interface EventItem {
  type: string;
  reason: string;
  message: string;
  age: string;
  source: string;
}

export interface ActivePortForward {
  id: string;
  context: string;
  namespace: string;
  namespaced: boolean;
  ref: ResourceRef;
  localPort: number;
  remotePort: number;
  status: PortForwardStatus;
  message?: string | undefined;
}

export interface AppError {
  message: string;
  detail?: string | undefined;
}

export type NotificationTone = "info" | "success" | "warning" | "danger";

export interface NotificationAction {
  id: string;
  label: string;
}

export interface Notification {
  id: string;
  tone: NotificationTone;
  message: string;
  persistent: boolean;
  createdAt: number;
  actions: NotificationAction[];
}

export interface PodMetricEntry {
  cpu: string;
  memory: string;
}

export interface NodeMetricEntry {
  cpu: string;
  memory: string;
  cpuPct: number;
  memPct: number;
}

export interface AppState {
  activePane: PaneId;
  overlay?: OverlayId | undefined;
  inspectorTab: InspectorTab;
  kubectlAvailable: boolean;
  statusMessage: string;
  error?: AppError | undefined;
  contexts: ClusterContext[];
  contextsStatus: LoadStatus;
  activeContext?: string | undefined;
  namespaces: NamespaceItem[];
  namespacesStatus: LoadStatus;
  activeNamespace: string;
  resourceKinds: ResourceKind[];
  resourceKindsStatus: LoadStatus;
  selectedKind: string;
  resources: ResourceListItem[];
  resourcesStatus: LoadStatus;
  resourceFilter: string;
  selectedResourceName?: string | undefined;
  selectedResourceNames: string[];
  selectedResourceDetail?: ResourceDetail | undefined;
  selectedResourceDetailStatus: LoadStatus;
  events: EventItem[];
  eventsStatus: LoadStatus;
  logsTarget?: string | undefined;
  logsText: string;
  logsStatus: LoadStatus;
  logsContainer?: string | undefined;
  logsOptions: LogOptions;
  revealedDetailLineIds: string[];
  /** Maps line ID → fetched plaintext secret value for lines that have been revealed */
  revealedSecretValues: Record<string, string>;
  activePortForwards: ActivePortForward[];
  notifications: Notification[];
  notificationHistory: Notification[];
  podMetrics: Record<string, { cpu: string; memory: string }>;
  nodeMetrics: Record<string, { cpu: string; memory: string; cpuPct: number; memPct: number }>;
  helmRollbackRevision: string;
}
