import { DEFAULT_NAMESPACE } from "./app-state";
import type { Tone } from "./theme";
import type {
  ActivePortForward,
  LoadStatus,
  NamespaceItem,
  ResourceDetail,
  ResourceDetailLine,
  ResourceKind,
  ResourceListItem,
  ResourceRef,
} from "../lib/k8s/types";

export type ActionId = "open-shell" | "port-forward" | "toggle-logs" | "delete";

export interface SelectedRefOptions {
  detail?: ResourceDetail | undefined;
  resource?: ResourceListItem | undefined;
}

export interface SelectedForwardsForRefOptions {
  forwards: ActivePortForward[];
  ref?: ResourceRef | undefined;
}

export interface StatusLineOptions {
  ref?: ResourceRef | undefined;
}

export interface ResourceDetailTextResult {
  id: string;
  text: string;
  revealable: boolean;
}

export interface DefaultNamespaceOptions {
  namespaces: NamespaceItem[];
  currentNamespace: string;
}

export interface FilterResourcesOptions {
  resources: ResourceListItem[];
  filter: string;
}

export interface NextVisibleResourceNameOptions {
  resources: ResourceListItem[];
  selectedName?: string | undefined;
}

export interface ResourcePreviewOptions {
  resource?: ResourceListItem | undefined;
}

export interface CurrentKindLabelOptions {
  resourceKinds: ResourceKind[];
  selectedKind: string;
}

export interface PortForwardIdOptions {
  context: string;
  namespace: string;
  ref: ResourceRef;
  localPort: number;
  remotePort: number;
}

export interface StartPortForwardLifecycleOptions {
  context: string;
  namespace: string;
  target: ResourceRef;
  namespaced: boolean;
  localPort: number;
  remotePort: number;
}

/** Converts an unknown thrown value into a displayable error object. Bug-fix: populates detail from error.cause. */
export function loadError(error: unknown): { message: string; detail?: string | undefined } {
  if (error instanceof Error) {
    const detail = error.cause !== undefined ? String(error.cause) : undefined;
    return { message: error.message, detail };
  }

  return { message: "Unexpected error" };
}

export function statusLine(options: StatusLineOptions): string {
  if (!options.ref) {
    return "No selection";
  }

  return `${options.ref.kind} ${options.ref.namespace ? `${options.ref.namespace}/` : ""}${options.ref.name}`;
}

export function deleteStatusMessage(targets: ResourceRef[], prefix: string): string {
  if (targets.length === 0) {
    return `${prefix} no selection`;
  }

  if (targets.length === 1) {
    return `${prefix} ${statusLine({ ref: targets[0] })}`;
  }

  return `${prefix} ${targets.length} resources`;
}

export function resourceSelectionHint(selectedCount: number): string {
  return selectedCount > 0 ? `/ filter  Space select  d delete ${selectedCount}` : "/ filter  Space select";
}

export function resourceEmptyState(status: LoadStatus, filter: string): string {
  if (status === "loading") {
    return "Loading resources...";
  }

  return filter ? `No resources match "${filter}"` : "No resources loaded";
}

/** Bug-fix: uses revealedText (was concealedText) to show the real value when revealed. */
export function resourceDetailText(
  line: string | ResourceDetailLine,
  revealedIds: string[],
): ResourceDetailTextResult {
  if (typeof line === "string") {
    return { id: line, text: line, revealable: false };
  }

  if (!line.revealable || !line.revealedText) {
    return { id: line.id, text: line.text, revealable: false };
  }

  return {
    id: line.id,
    text: revealedIds.includes(line.id) ? line.revealedText : `${line.text}  [click to reveal]`,
    revealable: true,
  };
}

export function activePortForwardRoute(portForward: ActivePortForward): string {
  return `localhost:${portForward.localPort} -> ${portForward.remotePort}`;
}

export function activePortForwardLabel(portForward: ActivePortForward): string {
  return `${statusLine({ ref: portForward.ref })}  ${activePortForwardRoute(portForward)}`;
}

export function portForwardId(options: PortForwardIdOptions): string {
  return `${options.context}:${options.namespace}:${options.ref.kind}:${options.ref.name}:${options.localPort}:${options.remotePort}`;
}

export function parseLocalPort(value: string): number | undefined {
  if (!/^\d+$/.test(value.trim())) {
    return undefined;
  }

  const parsed = Number.parseInt(value.trim(), 10);
  return parsed > 0 && parsed <= 65_535 ? parsed : undefined;
}

export function statusTone(status: string): Tone {
  const normalized = status.toLowerCase();

  if (
    ["fail", "error", "backoff", "crash", "evicted", "terminated", "stopped", "notready"].some((value) =>
      normalized.includes(value),
    )
  ) {
    return "danger";
  }

  if (["pending", "init", "terminating", "warning", "pressure"].some((value) => normalized.includes(value))) {
    return "warning";
  }

  if (["running", "ready", "complete", "succeeded", "available"].some((value) => normalized.includes(value))) {
    return "success";
  }

  return "info";
}

export function kindDescription(kind: ResourceKind): string {
  const scope = kind.namespaced ? "Namespaced" : "Cluster";
  const shortNames = kind.shortNames.length > 0 ? `  ${kind.shortNames.join(",")}` : "";
  return `${scope}${shortNames}`;
}

export function currentKindLabel(options: CurrentKindLabelOptions): string {
  return options.resourceKinds.find((kind) => kind.name === options.selectedKind)?.name ?? options.selectedKind;
}

export function resourcePreview(options: ResourcePreviewOptions): string[] {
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

export function normalizeFilter(value: string): string {
  return value.trim().toLowerCase();
}

export function filterResources(options: FilterResourcesOptions): ResourceListItem[] {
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

export function nextVisibleResourceName(options: NextVisibleResourceNameOptions): string | undefined {
  if (options.resources.length === 0) {
    return undefined;
  }

  if (options.selectedName && options.resources.some((resource) => resource.ref.name === options.selectedName)) {
    return options.selectedName;
  }

  return options.resources[0]?.ref.name;
}

/** Returns the best namespace to use after loading. Removes the old openk8s-demo hard-code. */
export function defaultNamespace(options: DefaultNamespaceOptions): string {
  if (options.namespaces.some((namespace) => namespace.name === options.currentNamespace)) {
    return options.currentNamespace;
  }

  return options.namespaces[0]?.name ?? DEFAULT_NAMESPACE;
}

export function selectedRef(options: SelectedRefOptions): ResourceRef | undefined {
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

const EKS_ARN_RE = /^arn:aws:eks:[^:]+:\d{12}:cluster\/(.+)$/;

export function truncate(s: string, maxLen: number): string {
  if (s.length <= maxLen) return s;
  return s.slice(0, maxLen - 1) + "\u2026";
}

export function formatClusterName(name: string, maxLen: number): string {
  const match = name.match(EKS_ARN_RE);
  if (match) {
    const label = `aws/eks/${match[1]}`;
    return truncate(label, maxLen);
  }
  return truncate(name, maxLen);
}

export function selectedForwardsForRef(options: SelectedForwardsForRefOptions): ActivePortForward[] {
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
