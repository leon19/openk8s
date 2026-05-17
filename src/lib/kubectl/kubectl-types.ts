import type { ChildProcess } from "node:child_process";

import type { ResourceKind, ResourceRef, LogOptions } from "../k8s/types";

export interface ListNamespacesOptions {
  context: string;
}

export interface ListResourceKindsOptions {
  context: string;
}

export interface ListResourcesOptions {
  context: string;
  namespace: string;
  resourceKind: ResourceKind;
}

export interface GetResourceDetailOptions {
  context: string;
  namespace: string;
  resourceKind: ResourceKind;
  name: string;
}

export interface ListResourceEventsOptions {
  context: string;
  namespace: string;
  resourceRef: ResourceRef;
  namespaced: boolean;
}

export interface EditResourceOptions {
  context: string;
  namespace: string;
  resourceRef: ResourceRef;
  namespaced: boolean;
}

export interface HelmUpgradeValuesOptions {
  context: string;
  namespace: string;
  name: string;
  chart: string;
  valuesFile: string;
}

export interface HelmRollbackOptions {
  context: string;
  namespace: string;
  name: string;
  revision?: number | undefined;
}

export interface HelmUpgradeOptions {
  context: string;
  namespace: string;
  name: string;
  chart: string;
}

export type PodMetricsMap = Record<string, { cpu: string; memory: string }>;
export type NodeMetricsMap = Record<string, { cpu: string; memory: string; cpuPct: number; memPct: number }>;

export interface StreamLogsOptions {
  context: string;
  namespace: string;
  resourceRef: ResourceRef;
  namespaced: boolean;
  container?: string | undefined;
  logOptions?: LogOptions | undefined;
}

export interface StreamLogsResult {
  target: string;
  child: ChildProcess;
}

export interface ScaleResourceOptions {
  context: string;
  namespace: string;
  resourceRef: ResourceRef;
  namespaced: boolean;
  replicas: number;
}

export interface RolloutRestartOptions {
  context: string;
  namespace: string;
  resourceRef: ResourceRef;
  namespaced: boolean;
}

export interface DeleteResourceOptions {
  context: string;
  namespace: string;
  resourceRef: ResourceRef;
  namespaced: boolean;
}

export interface StartShellOptions {
  context: string;
  namespace: string;
  resourceRef: ResourceRef;
  namespaced: boolean;
}

export interface StartPortForwardOptions {
  context: string;
  namespace: string;
  resourceRef: ResourceRef;
  namespaced: boolean;
  localPort: number;
  remotePort: number;
}

export interface GetSecretValueOptions {
  context: string;
  namespace: string;
  name: string;
  key: string;
}

export interface GetAllSecretValuesOptions {
  context: string;
  namespace: string;
  name: string;
}

export interface KubeConfigContextResponse {
  contexts?: Array<{ name?: string | undefined; context?: { cluster?: string; user?: string } | undefined }> | undefined;
  users?: Array<{
    name?: string | undefined;
    user?: {
      "client-certificate-data"?: string;
      "client-key-data"?: string;
      token?: string;
      exec?: {
        apiVersion: string;
        command: string;
        args?: string[];
        env?: Array<{ name: string; value: string }>;
      } | undefined;
    } | undefined;
  }> | undefined;
  "current-context"?: string | undefined;
}

export interface NamespaceListResponse {
  items?: Array<{ metadata?: { name?: string | undefined } | undefined }> | undefined;
}

export interface GenericListItem {
  kind?: string | undefined;
  metadata?: {
    name?: string | undefined;
    namespace?: string | undefined;
    creationTimestamp?: string | undefined;
  } | undefined;
  spec?: Record<string, unknown> | undefined;
  status?: Record<string, unknown> | undefined;
  type?: string | undefined;
  reason?: string | undefined;
  message?: string | undefined;
  lastTimestamp?: string | undefined;
  firstTimestamp?: string | undefined;
}

export interface GenericListResponse {
  apiVersion?: string | undefined;
  kind?: string | undefined;
  items?: GenericListItem[] | undefined;
}

export interface EventListResponse {
  items?: EventResponseItem[] | undefined;
}

export interface SecretResponse {
  data?: Record<string, string> | undefined;
}

export interface EventResponseItem {
  metadata?: {
    creationTimestamp?: string | undefined;
  } | undefined;
  involvedObject?: {
    kind?: string | undefined;
    name?: string | undefined;
    namespace?: string | undefined;
  } | undefined;
  reason?: string | undefined;
  message?: string | undefined;
  type?: string | undefined;
  source?: {
    component?: string | undefined;
    host?: string | undefined;
  } | undefined;
  reportingComponent?: string | undefined;
  firstTimestamp?: string | undefined;
  lastTimestamp?: string | undefined;
}

export interface HelmListItem {
  name: string;
  namespace: string;
  revision: string;
  updated: string;
  status: string;
  chart: string;
  app_version: string;
}

export interface HelmStatusResponse {
  name: string;
  namespace: string;
  version: number;
  info: {
    first_deployed: string;
    last_deployed: string;
    status: string;
    notes?: string | undefined;
    description?: string | undefined;
  };
  chart: {
    metadata: {
      name: string;
      version: string;
      appVersion?: string | undefined;
    };
  };
}

export interface ApiResourcesResponse {
  resources: ApiResourceItem[];
}

export interface ApiResourceItem {
  name: string;
  singularName: string;
  namespaced: boolean;
  group?: string;
  version: string;
  kind: string;
  verbs: string[];
  shortNames?: string[];
}

export interface AuthValidation {
  ok: boolean;
  message: string;
  detail?: string | undefined;
  /** True when the context uses an exec-based auth plugin (e.g. aws eks get-token). */
  execAuth: boolean;
}

export interface PodMetricsItem {
  metadata?: { name?: string };
  containers?: Array<{ usage?: { cpu?: string; memory?: string } }>;
}

export interface NodeMetricsItem {
  metadata?: { name?: string };
  usage?: { cpu?: string; memory?: string };
}

export interface AllocatableCapacity {
  cpu: number;
  memory: number;
}
