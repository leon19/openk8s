import { asArray, asBoolean, asNumber, asRecord, asString } from "../resource-parser";
import type { ResourceDetailSection } from "../types";
import type { KubernetesResource } from "../resource-parser";

export function buildHpaSections(resource: KubernetesResource): ResourceDetailSection[] {
  const spec = resource.spec ?? {};
  const status = resource.status ?? {};

  const scaleTargetRef = (spec.scaleTargetRef ?? {}) as Record<string, unknown>;
  const lines = [
    `scaleTargetRef: ${String(scaleTargetRef.kind ?? "-")}/${String(scaleTargetRef.name ?? "-")}`,
    `minReplicas: ${String(spec.minReplicas ?? "-")}`,
    `maxReplicas: ${String(spec.maxReplicas ?? "-")}`,
    `currentReplicas: ${String(status.currentReplicas ?? "-")}`,
    `desiredReplicas: ${String(status.desiredReplicas ?? "-")}`,
  ];

  const conditions = asArray(status.conditions)
    .map((c) => asRecord(c))
    .filter((c): c is Record<string, unknown> => c !== undefined)
    .map((c) => `${asString(c.type) ?? "Condition"}: ${asString(c.status) ?? "-"} — ${asString(c.message) ?? ""}`);

  const metrics = asArray(status.currentMetrics)
    .map((m) => asRecord(m))
    .filter((m): m is Record<string, unknown> => m !== undefined)
    .map((m) => {
      const type = asString(m.type) ?? "metric";
      const resource = asRecord(m.resource);
      if (resource) {
        const current = asRecord(resource.current);
        return `${type}/${String(resource.name ?? "-")}: ${String(current?.averageUtilization ?? current?.averageValue ?? "-")}`;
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
    return ref ? `${String(ref.kind ?? "Job")}/${String(ref.name ?? "-")}` : "-";
  });

  const lines = [
    `schedule: ${asString(spec.schedule) ?? "-"}`,
    `suspend: ${String(asBoolean(spec.suspend) ?? false)}`,
    `lastScheduleTime: ${asString(status.lastScheduleTime as unknown) ?? "-"}`,
    `concurrencyPolicy: ${asString(spec.concurrencyPolicy) ?? "-"}`,
    `successfulJobsHistoryLimit: ${String(asNumber(spec.successfulJobsHistoryLimit) ?? "-")}`,
    `failedJobsHistoryLimit: ${String(asNumber(spec.failedJobsHistoryLimit) ?? "-")}`,
    ...(activeJobs.length > 0 ? [`active: ${activeJobs.join(", ")}`] : []),
  ];

  return [{ title: "CronJob", lines }];
}
