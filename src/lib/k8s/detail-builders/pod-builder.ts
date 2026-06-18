import {
  asArray, asBoolean, asNumber, asRecord, asString,
  buildEnvLine, formatContainerState, formatEnvFromSource,
  formatProbe, formatValueFrom, formatVolumeSource,
} from "../resource-parser";
import { formatAge } from "../k8s-format";
import type { ResourceDetailSection } from "../types";
import type { KubernetesResource } from "../resource-parser";

interface ContainerInfo {
  record: Record<string, unknown>;
  isInit: boolean;
  statusEntry: Record<string, unknown> | undefined;
}

function collectContainers(spec: Record<string, unknown>, status: Record<string, unknown>): ContainerInfo[] {
  const statusMap = new Map<string, Record<string, unknown>>();
  for (const key of ["containerStatuses", "initContainerStatuses"] as const) {
    for (const entry of asArray(status[key]).map(asRecord)) {
      if (entry && asString(entry.name)) {
        statusMap.set(asString(entry.name) ?? "", entry);
      }
    }
  }

  const collect = (field: string, isInit: boolean): ContainerInfo[] =>
    asArray(spec[field])
      .map(asRecord)
      .filter((entry): entry is Record<string, unknown> => entry !== undefined)
      .map((record) => {
        const name = asString(record.name) ?? "";
        return { record, isInit, statusEntry: statusMap.get(name) };
      });

  return [...collect("initContainers", true), ...collect("containers", false)];
}

function containerLabel(info: ContainerInfo): string {
  const name = asString(info.record.name) ?? "container";
  return info.isInit ? `${name} (init)` : name;
}

export function buildPodSections(resource: KubernetesResource): ResourceDetailSection[] {
  const spec = resource.spec ?? {};
  const status = resource.status ?? {};
  const containers = collectContainers(spec, status);

  const containerLines = containers.map((info) => {
    const name = containerLabel(info);
    const statusEntry = info.statusEntry;
    const ready = asBoolean(statusEntry?.ready);
    const restartCount = asNumber(statusEntry?.restartCount);

    return `${name}  image ${asString(info.record.image) ?? "-"}  ready ${ready === undefined ? "-" : ready ? "yes" : "no"}  restarts ${restartCount ?? 0}  state ${formatContainerState(statusEntry?.state)}`;
  });

  const environmentLines = containers.flatMap((info) => {
    const containerName = containerLabel(info);
    const container = info.record;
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

  const portLines = containers.flatMap((info) => {
    const containerName = containerLabel(info);
    const container = info.record;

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

  const mountLines = containers.flatMap((info) => {
    const containerName = containerLabel(info);
    const container = info.record;

    return asArray(container.volumeMounts)
      .map((entry) => asRecord(entry))
      .filter((entry): entry is Record<string, unknown> => entry !== undefined)
      .map((entry) => {
        const mountPath = asString(entry.mountPath) ?? "?";
        const mountName = asString(entry.name) ?? "volume";
        return `${containerName}: ${mountPath} <- ${mountName}${asBoolean(entry.readOnly) ? " (ro)" : ""}`;
      });
  });

  const probeLines = containers.map((info) => {
    const containerName = containerLabel(info);
    const container = info.record;
    return `${containerName}: readiness ${formatProbe(container.readinessProbe)} | liveness ${formatProbe(container.livenessProbe)} | startup ${formatProbe(container.startupProbe)}`;
  });

  const conditionLines = asArray(status.conditions)
    .map((entry) => asRecord(entry))
    .filter((entry): entry is Record<string, unknown> => entry !== undefined)
    .map((entry) => {
      const type = asString(entry.type) ?? "Condition";
      const conditionStatus = asString(entry.status) ?? "Unknown";
      const transition = formatAge(asString(entry.lastTransitionTime));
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
