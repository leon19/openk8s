import { asArray, asRecord, asString } from "../resource-parser";
import type { ResourceDetailSection } from "../types";
import type { KubernetesResource } from "../resource-parser";

export function buildNodeSections(resource: KubernetesResource): ResourceDetailSection[] {
  const status = resource.status ?? {};
  const spec = asRecord(resource.spec) ?? {};

  const nodeInfo = asRecord(status.nodeInfo) ?? {};
  const capacity = asRecord(status.capacity) ?? {};
  const allocatable = asRecord(status.allocatable) ?? {};

  const infoLines = [
    `kubeletVersion: ${asString(nodeInfo.kubeletVersion) ?? "-"}`,
    `containerRuntime: ${asString(nodeInfo.containerRuntimeVersion) ?? "-"}`,
    `osImage: ${asString(nodeInfo.osImage) ?? "-"}`,
    `architecture: ${asString(nodeInfo.architecture) ?? "-"}`,
  ];

  const capacityLines = Object.entries(capacity).map(([k, v]) => {
    const alloc = allocatable[k];
    return alloc !== undefined ? `${k}: ${String(v)} (allocatable: ${String(alloc)})` : `${k}: ${String(v)}`;
  });

  const conditions = asArray(status.conditions)
    .map((c) => asRecord(c))
    .filter((c): c is Record<string, unknown> => c !== undefined)
    .map((c) => {
      const type = asString(c.type) ?? "Condition";
      const conditionStatus = asString(c.status) ?? "-";
      const reason = asString(c.reason);
      return reason ? `${type}: ${conditionStatus}  ${reason}` : `${type}: ${conditionStatus}`;
    });

  // kubectl convention: key=value:effect (or key:effect when value-less)
  const taints = asArray(spec.taints)
    .map((t) => asRecord(t))
    .filter((t): t is Record<string, unknown> => t !== undefined)
    .map((t) => {
      const key = asString(t.key) ?? "key";
      const effect = asString(t.effect) ?? "NoSchedule";
      const value = asString(t.value);
      return value ? `${key}=${value}:${effect}` : `${key}:${effect}`;
    });

  return [
    { title: "Node Info", lines: infoLines },
    ...(capacityLines.length > 0 ? [{ title: "Capacity / Allocatable", lines: capacityLines }] : []),
    ...(conditions.length > 0 ? [{ title: "Conditions", lines: conditions }] : []),
    ...(taints.length > 0 ? [{ title: "Taints", lines: taints }] : []),
  ];
}
