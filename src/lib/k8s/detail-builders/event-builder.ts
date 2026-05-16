import type { ResourceDetailSection } from "../types";
import type { KubernetesResource } from "../resource-parser";

export function buildEventSections(resource: KubernetesResource): ResourceDetailSection[] {
  const raw = resource as unknown as Record<string, unknown>;
  const involvedObject = (raw.involvedObject ?? {}) as Record<string, unknown>;
  const source = (raw.source ?? {}) as Record<string, unknown>;

  const lines = [
    `type: ${String(raw.type ?? "-")}`,
    `reason: ${String(raw.reason ?? "-")}`,
    `message: ${String(raw.message ?? "-")}`,
    `count: ${String(raw.count ?? "-")}`,
    `firstTimestamp: ${String(raw.firstTimestamp ?? "-")}`,
    `lastTimestamp: ${String(raw.lastTimestamp ?? "-")}`,
    `source: ${String(source.component ?? raw.reportingComponent ?? "-")}`,
    `involvedObject: ${String(involvedObject.kind ?? "-")}/${String(involvedObject.name ?? "-")}  ns: ${String(involvedObject.namespace ?? "-")}`,
  ];

  return [{ title: "Event", lines }];
}
