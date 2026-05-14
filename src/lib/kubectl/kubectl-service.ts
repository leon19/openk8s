import { spawn, type ChildProcess } from "node:child_process";

import { formatAge } from "../k8s/k8s-format";
import { buildResourceDetail, type KubernetesResource } from "../k8s/resource-detail-builder";
import type {
  ClusterContext,
  EventItem,
  LogOptions,
  NamespaceItem,
  ResourceDetail,
  ResourceKind,
  ResourceListItem,
  ResourceRef,
} from "../k8s/k8s-contracts";

const KUBECTL_TIMEOUT_MS = 15_000;

export class KubectlService {
  async isAvailable(): Promise<boolean> {
    try {
      await this.run({ args: ["version", "--client"] });
      return true;
    } catch {
      return false;
    }
  }

  async isHelmAvailable(): Promise<boolean> {
    try {
      await this.runHelm({ args: ["version", "--short"] });
      return true;
    } catch {
      return false;
    }
  }

  async listContexts(): Promise<ClusterContext[]> {
    const parsed = await this.runJson<KubeConfigContextResponse>({
      args: ["config", "view", "-o", "json"],
    });
    const current = parsed["current-context"];

    return (parsed.contexts ?? [])
      .map((context) => context.name)
      .filter((name): name is string => Boolean(name))
      .map((name) => ({ name, isCurrent: name === current }));
  }

  async listNamespaces(options: ListNamespacesOptions): Promise<NamespaceItem[]> {
    const parsed = await this.runJson<NamespaceListResponse>({
      args: ["--context", options.context, "get", "namespaces", "-o", "json"],
    });

    return (parsed.items ?? [])
      .map((item) => item.metadata?.name)
      .filter((name): name is string => Boolean(name))
      .map((name) => ({ name }));
  }

  async listResourceKinds(options: ListResourceKindsOptions): Promise<ResourceKind[]> {
    const [result, helmAvailable] = await Promise.all([
      this.run({ args: ["--context", options.context, "api-resources", "--cached=false", "-o", "wide"] }),
      this.isHelmAvailable(),
    ]);

    const lines = result.stdout
      .split("\n")
      .map((line) => line.trimEnd())
      .filter(Boolean);

    const dataLines = lines.slice(1);
    const parsed = dataLines
      .map((line): ApiResourcesLine | undefined => {
        const columns = line.split(/\s{2,}/).map((part) => part.trim());
        const [name, shortNamesText = "", groupText = "", namespacedText = "", kindText = ""] = columns;

        if (columns.length < 5 || !name || !namespacedText || !kindText) {
          return undefined;
        }

        return {
          name,
          shortNames: shortNamesText === "<none>" ? [] : shortNamesText.split(","),
          group: groupText === "<none>" ? "" : groupText,
          namespaced: namespacedText === "true",
          kind: kindText,
        };
      })
      .filter((value): value is ApiResourcesLine => value !== undefined)
      .map((value) => ({
        name: value.name,
        namespaced: value.namespaced,
        group: value.group || undefined,
        shortNames: value.shortNames,
      }));

    const curated = curatedKinds(parsed);

    if (helmAvailable) {
      curated.push({ name: "helmreleases", namespaced: true, shortNames: ["hr"] });
    }

    return curated;
  }

  async listResources(options: ListResourcesOptions): Promise<ResourceListItem[]> {
    if (options.resourceKind.name === "helmreleases") {
      return this.listHelmReleases(options);
    }

    const args = ["--context", options.context, "get", options.resourceKind.name];

    if (options.resourceKind.namespaced) {
      args.push("-n", options.namespace);
    }

    args.push("-o", "json");

    const parsed = await this.runJson<GenericListResponse>({ args });

    return (parsed.items ?? []).map((item) => ({
      ref: {
        kind: item.kind ?? options.resourceKind.name,
        name: item.metadata?.name ?? "unknown",
        namespace: item.metadata?.namespace,
      },
      status: resourceStatus(item),
      age: formatAge(item.metadata?.creationTimestamp),
      summary: resourceSummary(item),
    }));
  }

  async getResourceDetail(options: GetResourceDetailOptions): Promise<ResourceDetail> {
    if (options.resourceKind.name === "helmreleases") {
      return this.getHelmReleaseDetail(options);
    }

    const jsonArgs = ["--context", options.context, "get", options.resourceKind.name, options.name];
    const yamlArgs = ["--context", options.context, "get", options.resourceKind.name, options.name];

    if (options.resourceKind.namespaced) {
      jsonArgs.push("-n", options.namespace);
      yamlArgs.push("-n", options.namespace);
    }

    jsonArgs.push("-o", "json");
    yamlArgs.push("-o", "yaml");

    const [resource, yaml] = await Promise.all([
      this.runJson<KubernetesResource>({ args: jsonArgs }),
      this.runText({ args: yamlArgs }),
    ]);

    return buildResourceDetail({ resourceKind: options.resourceKind, resource, yaml });
  }

  async listResourceEvents(options: ListResourceEventsOptions): Promise<EventItem[]> {
    const args = ["--context", options.context, "get", "events"];

    if (options.namespaced) {
      args.push("-n", options.namespace);
    } else {
      args.push("-A");
    }

    args.push("-o", "json");

    const parsed = await this.runJson<EventListResponse>({ args });
    const targetKind = normalizeKind(options.resourceRef.kind);

    return (parsed.items ?? [])
      .filter((item) => {
        const involved = item.involvedObject;

        if (!involved?.name || !involved.kind) {
          return false;
        }

        if (normalizeKind(involved.kind) !== targetKind) {
          return false;
        }

        if (involved.name !== options.resourceRef.name) {
          return false;
        }

        if (
          options.resourceRef.namespace &&
          involved.namespace &&
          involved.namespace !== options.resourceRef.namespace
        ) {
          return false;
        }

        return true;
      })
      .sort((left, right) => {
        const leftTime = left.lastTimestamp ?? left.firstTimestamp ?? left.metadata?.creationTimestamp ?? "";
        const rightTime = right.lastTimestamp ?? right.firstTimestamp ?? right.metadata?.creationTimestamp ?? "";
        return rightTime.localeCompare(leftTime);
      })
      .slice(0, 50)
      .map((item) => ({
        type: item.type ?? "Normal",
        reason: item.reason ?? "Unknown",
        message: item.message ?? "",
        age: formatAge(item.lastTimestamp ?? item.firstTimestamp ?? item.metadata?.creationTimestamp),
        source: item.reportingComponent ?? item.source?.component ?? item.source?.host ?? "cluster",
      }));
  }

  streamLogs(options: StreamLogsOptions): StreamLogsResult {
    const logTarget = normalizeLogTarget(options.resourceRef);

    if (!logTarget) {
      throw new Error(`Logs are not supported yet for ${options.resourceRef.kind}`);
    }

    const args = ["--context", options.context];

    if (options.namespaced) {
      args.push("-n", options.namespace);
    }

    const tail = options.logOptions?.tail ?? 120;
    const since = options.logOptions?.since;
    const previous = options.logOptions?.previous ?? false;

    args.push("logs", logTarget.target, `--tail=${tail}`);

    if (since) {
      args.push(`--since=${since}`);
    }

    if (previous) {
      args.push("--previous=true");
    } else {
      args.push("--follow=true");
    }

    if (logTarget.includeAllPods) {
      args.push("--all-pods=true");
    }

    if (options.container) {
      args.push(`--container=${options.container}`);
    }

    return {
      target: logTarget.target,
      child: spawn("kubectl", args, { env: process.env, stdio: ["ignore", "pipe", "pipe"] }),
    };
  }

  async scaleResource(options: ScaleResourceOptions): Promise<void> {
    if (!supportsScale(options.resourceRef)) {
      throw new Error(`Scale is not supported yet for ${options.resourceRef.kind}`);
    }

    const args = ["--context", options.context];

    if (options.namespaced) {
      args.push("-n", options.namespace);
    }

    args.push("scale", normalizeResourceTarget(options.resourceRef), `--replicas=${options.replicas}`);

    await this.runText({ args });
  }

  async rolloutRestart(options: RolloutRestartOptions): Promise<void> {
    if (!supportsRolloutRestart(options.resourceRef)) {
      throw new Error(`Rollout restart is not supported yet for ${options.resourceRef.kind}`);
    }

    const args = ["--context", options.context];

    if (options.namespaced) {
      args.push("-n", options.namespace);
    }

    args.push("rollout", "restart", normalizeResourceTarget(options.resourceRef));

    await this.runText({ args });
  }

  async deleteResource(options: DeleteResourceOptions): Promise<void> {
    if (normalizeKind(options.resourceRef.kind) === "helmreleases") {
      return this.uninstallHelmRelease(options);
    }

    const args = ["--context", options.context];

    if (options.namespaced) {
      args.push("-n", options.namespace);
    }

    args.push("delete", normalizeResourceTarget(options.resourceRef));

    await this.runText({ args });
  }

  startShell(options: StartShellOptions): ChildProcess {
    const args = ["--context", options.context];

    if (options.namespaced) {
      args.push("-n", options.namespace);
    }

    // pod/name is the canonical exec target; other workload kinds are also accepted by kubectl exec
    const kind = normalizeKind(options.resourceRef.kind);
    const target = kind === "pod" || kind === "pods" ? `pod/${options.resourceRef.name}` : normalizeResourceTarget(options.resourceRef);

    // sh -lc lets $SHELL expand inside the child shell, not this process
    args.push("exec", "-it", target, "--", "sh", "-lc", "exec ${SHELL:-/bin/sh}");

    return spawn("kubectl", args, {
      env: process.env,
      stdio: "inherit",
    });
  }

  startPortForward(options: StartPortForwardOptions): ChildProcess {
    const target = normalizePortForwardTarget(options.resourceRef);

    if (!target) {
      throw new Error(`Port forward is not supported yet for ${options.resourceRef.kind}`);
    }

    const args = ["--context", options.context];

    if (options.namespaced) {
      args.push("-n", options.namespace);
    }

    args.push("port-forward", target, `${options.localPort}:${options.remotePort}`);

    return spawn("kubectl", args, {
      env: process.env,
      stdio: ["ignore", "pipe", "pipe"],
    });
  }

  /** Returns true if kubectl scale is supported for the given resource kind. */
  canScale(ref: ResourceRef): boolean {
    return supportsScale(ref);
  }

  /** Returns true if kubectl rollout restart is supported for the given resource kind. */
  canRolloutRestart(ref: ResourceRef): boolean {
    return supportsRolloutRestart(ref);
  }

  /** Fetches and base64-decodes a single key from a Kubernetes Secret. */
  async getSecretValue(options: GetSecretValueOptions): Promise<string> {
    const args = ["--context", options.context, "-n", options.namespace, "get", "secret", options.name, "-o", "json"];
    const parsed = await this.runJson<SecretResponse>({ args });
    const encoded = parsed.data?.[options.key];

    if (!encoded) {
      throw new Error(`Key "${options.key}" not found in secret "${options.name}"`);
    }

    return Buffer.from(encoded, "base64").toString("utf8");
  }

  /** Fetches and base64-decodes all keys from a Kubernetes Secret. */
  async getAllSecretValues(options: GetAllSecretValuesOptions): Promise<Record<string, string>> {
    const args = ["--context", options.context, "-n", options.namespace, "get", "secret", options.name, "-o", "json"];
    const parsed = await this.runJson<SecretResponse>({ args });
    const data = parsed.data ?? {};

    return Object.fromEntries(
      Object.entries(data).map(([key, encoded]) => [key, Buffer.from(encoded, "base64").toString("utf8")]),
    );
  }

  private async listHelmReleases(options: ListResourcesOptions): Promise<ResourceListItem[]> {
    const args = ["list", "--kube-context", options.context, "-n", options.namespace, "-o", "json"];
    const result = await this.runHelm({ args });
    const items = JSON.parse(result.stdout) as HelmListItem[];

    return items.map((item) => ({
      ref: {
        kind: "helmreleases",
        name: item.name,
        namespace: item.namespace,
      },
      status: item.status,
      age: formatAge(item.updated),
      summary: item.chart,
    }));
  }

  private async getHelmReleaseDetail(options: GetResourceDetailOptions): Promise<ResourceDetail> {
    const baseArgs = ["--kube-context", options.context, "-n", options.namespace];

    const [statusResult, valuesResult] = await Promise.all([
      this.runHelm({ args: ["status", options.name, ...baseArgs, "-o", "json"] }),
      this.runHelm({ args: ["get", "values", options.name, ...baseArgs] }),
    ]);

    const status = JSON.parse(statusResult.stdout) as HelmStatusResponse;
    const yaml = valuesResult.stdout;

    const overviewLines: string[] = [
      `name: ${status.name}`,
      `namespace: ${status.namespace}`,
      `chart: ${status.chart.metadata.name}`,
      `chartVersion: ${status.chart.metadata.version}`,
      ...(status.chart.metadata.appVersion ? [`appVersion: ${status.chart.metadata.appVersion}`] : []),
      `revision: ${status.version}`,
      `status: ${status.info.status}`,
      `firstDeployed: ${status.info.first_deployed}`,
      `lastDeployed: ${status.info.last_deployed}`,
      ...(status.info.description ? [`description: ${status.info.description}`] : []),
    ];

    const notesLines =
      status.info.notes
        ?.split("\n")
        .map((line) => line.trimEnd())
        .filter((line) => line.length > 0) ?? [];

    const summarySections = [
      { title: "Overview", lines: overviewLines },
      ...(notesLines.length > 0 ? [{ title: "Notes", lines: notesLines }] : []),
    ];

    const summaryLines = summarySections.flatMap((section) => [
      section.title,
      ...section.lines.map((line) => `  ${line}`),
    ]);

    return {
      ref: {
        kind: "helmreleases",
        name: status.name,
        namespace: status.namespace,
      },
      summaryLines,
      summarySections,
      yaml,
      replicas: undefined,
      portForwards: undefined,
    };
  }

  private async uninstallHelmRelease(options: DeleteResourceOptions): Promise<void> {
    await this.runHelm({
      args: ["uninstall", options.resourceRef.name, "--kube-context", options.context, "-n", options.namespace],
    });
  }

  private async runJson<T>(options: RunCommandOptions): Promise<T> {
    const result = await this.run(options);
    return JSON.parse(result.stdout) as T;
  }

  private async runText(options: RunCommandOptions): Promise<string> {
    const result = await this.run(options);
    return result.stdout;
  }

  private run(options: RunCommandOptions): Promise<KubectlCommandResult> {
    return new Promise((resolve, reject) => {
      let settled = false;
      const child = spawn("kubectl", options.args, { env: process.env, stdio: ["pipe", "pipe", "pipe"] });

      const timeoutId = setTimeout(() => {
        if (settled) {
          return;
        }
        settled = true;
        child.kill("SIGTERM");
        reject(new Error(`kubectl ${options.args.slice(0, 4).join(" ")} timed out after ${KUBECTL_TIMEOUT_MS / 1_000}s`));
      }, KUBECTL_TIMEOUT_MS);

      let stdout = "";
      let stderr = "";

      child.stdout.on("data", (chunk: Buffer | string) => {
        stdout += chunk.toString();
      });

      child.stderr.on("data", (chunk: Buffer | string) => {
        stderr += chunk.toString();
      });

      child.on("error", (error) => {
        clearTimeout(timeoutId);
        settled = true;
        reject(error);
      });

      child.on("close", (code) => {
        clearTimeout(timeoutId);

        if (settled) {
          return;
        }

        if (code === 0) {
          settled = true;
          resolve({ stdout, stderr });
          return;
        }

        settled = true;
        reject(parseKubectlError(stderr, options.args));
      });
    });
  }

  private runHelm(options: RunCommandOptions): Promise<KubectlCommandResult> {
    return new Promise((resolve, reject) => {
      let settled = false;
      const child = spawn("helm", options.args, { env: process.env, stdio: ["pipe", "pipe", "pipe"] });

      const timeoutId = setTimeout(() => {
        if (settled) {
          return;
        }
        settled = true;
        child.kill("SIGTERM");
        reject(new Error(`helm ${options.args.slice(0, 4).join(" ")} timed out after ${KUBECTL_TIMEOUT_MS / 1_000}s`));
      }, KUBECTL_TIMEOUT_MS);

      let stdout = "";
      let stderr = "";

      child.stdout.on("data", (chunk: Buffer | string) => {
        stdout += chunk.toString();
      });

      child.stderr.on("data", (chunk: Buffer | string) => {
        stderr += chunk.toString();
      });

      child.on("error", (error) => {
        clearTimeout(timeoutId);
        settled = true;
        reject(error);
      });

      child.on("close", (code) => {
        clearTimeout(timeoutId);

        if (settled) {
          return;
        }

        if (code === 0) {
          settled = true;
          resolve({ stdout, stderr });
          return;
        }

        settled = true;
        reject(new Error(stderr.trim() || `helm ${options.args.join(" ")} failed`));
      });
    });
  }
}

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

interface RunCommandOptions {
  args: string[];
}

interface KubectlCommandResult {
  stdout: string;
  stderr: string;
}

interface KubeConfigContextResponse {
  contexts?: Array<{ name?: string | undefined }> | undefined;
  "current-context"?: string | undefined;
}

interface NamespaceListResponse {
  items?: Array<{ metadata?: { name?: string | undefined } | undefined }> | undefined;
}

interface ApiResourcesLine {
  name: string;
  shortNames: string[];
  group: string;
  namespaced: boolean;
  kind: string;
}

interface GenericListResponse {
  apiVersion?: string | undefined;
  kind?: string | undefined;
  items?: GenericListItem[] | undefined;
}

interface GenericListItem {
  kind?: string | undefined;
  metadata?: {
    name?: string | undefined;
    namespace?: string | undefined;
    creationTimestamp?: string | undefined;
  } | undefined;
  spec?: Record<string, unknown> | undefined;
  status?: Record<string, unknown> | undefined;
}

interface EventListResponse {
  items?: EventResponseItem[] | undefined;
}

interface SecretResponse {
  data?: Record<string, string> | undefined;
}

interface EventResponseItem {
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

interface HelmListItem {
  name: string;
  namespace: string;
  revision: string;
  updated: string;
  status: string;
  chart: string;
  app_version: string;
}

interface HelmStatusResponse {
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

function parseKubectlError(stderr: string, args: string[]): Error {
  const message = stderr.trim() || `kubectl ${args.join(" ")} failed`;
  return new Error(message);
}

function resourceStatus(resource: GenericListItem): string {
  const status = resource.status ?? {};

  if (typeof status.phase === "string") {
    return status.phase;
  }

  if (typeof status.readyReplicas === "number" && typeof resource.spec?.replicas === "number") {
    return `${status.readyReplicas}/${resource.spec.replicas} ready`;
  }

  if (typeof status.availableReplicas === "number" && typeof resource.spec?.replicas === "number") {
    return `${status.availableReplicas}/${resource.spec.replicas} available`;
  }

  if (typeof status.capacity === "object") {
    return "capacity";
  }

  return "-";
}

function resourceSummary(resource: GenericListItem): string {
  const spec = resource.spec ?? {};
  const status = resource.status ?? {};

  if (typeof spec.clusterIP === "string") {
    return `clusterIP ${spec.clusterIP}`;
  }

  if (typeof spec.nodeName === "string") {
    return `node ${spec.nodeName}`;
  }

  if (typeof status.hostIP === "string") {
    return `host ${status.hostIP}`;
  }

  if (typeof status.podIP === "string") {
    return `podIP ${status.podIP}`;
  }

  return "";
}

function curatedKinds(kinds: ResourceKind[]): ResourceKind[] {
  const preferredOrder = [
    "pods",
    "deployments",
    "statefulsets",
    "daemonsets",
    "services",
    "ingresses",
    "jobs",
    "cronjobs",
    "configmaps",
    "secrets",
    "nodes",
    "namespaces",
    "events",
    "persistentvolumeclaims",
    "persistentvolumes",
  ];

  const kindMap = new Map(kinds.map((kind) => [kind.name, kind]));
  const curated = preferredOrder
    .map((name) => kindMap.get(name))
    .filter((kind): kind is ResourceKind => kind !== undefined);

  if (curated.length > 0) {
    return curated;
  }

  return kinds.slice(0, 20);
}

function normalizeKind(kind: string): string {
  return kind.trim().toLowerCase();
}

function normalizeLogTarget(ref: ResourceRef): { target: string; includeAllPods: boolean } | undefined {
  const kind = normalizeKind(ref.kind);

  if (kind === "pod" || kind === "pods") {
    return { target: `pod/${ref.name}`, includeAllPods: false };
  }

  if (kind === "deployment" || kind === "deployments") {
    return { target: `deployment/${ref.name}`, includeAllPods: true };
  }

  if (kind === "job" || kind === "jobs") {
    return { target: `job/${ref.name}`, includeAllPods: true };
  }

  if (kind === "replicaset" || kind === "replicasets") {
    return { target: `replicaset/${ref.name}`, includeAllPods: true };
  }

  if (kind === "statefulset" || kind === "statefulsets") {
    return { target: `statefulset/${ref.name}`, includeAllPods: true };
  }

  if (kind === "daemonset" || kind === "daemonsets") {
    return { target: `daemonset/${ref.name}`, includeAllPods: true };
  }

  return undefined;
}

function normalizeResourceTarget(ref: ResourceRef): string {
  const kind = normalizeKind(ref.kind);
  return `${kind}/${ref.name}`;
}

function normalizePortForwardTarget(ref: ResourceRef): string | undefined {
  const kind = normalizeKind(ref.kind);

  if (kind === "pod" || kind === "pods") {
    return `pod/${ref.name}`;
  }

  if (kind === "service" || kind === "services") {
    return `service/${ref.name}`;
  }

  if (kind === "deployment" || kind === "deployments") {
    return `deployment/${ref.name}`;
  }

  if (kind === "replicaset" || kind === "replicasets") {
    return `replicaset/${ref.name}`;
  }

  if (kind === "statefulset" || kind === "statefulsets") {
    return `statefulset/${ref.name}`;
  }

  return undefined;
}

function supportsRolloutRestart(ref: ResourceRef): boolean {
  const kind = normalizeKind(ref.kind);
  return ["deployment", "deployments", "statefulset", "statefulsets", "daemonset", "daemonsets"].includes(kind);
}

function supportsScale(ref: ResourceRef): boolean {
  const kind = normalizeKind(ref.kind);
  return ["deployment", "deployments", "statefulset", "statefulsets", "replicaset", "replicasets"].includes(kind);
}
