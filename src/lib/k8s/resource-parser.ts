import type { ResourceDetailLine, ResourceDetailSection } from "./types";

export interface KubernetesMetadata {
  name?: string | undefined;
  namespace?: string | undefined;
  creationTimestamp?: string | undefined;
  labels?: Record<string, string> | undefined;
}

export interface KubernetesResource {
  apiVersion?: string | undefined;
  kind?: string | undefined;
  metadata?: KubernetesMetadata | undefined;
  spec?: Record<string, unknown> | undefined;
  status?: Record<string, unknown> | undefined;
}

export function asRecord(value: unknown): Record<string, unknown> | undefined {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : undefined;
}

/**
 * Returns the value if it is a non-empty string, otherwise undefined.
 * Note: an explicitly-empty string is treated as absent — callers that need
 * to preserve empty strings should read the field directly.
 */
export function asString(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

export function asNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

export function asBoolean(value: unknown): boolean | undefined {
  return typeof value === "boolean" ? value : undefined;
}

export function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

/**
 * Returns the records (objects) within an array, dropping non-object entries.
 * Convenience for the common `asArray(x).map(asRecord).filter(isRecord)` pattern.
 */
export function recordsOf(value: unknown): Record<string, unknown>[] {
  return asArray(value)
    .map(asRecord)
    .filter((entry): entry is Record<string, unknown> => entry !== undefined);
}

export function summarizeLabels(labels?: Record<string, string> | undefined): string {
  const pairs = Object.entries(labels ?? {});

  if (pairs.length === 0) {
    return "none";
  }

  return pairs
    .slice(0, 6)
    .map(([key, value]) => `${key}=${value}`)
    .join(", ");
}

export function summarizeIngressHosts(spec: Record<string, unknown>): string | undefined {
  const rules = asArray(spec.rules);
  const hosts = rules
    .map((rule) => asString(asRecord(rule)?.host))
    .filter((host): host is string => host !== undefined);

  return hosts.length > 0 ? hosts.join(", ") : undefined;
}

export function isPodKind(kind: string): boolean {
  const normalized = kind.trim().toLowerCase();
  return normalized === "pod" || normalized === "pods";
}

export function normalizeKind(kind: string): string {
  return kind.trim().toLowerCase();
}

export function supportsDirectPortForward(kind: string): boolean {
  const normalized = normalizeKind(kind);

  return [
    "pod",
    "pods",
    "service",
    "services",
    "deployment",
    "deployments",
    "replicaset",
    "replicasets",
    "statefulset",
    "statefulsets",
  ].includes(normalized);
}

export function flattenSections(sections: ResourceDetailSection[]): string[] {
  return sections.flatMap((section) => [
    section.title,
    ...section.lines.map((line) => `  ${typeof line === "string" ? line : line.text}`),
  ]);
}

export function asPort(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isInteger(value) && value > 0 && value <= 65_535) {
    return value;
  }

  if (typeof value === "string" && /^\d+$/.test(value)) {
    const parsed = Number.parseInt(value, 10);
    return parsed > 0 && parsed <= 65_535 ? parsed : undefined;
  }

  return undefined;
}

export function suggestedLocalPort(remotePort: number): number {
  if (remotePort === 80) {
    return 8080;
  }

  if (remotePort === 443) {
    return 8443;
  }

  return remotePort;
}

export function extractContainerPorts(specValue: unknown): number[] {
  const spec = asRecord(specValue);

  if (!spec) {
    return [];
  }

  const ports = asArray(spec.containers)
    .map((container) => asRecord(container))
    .filter((container): container is Record<string, unknown> => container !== undefined)
    .flatMap((container) =>
      asArray(container.ports)
        .map((port) => asPort(asRecord(port)?.containerPort))
        .filter((port): port is number => port !== undefined),
    );

  return [...new Set(ports)];
}

export function extractContainerNames(specValue: unknown): string[] {
  const spec = asRecord(specValue);

  if (!spec) {
    return [];
  }

  return asArray(spec.containers)
    .map((container) => asString(asRecord(container)?.name))
    .filter((name): name is string => name !== undefined);
}

export function formatContainerState(value: unknown): string {
  const state = asRecord(value);

  if (!state) {
    return "unknown";
  }

  if (state.running) {
    return "running";
  }

  if (state.waiting) {
    return `waiting (${asString(asRecord(state.waiting)?.reason) ?? "unknown"})`;
  }

  if (state.terminated) {
    return `terminated (${asString(asRecord(state.terminated)?.reason) ?? "unknown"})`;
  }

  return "unknown";
}

export function formatValueFrom(value: unknown): string {
  const valueFrom = asRecord(value);

  if (!valueFrom) {
    return "-";
  }

  const fieldRef = asRecord(valueFrom.fieldRef);
  if (fieldRef) {
    return `field:${asString(fieldRef.fieldPath) ?? "unknown"}`;
  }

  const resourceFieldRef = asRecord(valueFrom.resourceFieldRef);
  if (resourceFieldRef) {
    return `resource:${asString(resourceFieldRef.resource) ?? "unknown"}`;
  }

  const configMapKeyRef = asRecord(valueFrom.configMapKeyRef);
  if (configMapKeyRef) {
    return `configmap:${asString(configMapKeyRef.name) ?? "unknown"}/${asString(configMapKeyRef.key) ?? "key"}`;
  }

  const secretKeyRef = asRecord(valueFrom.secretKeyRef);
  if (secretKeyRef) {
    return `secret:${asString(secretKeyRef.name) ?? "unknown"}/${asString(secretKeyRef.key) ?? "key"}`;
  }

  return "-";
}

export function buildEnvLine(
  id: string,
  text: string,
  revealedText?: string | undefined,
  secretRef?: ResourceDetailLine["secretRef"],
): ResourceDetailLine {
  return revealedText
    ? {
        id,
        text,
        revealedText,
        revealable: true,
        secretRef,
      }
    : {
        id,
        text,
      };
}

export function formatEnvFromSource(value: unknown): string {
  const envFrom = asRecord(value);

  if (!envFrom) {
    return "-";
  }

  const prefix = asString(envFrom.prefix);
  const configMapRef = asRecord(envFrom.configMapRef);
  if (configMapRef) {
    return `${prefix ? `${prefix} <= ` : ""}configmap:${asString(configMapRef.name) ?? "unknown"}`;
  }

  const secretRef = asRecord(envFrom.secretRef);
  if (secretRef) {
    return `${prefix ? `${prefix} <= ` : ""}secret:${asString(secretRef.name) ?? "unknown"}`;
  }

  return "-";
}

export function formatProbe(value: unknown): string {
  const probe = asRecord(value);

  if (!probe) {
    return "disabled";
  }

  const httpGet = asRecord(probe.httpGet);
  if (httpGet) {
    return `http ${asString(httpGet.path) ?? "/"} port ${String(httpGet.port ?? "?")}`;
  }

  const tcpSocket = asRecord(probe.tcpSocket);
  if (tcpSocket) {
    return `tcp port ${String(tcpSocket.port ?? "?")}`;
  }

  const exec = asRecord(probe.exec);
  if (exec) {
    const command = asArray(exec.command)
      .map((part) => asString(part))
      .filter((part): part is string => part !== undefined)
      .join(" ");
    return `exec ${command || "command"}`;
  }

  const grpc = asRecord(probe.grpc);
  if (grpc) {
    return `grpc port ${String(grpc.port ?? "?")}`;
  }

  return "configured";
}

export function formatVolumeSource(value: unknown): string {
  const volume = asRecord(value);

  if (!volume) {
    return "unknown";
  }

  if (volume.configMap) {
    return `configmap:${asString(asRecord(volume.configMap)?.name) ?? "unknown"}`;
  }

  if (volume.secret) {
    return `secret:${asString(asRecord(volume.secret)?.secretName) ?? "unknown"}`;
  }

  if (volume.persistentVolumeClaim) {
    return `pvc:${asString(asRecord(volume.persistentVolumeClaim)?.claimName) ?? "unknown"}`;
  }

  if (volume.projected) {
    return "projected";
  }

  if (volume.emptyDir) {
    return "emptyDir";
  }

  if (volume.downwardAPI) {
    return "downwardAPI";
  }

  return "other";
}
