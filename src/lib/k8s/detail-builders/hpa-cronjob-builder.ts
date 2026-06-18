import { asArray, asBoolean, asNumber, asRecord, asString, recordsOf } from "../resource-parser";
import type { ResourceDetailSection } from "../types";
import type { KubernetesResource } from "../resource-parser";

function asStringOrDash(value: unknown): string {
  return asString(value) ?? "-";
}

export function buildHpaSections(resource: KubernetesResource): ResourceDetailSection[] {
  const spec = resource.spec ?? {};
  const status = resource.status ?? {};

  const scaleTargetRef = asRecord(spec.scaleTargetRef) ?? {};
  const lines = [
    `scaleTargetRef: ${asStringOrDash(scaleTargetRef.kind)}/${asStringOrDash(scaleTargetRef.name)}`,
    `minReplicas: ${asNumber(spec.minReplicas) ?? "-"}`,
    `maxReplicas: ${asNumber(spec.maxReplicas) ?? "-"}`,
    `currentReplicas: ${asNumber(status.currentReplicas) ?? "-"}`,
    `desiredReplicas: ${asNumber(status.desiredReplicas) ?? "-"}`,
  ];

  const conditions = recordsOf(status.conditions).map((c) => {
    const message = asString(c.message);
    return `${asStringOrDash(c.type)}: ${asStringOrDash(c.status)}${message ? ` — ${message}` : ""}`;
  });

  const metrics = recordsOf(status.currentMetrics).map((m) => {
    const type = asString(m.type) ?? "metric";
    const resource = asRecord(m.resource);
    if (resource) {
      const current = asRecord(resource.current);
      const value = current?.averageUtilization ?? current?.averageValue;
      const label = current?.averageUtilization !== undefined ? `${value}%` : asStringOrDash(value);
      return `${type}/${asStringOrDash(resource.name)}: ${label}`;
    }
    return type;
  });

  return [
    { title: "HPA", lines },
    ...(conditions.length > 0 ? [{ title: "Conditions", lines: conditions }] : []),
    ...(metrics.length > 0 ? [{ title: "Current Metrics", lines: metrics }] : []),
  ];
}

export function buildCronJobSections(resource: KubernetesResource): ResourceDetailSection[] {
  const spec = resource.spec ?? {};
  const status = resource.status ?? {};

  const activeJobs = asArray(status.active).map((j) => {
    const ref = asRecord(j);
    return ref ? `${asStringOrDash(ref.kind) ?? "Job"}/${asStringOrDash(ref.name)}` : "-";
  });

  const lines = [
    `schedule: ${asStringOrDash(spec.schedule)}`,
    `suspend: ${asBoolean(spec.suspend) ?? false}`,
    `lastScheduleTime: ${asStringOrDash(status.lastScheduleTime)}`,
    `concurrencyPolicy: ${asStringOrDash(spec.concurrencyPolicy) ?? "Allow"}`,
    `successfulJobsHistoryLimit: ${asNumber(spec.successfulJobsHistoryLimit) ?? "-"}`,
    `failedJobsHistoryLimit: ${asNumber(spec.failedJobsHistoryLimit) ?? "-"}`,
    ...(activeJobs.length > 0 ? [`active: ${activeJobs.join(", ")}`] : []),
  ];

  return [{ title: "CronJob", lines }];
}
