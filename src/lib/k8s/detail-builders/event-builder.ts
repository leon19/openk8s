import { asRecord, asString } from "../resource-parser";
import { formatAge } from "../k8s-format";
import type { ResourceDetailSection } from "../types";
import type { KubernetesResource } from "../resource-parser";

function asStringOrDash(value: unknown): string {
  return asString(value) ?? "-";
}

export function buildEventObjectSections(resource: KubernetesResource): ResourceDetailSection[] {
  const raw = asRecord(resource) ?? {};
  const involvedObject = asRecord(raw.involvedObject) ?? {};
  const source = asRecord(raw.source) ?? {};

  const lines = [
    `type: ${asStringOrDash(raw.type)}`,
    `reason: ${asStringOrDash(raw.reason)}`,
    `message: ${asStringOrDash(raw.message)}`,
    `count: ${asStringOrDash(raw.count)}`,
    `firstTimestamp: ${formatAge(asString(raw.firstTimestamp))}`,
    `lastTimestamp: ${formatAge(asString(raw.lastTimestamp))}`,
    `source: ${asStringOrDash(source.component ?? raw.reportingComponent)}`,
    `involvedObject: ${asStringOrDash(involvedObject.kind)}/${asStringOrDash(involvedObject.name)}  ns: ${asStringOrDash(involvedObject.namespace)}`,
  ];

  return [{ title: "Event", lines }];
}
