import { asArray, asRecord, asString } from "../resource-parser";
import type { ResourceDetailSection } from "../types";
import type { KubernetesResource } from "../resource-parser";

export function buildRoleSections(resource: KubernetesResource): ResourceDetailSection[] {
  const raw = resource as unknown as Record<string, unknown>;
  const rules = asArray(raw.rules)
    .map((r) => asRecord(r))
    .filter((r): r is Record<string, unknown> => r !== undefined)
    .map((r) => {
      const verbs = asArray(r.verbs).map((v) => String(v)).join(",");
      const resources = asArray(r.resources).map((res) => String(res)).join(",");
      const apiGroups = asArray(r.apiGroups).map((g) => String(g) || '""').join(",");
      return `[${apiGroups}] ${resources}: ${verbs}`;
    });

  return [{ title: "Rules", lines: rules.length > 0 ? rules : ["No rules"] }];
}

export function buildRoleBindingSections(resource: KubernetesResource): ResourceDetailSection[] {
  const raw = resource as unknown as Record<string, unknown>;
  const roleRef = asRecord(raw.roleRef);
  const refLines = roleRef
    ? [`${asString(roleRef.kind) ?? "-"} / ${asString(roleRef.name) ?? "-"}`]
    : ["No roleRef"];

  const subjects = asArray(raw.subjects)
    .map((s) => asRecord(s))
    .filter((s): s is Record<string, unknown> => s !== undefined)
    .map((s) => {
      const ns = asString(s.namespace);
      return `${asString(s.kind) ?? "-"}  ${ns ? `${ns}/` : ""}${asString(s.name) ?? "-"}`;
    });

  return [
    { title: "RoleRef", lines: refLines },
    { title: "Subjects", lines: subjects.length > 0 ? subjects : ["No subjects"] },
  ];
}

export function buildServiceAccountSections(resource: KubernetesResource): ResourceDetailSection[] {
  const raw = resource as unknown as Record<string, unknown>;
  const secrets = asArray(raw.secrets)
    .map((s) => asRecord(s))
    .filter((s): s is Record<string, unknown> => s !== undefined)
    .map((s) => asString(s.name) ?? "-");

  const imagePullSecrets = asArray(raw.imagePullSecrets)
    .map((s) => asRecord(s))
    .filter((s): s is Record<string, unknown> => s !== undefined)
    .map((s) => asString(s.name) ?? "-");

  return [
    { title: "Secrets", lines: secrets.length > 0 ? secrets : ["None"] },
    ...(imagePullSecrets.length > 0 ? [{ title: "Image Pull Secrets", lines: imagePullSecrets }] : []),
  ];
}
