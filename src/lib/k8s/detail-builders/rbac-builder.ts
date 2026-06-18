import { asArray, asRecord, asString, recordsOf } from "../resource-parser";
import type { ResourceDetailSection } from "../types";
import type { KubernetesResource } from "../resource-parser";

function asStringOrDash(value: unknown): string {
  return asString(value) ?? "-";
}

export function buildRoleSections(resource: KubernetesResource): ResourceDetailSection[] {
  const raw = asRecord(resource) ?? {};
  const rules = recordsOf(raw.rules).map((r) => {
    const verbs = asArray(r.verbs).map(asStringOrDash).join(",");
    const resources = asArray(r.resources).map(asStringOrDash).join(",");
    const apiGroups = asArray(r.apiGroups).map((g) => asString(g) ?? '""').join(",");
    return `[${apiGroups}] ${resources}: ${verbs}`;
  });

  return [{ title: "Rules", lines: rules.length > 0 ? rules : ["No rules"] }];
}

export function buildRoleBindingSections(resource: KubernetesResource): ResourceDetailSection[] {
  const raw = asRecord(resource) ?? {};
  const roleRef = asRecord(raw.roleRef);
  const refLines = roleRef
    ? [`${asString(roleRef.kind) ?? "-"} / ${asString(roleRef.name) ?? "-"}`]
    : ["No roleRef"];

  const subjects = recordsOf(raw.subjects).map((s) => {
    const ns = asString(s.namespace);
    return `${asString(s.kind) ?? "-"}  ${ns ? `${ns}/` : ""}${asString(s.name) ?? "-"}`;
  });

  return [
    { title: "RoleRef", lines: refLines },
    { title: "Subjects", lines: subjects.length > 0 ? subjects : ["No subjects"] },
  ];
}

export function buildServiceAccountSections(resource: KubernetesResource): ResourceDetailSection[] {
  const raw = asRecord(resource) ?? {};
  const secrets = recordsOf(raw.secrets).map((s) => asString(s.name) ?? "-");
  const imagePullSecrets = recordsOf(raw.imagePullSecrets).map((s) => asString(s.name) ?? "-");

  return [
    { title: "Secrets", lines: secrets.length > 0 ? secrets : ["None"] },
    ...(imagePullSecrets.length > 0 ? [{ title: "Image Pull Secrets", lines: imagePullSecrets }] : []),
  ];
}
