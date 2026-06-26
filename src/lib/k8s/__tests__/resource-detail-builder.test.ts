import { describe, expect, test } from "bun:test";
import { buildResourceDetail } from "../resource-detail-builder";
import type { ResourceKind } from "../types";

const defaultKind: ResourceKind = { name: "pods", namespaced: true, shortNames: ["po"] };

const metadata = { name: "test-pod", namespace: "default", creationTimestamp: "2024-01-01T00:00:00Z", labels: { app: "test" } };

describe("buildResourceDetail", () => {
  test("builds overview section for any resource", () => {
    const detail = buildResourceDetail({
      resourceKind: defaultKind,
      resource: { apiVersion: "v1", kind: "Pod", metadata },
      yaml: "apiVersion: v1\nkind: Pod",
    });

    expect(detail.ref.kind).toBe("Pod");
    expect(detail.ref.name).toBe("test-pod");
    expect(detail.yaml).toContain("apiVersion: v1");
    expect(detail.summarySections[0]?.title).toBe("Overview");
  });

  test("builds pod sections", () => {
    const detail = buildResourceDetail({
      resourceKind: defaultKind,
      resource: {
        apiVersion: "v1",
        kind: "Pod",
        metadata,
        spec: {
          containers: [
            { name: "nginx", image: "nginx:1.25", ports: [{ containerPort: 80 }] },
          ],
        },
        status: { phase: "Running", containerStatuses: [{ name: "nginx", ready: true, restartCount: 0, state: { running: {} } }] },
      },
      yaml: "",
    });

    expect(detail.containers).toEqual(["nginx"]);
    expect(detail.summarySections.some((s) => s.title === "Containers")).toBe(true);
    expect(detail.summarySections.some((s) => s.title === "Ports")).toBe(true);
  });

  test("builds HPA sections", () => {
    const detail = buildResourceDetail({
      resourceKind: { name: "horizontalpodautoscalers", namespaced: true, shortNames: ["hpa"] },
      resource: {
        apiVersion: "autoscaling/v2",
        kind: "HorizontalPodAutoscaler",
        metadata,
        spec: { scaleTargetRef: { kind: "Deployment", name: "web" }, minReplicas: 1, maxReplicas: 10 },
        status: { currentReplicas: 3, desiredReplicas: 5 },
      },
      yaml: "",
    });

    expect(detail.summarySections.some((s) => s.title === "HPA")).toBe(true);
    expect(detail.summarySections.some((s) => s.lines.some((l) => typeof l === "string" && l.includes("minReplicas: 1")))).toBe(true);
    expect(detail.summarySections.some((s) => s.lines.some((l) => typeof l === "string" && l.includes("maxReplicas: 10")))).toBe(true);
  });

  test("builds CronJob sections", () => {
    const detail = buildResourceDetail({
      resourceKind: { name: "cronjobs", namespaced: true, shortNames: ["cj"] },
      resource: {
        apiVersion: "batch/v1",
        kind: "CronJob",
        metadata,
        spec: { schedule: "*/5 * * * *" },
        status: {},
      },
      yaml: "",
    });

    expect(detail.summarySections.some((s) => s.title === "CronJob")).toBe(true);
    expect(detail.summarySections.some((s) => s.lines.some((l) => typeof l === "string" && l.includes("schedule")))).toBe(true);
  });

  test("builds Node sections", () => {
    const detail = buildResourceDetail({
      resourceKind: { name: "nodes", namespaced: false, shortNames: ["no"] },
      resource: {
        apiVersion: "v1",
        kind: "Node",
        metadata: { name: "node-1", creationTimestamp: "2024-01-01T00:00:00Z", labels: {} },
        status: {
          nodeInfo: { kubeletVersion: "v1.28" },
          capacity: { cpu: "4", memory: "16Gi" },
          allocatable: { cpu: "3", memory: "14Gi" },
        },
        spec: {},
      },
      yaml: "",
    });

    expect(detail.summarySections.some((s) => s.title === "Node Info")).toBe(true);
    expect(detail.summarySections.some((s) => s.title === "Capacity / Allocatable")).toBe(true);
  });

  test("builds Event sections", () => {
    const detail = buildResourceDetail({
      resourceKind: { name: "events", namespaced: false, shortNames: ["ev"] },
      resource: {
        apiVersion: "v1",
        kind: "Event",
        metadata: { name: "test-event", creationTimestamp: "2024-01-01T00:00:00Z" },
        type: "Warning",
        reason: "BackOff",
        message: "Back-off restarting",
        involvedObject: { kind: "Pod", name: "web", namespace: "default" },
      },
      yaml: "",
    });

    expect(detail.summarySections.some((s) => s.title === "Event")).toBe(true);
    expect(detail.summarySections.some((s) => s.lines.some((l) => typeof l === "string" && l.includes("BackOff")))).toBe(true);
  });

  test("builds Role sections", () => {
    const detail = buildResourceDetail({
      resourceKind: { name: "roles", namespaced: true, shortNames: [] },
      resource: {
        apiVersion: "rbac.authorization.k8s.io/v1",
        kind: "Role",
        metadata: { name: "pod-reader", namespace: "default", creationTimestamp: "2024-01-01T00:00:00Z" },
        rules: [
          { apiGroups: [""], resources: ["pods"], verbs: ["get", "watch", "list"] },
        ],
      },
      yaml: "",
    });

    expect(detail.summarySections.some((s) => s.title === "Rules")).toBe(true);
  });

  test("builds RoleBinding sections", () => {
    const detail = buildResourceDetail({
      resourceKind: { name: "rolebindings", namespaced: true, shortNames: [] },
      resource: {
        apiVersion: "rbac.authorization.k8s.io/v1",
        kind: "RoleBinding",
        metadata: { name: "admin-binding", namespace: "default", creationTimestamp: "2024-01-01T00:00:00Z" },
        roleRef: { kind: "Role", name: "admin" },
        subjects: [{ kind: "User", name: "jane" }],
      },
      yaml: "",
    });

    expect(detail.summarySections.some((s) => s.title === "RoleRef")).toBe(true);
    expect(detail.summarySections.some((s) => s.title === "Subjects")).toBe(true);
  });

  test("builds ServiceAccount sections", () => {
    const detail = buildResourceDetail({
      resourceKind: { name: "serviceaccounts", namespaced: true, shortNames: ["sa"] },
      resource: {
        apiVersion: "v1",
        kind: "ServiceAccount",
        metadata: { name: "default", namespace: "default", creationTimestamp: "2024-01-01T00:00:00Z" },
        secrets: [{ name: "default-token-abc" }],
      },
      yaml: "",
    });

    expect(detail.summarySections.some((s) => s.title === "Secrets")).toBe(true);
  });

  test("handles unknown kind gracefully", () => {
    const detail = buildResourceDetail({
      resourceKind: { name: "configmaps", namespaced: true, shortNames: ["cm"] },
      resource: {
        apiVersion: "v1",
        kind: "ConfigMap",
        metadata: { name: "my-config", namespace: "default", creationTimestamp: "2024-01-01T00:00:00Z", labels: {} },
      },
      yaml: "",
    });

    expect(detail.ref.kind).toBe("ConfigMap");
    expect(detail.summarySections).toHaveLength(1);
    expect(detail.summarySections[0]?.title).toBe("Overview");
  });

  test("includes port forwards for pod resources", () => {
    const detail = buildResourceDetail({
      resourceKind: defaultKind,
      resource: {
        apiVersion: "v1",
        kind: "Pod",
        metadata,
        spec: { containers: [{ name: "nginx", ports: [{ containerPort: 80 }] }] },
        status: { phase: "Running" },
      },
      yaml: "",
    });

    expect(detail.portForwards).toBeDefined();
    expect(detail.portForwards).toHaveLength(1);
    expect(detail.portForwards![0]?.remotePort).toBe(80);
  });

  test("handles missing metadata gracefully", () => {
    const detail = buildResourceDetail({
      resourceKind: defaultKind,
      resource: { kind: "Pod" },
      yaml: "",
    });

    expect(detail.ref.name).toBe("unknown");
    expect(detail.ref.namespace).toBeUndefined();
  });
});
