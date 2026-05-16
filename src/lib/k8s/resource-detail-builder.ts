import type { ResourceDetail, ResourceKind } from "./types";
import { isPodKind } from "./resource-parser";
import type { KubernetesResource, KubernetesMetadata } from "./resource-parser";

export { type KubernetesMetadata, type KubernetesResource } from "./resource-parser";

import { buildOverviewSection, buildPortForward } from "./detail-builders/overview-builder";
import { buildPodSections } from "./detail-builders/pod-builder";
import { buildHpaSections, buildCronJobSections } from "./detail-builders/hpa-cronjob-builder";
import { buildNodeSections } from "./detail-builders/node-builder";
import { buildEventSections } from "./detail-builders/event-builder";
import { buildRoleSections, buildRoleBindingSections, buildServiceAccountSections } from "./detail-builders/rbac-builder";
import { flattenSections, extractContainerNames } from "./resource-parser";

export function buildResourceDetail(options: BuildResourceDetailOptions): ResourceDetail {
  const kindName = options.resource.kind ?? options.resourceKind?.name ?? "unknown";
  const normalizedKind = kindName.trim().toLowerCase();
  const overview = buildOverviewSection(options.resourceKind, options.resource);

  let additionalSections: ReturnType<typeof buildPodSections> = [];

  if (isPodKind(kindName)) {
    additionalSections = buildPodSections(options.resource);
  } else if (normalizedKind === "horizontalpodautoscaler") {
    additionalSections = buildHpaSections(options.resource);
  } else if (normalizedKind === "cronjob") {
    additionalSections = buildCronJobSections(options.resource);
  } else if (normalizedKind === "node") {
    additionalSections = buildNodeSections(options.resource);
  } else if (normalizedKind === "event" || normalizedKind === "events") {
    additionalSections = buildEventSections(options.resource);
  } else if (normalizedKind === "role" || normalizedKind === "clusterrole") {
    additionalSections = buildRoleSections(options.resource);
  } else if (normalizedKind === "rolebinding" || normalizedKind === "clusterrolebinding") {
    additionalSections = buildRoleBindingSections(options.resource);
  } else if (normalizedKind === "serviceaccount") {
    additionalSections = buildServiceAccountSections(options.resource);
  }

  const summarySections = [overview.section, ...additionalSections];
  const portForward = buildPortForward(options.resourceKind, options.resource);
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
    describe: options.describe,
    replicas: overview.replicas,
    portForwards: portForward.length > 0 ? portForward : undefined,
    containers: containers && containers.length > 0 ? containers : undefined,
  };
}

export interface BuildResourceDetailOptions {
  resourceKind?: ResourceKind | undefined;
  resource: KubernetesResource;
  yaml: string;
  describe?: string | undefined;
}
