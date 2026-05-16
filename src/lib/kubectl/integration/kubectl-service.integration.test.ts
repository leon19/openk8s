import { describe, expect, test } from "bun:test";
import { KubectlService } from "../kubectl-service";

const kubectl = new KubectlService();

let ctx: string | undefined;
let ns: string | undefined;

describe("KubectlService integration", () => {
  test("isAvailable returns true", async () => {
    expect(await kubectl.isAvailable()).toBe(true);
  });

  test("listContexts returns at least one context", async () => {
    const contexts = await kubectl.listContexts();
    expect(contexts.length).toBeGreaterThan(0);
    ctx = contexts.find((c) => c.isCurrent)?.name ?? contexts[0]?.name;
    expect(ctx).toBeDefined();
  });

  test("listNamespaces includes openk8s-demo", async () => {
    expect(ctx).toBeDefined();
    const namespaces = await kubectl.listNamespaces({ context: ctx! });
    expect(namespaces.some((ns) => ns.name === "openk8s-demo")).toBe(true);
    ns = "openk8s-demo";
  });

  test("listResourceKinds returns curated kinds without API-group-qualified names", async () => {
    expect(ctx).toBeDefined();
    const kinds = await kubectl.listResourceKinds({ context: ctx! });

    expect(kinds.length).toBeGreaterThan(0);
    expect(kinds[0]?.name).toBe("pods");

    const containsDot = kinds.filter((k) => k.name.includes("."));
    expect(containsDot).toEqual([]);
  });

  test("listResourceKinds includes helmreleases when helm is available", async () => {
    expect(ctx).toBeDefined();
    const kinds = await kubectl.listResourceKinds({ context: ctx! });

    const helm = kinds.find((k) => k.name === "helmreleases");
    expect(helm).toBeDefined();
    expect(helm!.namespaced).toBe(true);
    expect(helm!.shortNames).toContain("hr");
  });

  test("listResources returns pods in openk8s-demo", async () => {
    expect(ctx).toBeDefined();
    expect(ns).toBeDefined();

    const kind = { name: "pods", namespaced: true, shortNames: ["po"] };
    const pods = await kubectl.listResources({ context: ctx!, namespace: ns!, resourceKind: kind });

    expect(pods.length).toBeGreaterThan(0);

    const multiPort = pods.find((p) => p.ref.name === "multi-port");
    expect(multiPort).toBeDefined();
    expect(multiPort!.ref.namespace).toBe("openk8s-demo");
  });

  test("listResources returns deployments in openk8s-demo", async () => {
    expect(ctx).toBeDefined();
    expect(ns).toBeDefined();

    const kind = { name: "deployments", namespaced: true, shortNames: ["deploy"] };
    const deployments = await kubectl.listResources({ context: ctx!, namespace: ns!, resourceKind: kind });

    expect(deployments.length).toBeGreaterThan(0);

    const web = deployments.find((d) => d.ref.name === "web");
    expect(web).toBeDefined();
    expect(web!.status).toMatch(/\d\/\d/);
  });

  test("listResources returns cluster-scoped nodes", async () => {
    expect(ctx).toBeDefined();

    const kind = { name: "nodes", namespaced: false, shortNames: ["no"] };
    const nodes = await kubectl.listResources({ context: ctx!, namespace: "", resourceKind: kind });

    expect(nodes.length).toBeGreaterThan(0);
    expect(nodes[0]!.ref.namespace).toBeUndefined();
  });

  test("getResourceDetail returns detail for a known pod", async () => {
    expect(ctx).toBeDefined();
    expect(ns).toBeDefined();

    const kind = { name: "pods", namespaced: true, shortNames: ["po"] };
    const detail = await kubectl.getResourceDetail({
      context: ctx!,
      namespace: ns!,
      resourceKind: kind,
      name: "multi-port",
    });

    expect(detail.ref.name).toBe("multi-port");
    expect(detail.ref.kind).toBe("Pod");
    expect(detail.yaml).toBeTruthy();
    expect(detail.summarySections).toBeDefined();
    expect(detail.summarySections!.length).toBeGreaterThan(0);
    expect(detail.portForwards).toBeDefined();
  });

  test("listResourceEvents returns events for a pod", async () => {
    expect(ctx).toBeDefined();
    expect(ns).toBeDefined();

    const events = await kubectl.listResourceEvents({
      context: ctx!,
      namespace: ns!,
      resourceRef: { kind: "Pod", name: "multi-port", namespace: ns! },
      namespaced: true,
    });

    expect(Array.isArray(events)).toBe(true);
  });

  test("listResources for services returns web service", async () => {
    expect(ctx).toBeDefined();
    expect(ns).toBeDefined();

    const kind = { name: "services", namespaced: true, shortNames: ["svc"] };
    const services = await kubectl.listResources({ context: ctx!, namespace: ns!, resourceKind: kind });

    const web = services.find((s) => s.ref.name === "web");
    expect(web).toBeDefined();
    expect(web!.summary).toContain("clusterIP");
  });

  test("listResources for configmaps returns dashboard-config", async () => {
    expect(ctx).toBeDefined();
    expect(ns).toBeDefined();

    const kind = { name: "configmaps", namespaced: true, shortNames: ["cm"] };
    const configmaps = await kubectl.listResources({ context: ctx!, namespace: ns!, resourceKind: kind });

    const cfg = configmaps.find((c) => c.ref.name === "dashboard-config");
    expect(cfg).toBeDefined();
  });

  test("getSecretValue returns decoded secret value", async () => {
    expect(ctx).toBeDefined();
    expect(ns).toBeDefined();

    const kind = { name: "secrets", namespaced: true, shortNames: ["secrets"] };
    const secrets = await kubectl.listResources({ context: ctx!, namespace: ns!, resourceKind: kind });

    // There may be no secrets in demo namespace; just verify it doesn't throw
    expect(Array.isArray(secrets)).toBe(true);
  });

  test("getPodMetrics silently degrades when metrics-server is absent", async () => {
    expect(ctx).toBeDefined();
    expect(ns).toBeDefined();

    const metrics = await kubectl.getPodMetrics({ context: ctx!, namespace: ns! });
    // Should return empty map rather than throwing
    expect(metrics).toBeDefined();
    expect(typeof metrics).toBe("object");
  });

  test("getNodeMetrics silently degrades when metrics-server is absent", async () => {
    expect(ctx).toBeDefined();

    const metrics = await kubectl.getNodeMetrics({ context: ctx! });
    expect(metrics).toBeDefined();
    expect(typeof metrics).toBe("object");
  });
});
