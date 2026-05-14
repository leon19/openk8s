import type {
  ResourceDetail,
  ResourceDetailLine,
  ResourceDetailSection,
  ResourceKind,
  ResourcePortForward,
} from "./k8s-contracts";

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

export function buildResourceDetail(options: BuildResourceDetailOptions): ResourceDetail {
  const kindName = options.resource.kind ?? options.resourceKind?.name ?? "unknown";
  const overview = buildOverviewSection({ resource: options.resource, resourceKind: options.resourceKind });
  const summarySections = [
    overview.section,
    ...(isPodKind(kindName) ? buildPodSections({ resource: options.resource }) : []),
  ];
  const portForward = buildPortForward({ resource: options.resource, resourceKind: options.resourceKind });
  const containers = isPodKind(kindName) ? extractContainerNames(options.resource.spec) : undefined;

  return {
    ref: {
      kind: kindName,
      name: options.resource.metadata?.name ?? "unknown",
      namespace: options.resource.metadata?.namespace,
    },
    summaryLines: flattenSections(summarySections),
    summarySections,
    yaml: options.yaml,
    replicas: overview.replicas,
    portForwards: portForward.length > 0 ? portForward : undefined,
    containers: containers && containers.length > 0 ? containers : undefined,
  };
}

export interface BuildResourceDetailOptions {
  resourceKind?: ResourceKind | undefined;
  resource: KubernetesResource;
  yaml: string;
}

interface BuildOverviewSectionOptions {
  resourceKind?: ResourceKind | undefined;
  resource: KubernetesResource;
}

interface BuildPodSectionsOptions {
  resource: KubernetesResource;
}

interface BuildPortForwardOptions {
  resourceKind?: ResourceKind | undefined;
  resource: KubernetesResource;
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : undefined;
}

function asString(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function asNumber(value: unknown): number | undefined {
  return typeof value === "number" ? value : undefined;
}

function asBoolean(value: unknown): boolean | undefined {
  return typeof value === "boolean" ? value : undefined;
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function summarizeLabels(labels?: Record<string, string> | undefined): string {
  const pairs = Object.entries(labels ?? {});

  if (pairs.length === 0) {
    return "none";
  }

  return pairs
    .slice(0, 6)
    .map(([key, value]) => `${key}=${value}`)
    .join(", ");
}

function summarizeIngressHosts(spec: Record<string, unknown>): string | undefined {
  const rules = asArray(spec.rules);
  const hosts = rules
    .map((rule) => asString(asRecord(rule)?.host))
    .filter((host): host is string => host !== undefined);

  return hosts.length > 0 ? hosts.join(", ") : undefined;
}

function isPodKind(kind: string): boolean {
  const normalized = kind.trim().toLowerCase();
  return normalized === "pod" || normalized === "pods";
}

function normalizeKind(kind: string): string {
  return kind.trim().toLowerCase();
}

function supportsDirectPortForward(kind: string): boolean {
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

function flattenSections(sections: ResourceDetailSection[]): string[] {
  return sections.flatMap((section) => [
    section.title,
    ...section.lines.map((line) => `  ${typeof line === "string" ? line : line.text}`),
  ]);
}

function asPort(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isInteger(value) && value > 0 && value <= 65_535) {
    return value;
  }

  if (typeof value === "string" && /^\d+$/.test(value)) {
    const parsed = Number.parseInt(value, 10);
    return parsed > 0 && parsed <= 65_535 ? parsed : undefined;
  }

  return undefined;
}

function suggestedLocalPort(remotePort: number): number {
  if (remotePort === 80) {
    return 8080;
  }

  if (remotePort === 443) {
    return 8443;
  }

  return remotePort;
}

function extractContainerPorts(specValue: unknown): number[] {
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

function extractContainerNames(specValue: unknown): string[] {
  const spec = asRecord(specValue);

  if (!spec) {
    return [];
  }

  return asArray(spec.containers)
    .map((container) => asString(asRecord(container)?.name))
    .filter((name): name is string => name !== undefined);
}

function buildPortForward(options: BuildPortForwardOptions): ResourcePortForward[] {
  const kindName = options.resource.kind ?? options.resourceKind?.name ?? "unknown";

  if (!supportsDirectPortForward(kindName)) {
    return [];
  }

  const spec = options.resource.spec ?? {};
  let remotePorts: number[];

  if (["service", "services"].includes(normalizeKind(kindName))) {
    remotePorts = asArray(spec.ports)
      .map((port) => asPort(asRecord(port)?.port))
      .filter((port): port is number => port !== undefined);
  } else if (isPodKind(kindName)) {
    remotePorts = extractContainerPorts(spec);
  } else {
    remotePorts = extractContainerPorts(asRecord(spec.template)?.spec);
  }

  return remotePorts.map((remotePort) => ({
    localPort: suggestedLocalPort(remotePort),
    remotePort,
  }));
}

function formatContainerState(value: unknown): string {
  const state = asRecord(value);

  if (!state) {
    return "waiting";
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

function formatValueFrom(value: unknown): string {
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

function buildEnvLine(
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

function formatEnvFromSource(value: unknown): string {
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

function formatProbe(value: unknown): string {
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

function formatVolumeSource(value: unknown): string {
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

function buildOverviewSection(options: BuildOverviewSectionOptions): { section: ResourceDetailSection; replicas?: number | undefined } {
  const metadata = options.resource.metadata ?? {};
  const status = options.resource.status ?? {};
  const spec = options.resource.spec ?? {};

  const lines = [
    `kind: ${options.resource.kind ?? options.resourceKind?.name ?? "unknown"}`,
    `apiVersion: ${options.resource.apiVersion ?? "unknown"}`,
    `name: ${metadata.name ?? "unknown"}`,
    `namespace: ${metadata.namespace ?? (options.resourceKind?.namespaced ? "default" : "cluster")}`,
    `created: ${metadata.creationTimestamp ?? "unknown"}`,
    `labels: ${summarizeLabels(metadata.labels)}`,
  ];

  const replicas = asNumber(spec.replicas);
  if (replicas !== undefined) {
    lines.push(`replicas: ${replicas}`);
  }

  const readyReplicas = asNumber(status.readyReplicas);
  if (readyReplicas !== undefined) {
    lines.push(`readyReplicas: ${readyReplicas}`);
  }

  const phase = asString(status.phase);
  if (phase) {
    lines.push(`phase: ${phase}`);
  }

  const qosClass = asString(status.qosClass);
  if (qosClass) {
    lines.push(`qos: ${qosClass}`);
  }

  const clusterIP = asString(spec.clusterIP);
  if (clusterIP) {
    lines.push(`clusterIP: ${clusterIP}`);
  }

  const nodeName = asString(spec.nodeName);
  if (nodeName) {
    lines.push(`node: ${nodeName}`);
  }

  const podIP = asString(status.podIP);
  if (podIP) {
    lines.push(`podIP: ${podIP}`);
  }

  const hostIP = asString(status.hostIP);
  if (hostIP) {
    lines.push(`hostIP: ${hostIP}`);
  }

  const serviceAccount = asString(spec.serviceAccountName);
  if (serviceAccount) {
    lines.push(`serviceAccount: ${serviceAccount}`);
  }

  const completions = asNumber(status.succeeded);
  if (completions !== undefined) {
    lines.push(`succeeded: ${completions}`);
  }

  const ingressHosts = summarizeIngressHosts(spec);
  if (ingressHosts) {
    lines.push(`hosts: ${ingressHosts}`);
  }

  return {
    section: { title: "Overview", lines },
    replicas,
  };
}

function buildPodSections(options: BuildPodSectionsOptions): ResourceDetailSection[] {
  const spec = options.resource.spec ?? {};
  const status = options.resource.status ?? {};

  const containerStatuses = new Map(
    asArray(status.containerStatuses)
      .map((entry) => asRecord(entry))
      .filter((entry): entry is Record<string, unknown> => Boolean(entry && asString(entry.name)))
      .map((entry) => [asString(entry.name) ?? "", entry]),
  );

  const containers = asArray(spec.containers)
    .map((entry) => asRecord(entry))
    .filter((entry): entry is Record<string, unknown> => entry !== undefined);

  const containerLines = containers.map((container) => {
    const name = asString(container.name) ?? "container";
    const statusEntry = containerStatuses.get(name);
    const ready = asBoolean(statusEntry?.ready);
    const restartCount = asNumber(statusEntry?.restartCount);

    return `${name}  image ${asString(container.image) ?? "-"}  ready ${ready === undefined ? "-" : ready ? "yes" : "no"}  restarts ${restartCount ?? 0}  state ${formatContainerState(statusEntry?.state)}`;
  });

  const environmentLines = containers.flatMap((container) => {
    const containerName = asString(container.name) ?? "container";
    const envLines = asArray(container.env)
      .map((entry) => asRecord(entry))
      .filter((entry): entry is Record<string, unknown> => entry !== undefined)
      .map((entry, index) => {
        const name = asString(entry.name) ?? "ENV";
        const value = asString(entry.value);
        const valueFrom = asRecord(entry.valueFrom);
        const secretKeyRef = asRecord(valueFrom?.secretKeyRef);

        if (secretKeyRef) {
          const secretName = asString(secretKeyRef.name) ?? "unknown";
          const secretKey = asString(secretKeyRef.key) ?? "key";
          const secretRefText = `secret:${secretName}/${secretKey}`;
          return buildEnvLine(
            `${containerName}:env:${name}:${index}`,
            `${name}=*****`,
            `${name}=${secretRefText}`,
            { name: secretName, key: secretKey },
          );
        }

        return buildEnvLine(`${containerName}:env:${name}:${index}`, `${name}=${value ?? formatValueFrom(entry.valueFrom)}`);
      });

    const envFromLines = asArray(container.envFrom)
      .map((entry) => asRecord(entry))
      .filter((entry): entry is Record<string, unknown> => entry !== undefined)
      .map((entry, index) => {
        const secretRef = asRecord(entry.secretRef);

        if (secretRef) {
          const secretName = asString(secretRef.name) ?? "unknown";
          // envFrom imports ALL keys from the referenced Secret as individual env vars
          return buildEnvLine(
            `${containerName}:envfrom:secret:${index}`,
            `envFrom: secret/${secretName} → *****`,
            `envFrom: secret/${secretName} (all keys imported)`,
            { name: secretName },
          );
        }

        return buildEnvLine(`${containerName}:envfrom:${index}`, `envFrom: ${formatEnvFromSource(entry)}`);
      });

    return [...envLines, ...envFromLines];
  });

  const portLines = containers.flatMap((container) => {
    const containerName = asString(container.name) ?? "container";

    return asArray(container.ports)
      .map((entry) => asRecord(entry))
      .filter((entry): entry is Record<string, unknown> => entry !== undefined)
      .map((entry) => {
        const port = entry.containerPort ?? "?";
        const protocol = asString(entry.protocol) ?? "TCP";
        const hostPort = entry.hostPort ? ` host ${entry.hostPort}` : "";
        return `${containerName}: ${String(port)}/${protocol}${hostPort}`;
      });
  });

  const mountLines = containers.flatMap((container) => {
    const containerName = asString(container.name) ?? "container";

    return asArray(container.volumeMounts)
      .map((entry) => asRecord(entry))
      .filter((entry): entry is Record<string, unknown> => entry !== undefined)
      .map((entry) => {
        const mountPath = asString(entry.mountPath) ?? "?";
        const mountName = asString(entry.name) ?? "volume";
        return `${containerName}: ${mountPath} <- ${mountName}${asBoolean(entry.readOnly) ? " (ro)" : ""}`;
      });
  });

  const probeLines = containers.map((container) => {
    const containerName = asString(container.name) ?? "container";
    return `${containerName}: readiness ${formatProbe(container.readinessProbe)} | liveness ${formatProbe(container.livenessProbe)} | startup ${formatProbe(container.startupProbe)}`;
  });

  const conditionLines = asArray(status.conditions)
    .map((entry) => asRecord(entry))
    .filter((entry): entry is Record<string, unknown> => entry !== undefined)
    .map((entry) => {
      const type = asString(entry.type) ?? "Condition";
      const conditionStatus = asString(entry.status) ?? "Unknown";
      const transition = asString(entry.lastTransitionTime) ?? "unknown";
      return `${type}: ${conditionStatus}  transitioned ${transition}`;
    });

  const volumeLines = asArray(spec.volumes)
    .map((entry) => asRecord(entry))
    .filter((entry): entry is Record<string, unknown> => entry !== undefined)
    .map((entry) => `${asString(entry.name) ?? "volume"}: ${formatVolumeSource(entry)}`);

  return [
    { title: "Containers", lines: containerLines.length > 0 ? containerLines : ["No containers"] },
    {
      title: "Environment",
      lines: environmentLines.length > 0 ? environmentLines : ["No environment variables or imports"],
    },
    { title: "Ports", lines: portLines.length > 0 ? portLines : ["No declared ports"] },
    { title: "Volume Mounts", lines: mountLines.length > 0 ? mountLines : ["No volume mounts"] },
    { title: "Probes", lines: probeLines.length > 0 ? probeLines : ["No probes configured"] },
    { title: "Conditions", lines: conditionLines.length > 0 ? conditionLines : ["No conditions reported"] },
    { title: "Volumes", lines: volumeLines.length > 0 ? volumeLines : ["No volumes"] },
  ];
}
