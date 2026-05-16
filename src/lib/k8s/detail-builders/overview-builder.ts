import {
  asArray, asNumber, asPort, asRecord, asString,
  extractContainerNames, isPodKind, normalizeKind,
  suggestedLocalPort, summarizeIngressHosts, summarizeLabels,
} from "../resource-parser";
import type { ResourceDetailSection, ResourceKind, ResourcePortForward } from "../types";
import type { KubernetesResource } from "../resource-parser";

export function buildPortForward(
  resourceKind: ResourceKind | undefined,
  resource: KubernetesResource,
): ResourcePortForward[] {
  const kindName = resource.kind ?? resourceKind?.name ?? "unknown";

  if (!supportsDirectPortForward(kindName)) {
    return [];
  }

  const spec = resource.spec ?? {};
  let remotePorts: number[];

  if (["service", "services"].includes(normalizeKind(kindName))) {
    remotePorts = asArray(spec.ports)
      .map((port) => asPort(asRecord(port)?.port))
      .filter((port): port is number => port !== undefined);
  } else if (isPodKind(kindName)) {
    remotePorts = extractContainerPortsFromSpec(spec);
  } else {
    remotePorts = extractContainerPortsFromSpec(asRecord(spec.template)?.spec);
  }

  return remotePorts.map((remotePort) => ({
    localPort: suggestedLocalPort(remotePort),
    remotePort,
  }));
}

function extractContainerPortsFromSpec(specValue: unknown): number[] {
  const spec = asRecord(specValue);
  if (!spec) return [];
  return asArray(spec.containers)
    .map((container) => asRecord(container))
    .filter((c): c is Record<string, unknown> => c !== undefined)
    .flatMap((c) => asArray(c.ports).map((p) => asPort(asRecord(p)?.containerPort)).filter((p): p is number => p !== undefined));
}

function supportsDirectPortForward(kind: string): boolean {
  const normalized = normalizeKind(kind);
  return ["pod", "pods", "service", "services", "deployment", "deployments", "replicaset", "replicasets", "statefulset", "statefulsets"].includes(normalized);
}

export function buildOverviewSection(
  resourceKind: ResourceKind | undefined,
  resource: KubernetesResource,
): { section: ResourceDetailSection; replicas?: number | undefined } {
  const metadata = resource.metadata ?? {};
  const status = resource.status ?? {};
  const spec = resource.spec ?? {};

  const lines = [
    `kind: ${resource.kind ?? resourceKind?.name ?? "unknown"}`,
    `apiVersion: ${resource.apiVersion ?? "unknown"}`,
    `name: ${metadata.name ?? "unknown"}`,
    `namespace: ${metadata.namespace ?? (resourceKind?.namespaced ? "default" : "cluster")}`,
    `created: ${metadata.creationTimestamp ?? "unknown"}`,
    `labels: ${summarizeLabels(metadata.labels)}`,
  ];

  const replicas = asNumber(spec.replicas);
  if (replicas !== undefined) lines.push(`replicas: ${replicas}`);

  const readyReplicas = asNumber(status.readyReplicas);
  if (readyReplicas !== undefined) lines.push(`readyReplicas: ${readyReplicas}`);

  const phase = asString(status.phase);
  if (phase) lines.push(`phase: ${phase}`);

  const qosClass = asString(status.qosClass);
  if (qosClass) lines.push(`qos: ${qosClass}`);

  const clusterIP = asString(spec.clusterIP);
  if (clusterIP) lines.push(`clusterIP: ${clusterIP}`);

  const nodeName = asString(spec.nodeName);
  if (nodeName) lines.push(`node: ${nodeName}`);

  const podIP = asString(status.podIP);
  if (podIP) lines.push(`podIP: ${podIP}`);

  const hostIP = asString(status.hostIP);
  if (hostIP) lines.push(`hostIP: ${hostIP}`);

  const serviceAccount = asString(spec.serviceAccountName);
  if (serviceAccount) lines.push(`serviceAccount: ${serviceAccount}`);

  const completions = asNumber(status.succeeded);
  if (completions !== undefined) lines.push(`succeeded: ${completions}`);

  const ingressHosts = summarizeIngressHosts(spec);
  if (ingressHosts) lines.push(`hosts: ${ingressHosts}`);

  return { section: { title: "Overview", lines }, replicas };
}
