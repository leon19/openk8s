import { type ChildProcess } from "node:child_process";

import { formatAge } from "../k8s/k8s-format";
import { buildResourceDetail, type KubernetesResource } from "../k8s/resource-detail-builder";
import type {
  ClusterContext,
  EventItem,
  NamespaceItem,
  ResourceDetail,
  ResourceKind,
  ResourceListItem,
  ResourceRef,
} from "../k8s/types";
import {
  normalizeKind,
  normalizeLogTarget,
  normalizePortForwardTarget,
  normalizeResourceTarget,
  resourceStatus,
  resourceSummary,
  curatedKinds,
  supportsScale,
  supportsRolloutRestart,
} from "./kubectl-helpers";
import type {
  ListNamespacesOptions,
  ListResourceKindsOptions,
  ListResourcesOptions,
  GetResourceDetailOptions,
  ListResourceEventsOptions,
  StreamLogsOptions,
  StreamLogsResult,
  ScaleResourceOptions,
  RolloutRestartOptions,
  DeleteResourceOptions,
  StartShellOptions,
  EditResourceOptions,
  HelmUpgradeValuesOptions,
  HelmRollbackOptions,
  HelmUpgradeOptions,
  StartPortForwardOptions,
  GetSecretValueOptions,
  GetAllSecretValuesOptions,
  PodMetricsMap,
  NodeMetricsMap,
  KubeConfigContextResponse,
  NamespaceListResponse,
  GenericListResponse,
  EventListResponse,
  SecretResponse,
  HelmListItem,
  HelmStatusResponse,
  ApiResourcesResponse,
  PodMetricsItem,
  NodeMetricsItem,
  AllocatableCapacity,
  AuthValidation,
} from "./kubectl-types";
import { parseCpuNano, parseMemBytes, formatCpu, formatMem } from "./metrics-utils";
import { runCommand, runJson, runText, startPersistentProcess } from "./spawn-utils";

export { normalizeKind, resourceStatus, resourceSummary } from "./kubectl-helpers";
export type {
  ListNamespacesOptions,
  ListResourceKindsOptions,
  ListResourcesOptions,
  GetResourceDetailOptions,
  ListResourceEventsOptions,
  StreamLogsOptions,
  StreamLogsResult,
  ScaleResourceOptions,
  RolloutRestartOptions,
  DeleteResourceOptions,
  StartShellOptions,
  EditResourceOptions,
  HelmUpgradeValuesOptions,
  HelmRollbackOptions,
  HelmUpgradeOptions,
  StartPortForwardOptions,
  GetSecretValueOptions,
  GetAllSecretValuesOptions,
  PodMetricsMap,
  NodeMetricsMap,
  AuthValidation,
} from "./kubectl-types";

const KUBECTL_TIMEOUT_MS = 15_000;
const KUBECTL_API_TIMEOUT_MS = 30_000;

export class KubectlService {
  async isAvailable(): Promise<boolean> {
    try {
      await runCommand({ command: "kubectl", args: ["version", "--client"], timeoutMs: KUBECTL_TIMEOUT_MS });
      return true;
    } catch {
      return false;
    }
  }

  async isHelmAvailable(): Promise<boolean> {
    try {
      await runCommand({ command: "helm", args: ["version", "--short"], timeoutMs: KUBECTL_TIMEOUT_MS });
      return true;
    } catch {
      return false;
    }
  }

  async validateAuth(context: string): Promise<AuthValidation> {
    try {
      const config = await runJson<KubeConfigContextResponse>({
        command: "kubectl",
        args: ["config", "view", "-o", "json"],
        timeoutMs: KUBECTL_TIMEOUT_MS,
      });

      const ctx = config.contexts?.find((c) => c.name === context);
      const userName = ctx?.context?.user;
      const userEntry = config.users?.find((u) => u.name === userName);
      const execConfig = userEntry?.user?.exec;

      if (!execConfig) {
        return { ok: true, message: "Auth OK (no exec plugin)", execAuth: false };
      }

      const execCommand = execConfig.command;

      try {
        await runCommand({ command: "which", args: [execCommand], timeoutMs: 5_000 });
      } catch {
        return {
          ok: false,
          message: `Exec auth plugin requires "${execCommand}" but it was not found on PATH`,
          detail: `Context "${context}" uses exec plugin with command "${execCommand}". Install it (e.g. "brew install awscli" or "apt install awscli") and ensure it's on your PATH. For EKS, you can also run: aws eks update-kubeconfig --region <region> --name <cluster>`,
          execAuth: true,
        };
      }

      if (execCommand === "aws") {
        try {
          const result = await runCommand({ command: "aws", args: ["sts", "get-caller-identity"], timeoutMs: 10_000 });
          const identity = JSON.parse(result.stdout) as { Arn?: string; Account?: string; UserId?: string };
          return {
            ok: true,
            message: `Auth OK — AWS identity: ${identity.Arn ?? "unknown"}`,
            execAuth: true,
          };
        } catch (error) {
          const msg = error instanceof Error ? error.message : String(error);
          return {
            ok: false,
            message: "AWS credentials are not valid or expired",
            detail: `"aws sts get-caller-identity" failed: ${msg}. Run "aws sts get-caller-identity" to debug, or "aws sso login" if using SSO.`,
            execAuth: true,
          };
        }
      }

      return { ok: true, message: `Exec auth plugin "${execCommand}" found on PATH`, execAuth: true };
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      return { ok: false, message: `Could not validate auth: ${msg}`, execAuth: false };
    }
  }

  async listContexts(): Promise<ClusterContext[]> {
    const parsed = await runJson<KubeConfigContextResponse>({
      command: "kubectl",
      args: ["config", "view", "-o", "json"],
      timeoutMs: KUBECTL_TIMEOUT_MS,
    });
    const current = parsed["current-context"];

    return (parsed.contexts ?? [])
      .map((context) => context.name)
      .filter((name): name is string => Boolean(name))
      .map((name) => ({ name, isCurrent: name === current }));
  }

  async listNamespaces(options: ListNamespacesOptions): Promise<NamespaceItem[]> {
    const parsed = await runJson<NamespaceListResponse>({
      command: "kubectl",
      args: ["--context", options.context, "get", "namespaces", "-o", "json"],
      timeoutMs: KUBECTL_TIMEOUT_MS,
    });

    return (parsed.items ?? [])
      .map((item) => item.metadata?.name)
      .filter((name): name is string => Boolean(name))
      .map((name) => ({ name }));
  }

  async listResourceKinds(options: ListResourceKindsOptions): Promise<ResourceKind[]> {
    const [result, helmAvailable] = await Promise.all([
      runJson<ApiResourcesResponse>({ command: "kubectl", args: ["--context", options.context, "api-resources", "-o", "json"], timeoutMs: KUBECTL_API_TIMEOUT_MS }),
      this.isHelmAvailable(),
    ]);

    const parsed = (result.resources ?? []).map((item) => ({
      name: item.name,
      namespaced: item.namespaced,
      group: item.group || undefined,
      shortNames: item.shortNames ?? [],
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

    const isEvents = options.resourceKind.name === "events";

    const args = ["--context", options.context, "get", options.resourceKind.name];

    if (isEvents) {
      args.push("-A");
    } else if (options.resourceKind.namespaced) {
      args.push("-n", options.namespace);
    }

    args.push("-o", "json");

    const parsed = await runJson<GenericListResponse>({ command: "kubectl", args, timeoutMs: KUBECTL_TIMEOUT_MS });

    let items = parsed.items ?? [];

    if (isEvents) {
      items = items
        .sort((a, b) => {
          const aTime = a.lastTimestamp ?? a.firstTimestamp ?? a.metadata?.creationTimestamp ?? "";
          const bTime = b.lastTimestamp ?? b.firstTimestamp ?? b.metadata?.creationTimestamp ?? "";
          return bTime.localeCompare(aTime);
        })
        .slice(0, 200);
    }

    return items.map((item) => ({
      ref: {
        kind: item.kind ?? options.resourceKind.name,
        name: item.metadata?.name ?? "unknown",
        namespace: item.metadata?.namespace,
      },
      status: resourceStatus(item),
      age: formatAge(item.lastTimestamp ?? item.firstTimestamp ?? item.metadata?.creationTimestamp),
      summary: resourceSummary(item),
    }));
  }

  async getResourceDetail(options: GetResourceDetailOptions): Promise<ResourceDetail> {
    if (options.resourceKind.name === "helmreleases") {
      return this.getHelmReleaseDetail(options);
    }

    const jsonArgs = ["--context", options.context, "get", options.resourceKind.name, options.name];
    const yamlArgs = ["--context", options.context, "get", options.resourceKind.name, options.name];
    const describeArgs = ["--context", options.context, "describe", options.resourceKind.name, options.name];

    if (options.resourceKind.namespaced) {
      jsonArgs.push("-n", options.namespace);
      yamlArgs.push("-n", options.namespace);
      describeArgs.push("-n", options.namespace);
    }

    jsonArgs.push("-o", "json");
    yamlArgs.push("-o", "yaml");

    const [resource, yaml, describe] = await Promise.all([
      runJson<KubernetesResource>({ command: "kubectl", args: jsonArgs, timeoutMs: KUBECTL_TIMEOUT_MS }),
      runText({ command: "kubectl", args: yamlArgs, timeoutMs: KUBECTL_TIMEOUT_MS }),
      runText({ command: "kubectl", args: describeArgs, timeoutMs: KUBECTL_TIMEOUT_MS }).catch(() => ""),
    ]);

    return buildResourceDetail({ resourceKind: options.resourceKind, resource, yaml, describe });
  }

  async listResourceEvents(options: ListResourceEventsOptions): Promise<EventItem[]> {
    const args = ["--context", options.context, "get", "events"];

    if (options.namespaced) {
      args.push("-n", options.namespace);
    } else {
      args.push("-A");
    }

    args.push("-o", "json");

    const parsed = await runJson<EventListResponse>({ command: "kubectl", args, timeoutMs: KUBECTL_TIMEOUT_MS });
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
      child: startPersistentProcess({ command: "kubectl", args, stdio: ["ignore", "pipe", "pipe"] }),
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

    await runText({ command: "kubectl", args, timeoutMs: KUBECTL_TIMEOUT_MS });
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

    await runText({ command: "kubectl", args, timeoutMs: KUBECTL_TIMEOUT_MS });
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

    await runText({ command: "kubectl", args, timeoutMs: KUBECTL_TIMEOUT_MS });
  }

  startShell(options: StartShellOptions): ChildProcess {
    const args = ["--context", options.context];

    if (options.namespaced) {
      args.push("-n", options.namespace);
    }

    const kind = normalizeKind(options.resourceRef.kind);
    const target = kind === "pod" || kind === "pods" ? `pod/${options.resourceRef.name}` : normalizeResourceTarget(options.resourceRef);

    args.push("exec", "-it", target, "--", "sh", "-lc", "exec ${SHELL:-/bin/sh}");

    return startPersistentProcess({ command: "kubectl", args, stdio: ["inherit", "inherit", "pipe"] });
  }

  editResource(options: EditResourceOptions): ChildProcess {
    const args = ["--context", options.context];

    if (options.namespaced) {
      args.push("-n", options.namespace);
    }

    args.push("edit", normalizeResourceTarget(options.resourceRef));

    return startPersistentProcess({ command: "kubectl", args, stdio: "inherit" });
  }

  async helmUpgradeValues(options: HelmUpgradeValuesOptions): Promise<void> {
    await runCommand({
      command: "helm",
      args: [
        "upgrade",
        options.name,
        options.chart,
        "--reuse-values",
        "--values",
        options.valuesFile,
        "--kube-context",
        options.context,
        "-n",
        options.namespace,
      ],
      timeoutMs: KUBECTL_TIMEOUT_MS,
    });
  }

  async getPodMetrics(options: { context: string; namespace: string }): Promise<PodMetricsMap> {
    try {
      const raw = await runText({
        command: "kubectl",
        args: [
          "--context", options.context,
          "get", "--raw",
          `/apis/metrics.k8s.io/v1beta1/namespaces/${options.namespace}/pods`,
        ],
        timeoutMs: KUBECTL_TIMEOUT_MS,
      });
      const parsed = JSON.parse(raw) as { items?: PodMetricsItem[] };
      const result: PodMetricsMap = {};
      for (const item of parsed.items ?? []) {
        const name = item.metadata?.name;
        if (!name) continue;
        const cpuNano = item.containers?.reduce((acc, c) => acc + parseCpuNano(c.usage?.cpu ?? "0"), 0) ?? 0;
        const memBytes = item.containers?.reduce((acc, c) => acc + parseMemBytes(c.usage?.memory ?? "0"), 0) ?? 0;
        result[name] = { cpu: formatCpu(cpuNano), memory: formatMem(memBytes) };
      }
      return result;
    } catch {
      return {};
    }
  }

  async getNodeMetrics(options: { context: string }): Promise<NodeMetricsMap> {
    try {
      const [metricsRaw, nodesRaw] = await Promise.all([
        runText({ command: "kubectl", args: ["--context", options.context, "get", "--raw", "/apis/metrics.k8s.io/v1beta1/nodes"], timeoutMs: KUBECTL_TIMEOUT_MS }),
        runText({ command: "kubectl", args: ["--context", options.context, "get", "nodes", "-o", "json"], timeoutMs: KUBECTL_TIMEOUT_MS }),
      ]);
      const metricsData = JSON.parse(metricsRaw) as { items?: NodeMetricsItem[] };
      const nodesData = JSON.parse(nodesRaw) as { items?: Array<{ metadata?: { name?: string }; status?: { allocatable?: { cpu?: string; memory?: string } } }> };

      const allocatable = new Map<string, AllocatableCapacity>();
      for (const node of nodesData.items ?? []) {
        const name = node.metadata?.name;
        if (!name) continue;
        const cpu = parseCpuNano(node.status?.allocatable?.cpu ?? "0");
        const mem = parseMemBytes(node.status?.allocatable?.memory ?? "0");
        allocatable.set(name, { cpu, memory: mem });
      }

      const result: NodeMetricsMap = {};
      for (const item of metricsData.items ?? []) {
        const name = item.metadata?.name;
        if (!name) continue;
        const cpuNano = parseCpuNano(item.usage?.cpu ?? "0");
        const memBytes = parseMemBytes(item.usage?.memory ?? "0");
        const alloc = allocatable.get(name);
        const cpuPct = alloc && alloc.cpu > 0 ? Math.round((cpuNano / alloc.cpu) * 100) : 0;
        const memPct = alloc && alloc.memory > 0 ? Math.round((memBytes / alloc.memory) * 100) : 0;
        result[name] = { cpu: formatCpu(cpuNano), memory: formatMem(memBytes), cpuPct, memPct };
      }
      return result;
    } catch {
      return {};
    }
  }

  async helmRollback(options: HelmRollbackOptions): Promise<void> {
    const args = [
      "rollback",
      options.name,
      ...(options.revision !== undefined ? [String(options.revision)] : []),
      "--kube-context", options.context,
      "-n", options.namespace,
    ];
    await runCommand({ command: "helm", args, timeoutMs: KUBECTL_TIMEOUT_MS });
  }

  helmUpgrade(options: HelmUpgradeOptions): ChildProcess {
    const args = [
      "upgrade",
      options.name,
      options.chart,
      "--reuse-values",
      "--kube-context", options.context,
      "-n", options.namespace,
    ];
    return startPersistentProcess({ command: "helm", args, stdio: "inherit" });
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

    return startPersistentProcess({ command: "kubectl", args, stdio: ["ignore", "pipe", "pipe"] });
  }

  canScale(ref: ResourceRef): boolean {
    return supportsScale(ref);
  }

  canRolloutRestart(ref: ResourceRef): boolean {
    return supportsRolloutRestart(ref);
  }

  async getSecretValue(options: GetSecretValueOptions): Promise<string> {
    const args = ["--context", options.context, "-n", options.namespace, "get", "secret", options.name, "-o", "json"];
    const parsed = await runJson<SecretResponse>({ command: "kubectl", args, timeoutMs: KUBECTL_TIMEOUT_MS });
    const encoded = parsed.data?.[options.key];

    if (!encoded) {
      throw new Error(`Key "${options.key}" not found in secret "${options.name}"`);
    }

    return Buffer.from(encoded, "base64").toString("utf8");
  }

  async getAllSecretValues(options: GetAllSecretValuesOptions): Promise<Record<string, string>> {
    const args = ["--context", options.context, "-n", options.namespace, "get", "secret", options.name, "-o", "json"];
    const parsed = await runJson<SecretResponse>({ command: "kubectl", args, timeoutMs: KUBECTL_TIMEOUT_MS });
    const data = parsed.data ?? {};

    return Object.fromEntries(
      Object.entries(data).map(([key, encoded]) => [key, Buffer.from(encoded, "base64").toString("utf8")]),
    );
  }

  private async listHelmReleases(options: ListResourcesOptions): Promise<ResourceListItem[]> {
    const args = ["list", "--kube-context", options.context, "-n", options.namespace, "-o", "json"];
    const result = await runCommand({ command: "helm", args, timeoutMs: KUBECTL_TIMEOUT_MS });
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
      runCommand({ command: "helm", args: ["status", options.name, ...baseArgs, "-o", "json"], timeoutMs: KUBECTL_TIMEOUT_MS }),
      runCommand({ command: "helm", args: ["get", "values", options.name, ...baseArgs], timeoutMs: KUBECTL_TIMEOUT_MS }),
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
      helmChart: status.chart.metadata.name,
    };
  }

  private async uninstallHelmRelease(options: DeleteResourceOptions): Promise<void> {
    await runCommand({
      command: "helm",
      args: ["uninstall", options.resourceRef.name, "--kube-context", options.context, "-n", options.namespace],
      timeoutMs: KUBECTL_TIMEOUT_MS,
    });
  }
}
