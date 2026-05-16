import { asArray, asRecord, asString } from "../resource-parser";
import type { ResourceDetailSection } from "../types";
import type { KubernetesResource } from "../resource-parser";

export function buildNodeSections(resource: KubernetesResource): ResourceDetailSection[] {
  const status = resource.status ?? {};
  const raw = resource as unknown as Record<string, unknown>;

  const nodeInfo = (status.nodeInfo ?? {}) as Record<string, unknown>;
  const capacity = (status.capacity ?? {}) as Record<string, unknown>;
  const allocatable = (status.allocatable ?? {}) as Record<string, unknown>;

  const infoLines = [
    `kubeletVersion: ${String(nodeInfo.kubeletVersion ?? "-")}`,
    `containerRuntime: ${String(nodeInfo.containerRuntimeVersion ?? "-")}`,
    `osImage: ${String(nodeInfo.osImage ?? "-")}`,
    `architecture: ${String(nodeInfo.architecture ?? "-")}`,
  ];

  const capacityLines = Object.entries(capacity).map(([k, v]) => {
    const alloc = allocatable[k];
    return alloc !== undefined ? `${k}: ${String(v)} (allocatable: ${String(alloc)})` : `${k}: ${String(v)}`;
  });

  const conditions = asArray(status.conditions)
    .map((c) => asRecord(c))
    .filter((c): c is Record<string, unknown> => c !== undefined)
    .map((c) => `${asString(c.type) ?? "Condition"}: ${asString(c.status) ?? "-"}  ${asString(c.reason) ?? ""}`);

  const taints = asArray((raw.spec as Record<string, unknown> | undefined)?.taints)
    .map((t) => asRecord(t))
    .filter((t): t is Record<string, unknown> => t !== undefined)
    .map((t) => `${asString(t.key) ?? "key"}:${asString(t.effect) ?? "NoSchedule"}${t.value ? `=${String(t.value)}` : ""}`);

  return [
    { title: "Node Info", lines: infoLines },
    ...(capacityLines.length > 0 ? [{ title: "Capacity / Allocatable", lines: capacityLines }] : []),
    ...(conditions.length > 0 ? [{ title: "Conditions", lines: conditions }] : []),
    ...(taints.length > 0 ? [{ title: "Taints", lines: taints }] : []),
  ];
}
