import { describe, expect, test } from "bun:test";
import {
  asRecord,
  asString,
  asNumber,
  asBoolean,
  asArray,
  asPort,
  suggestedLocalPort,
  summarizeLabels,
  summarizeIngressHosts,
  isPodKind,
  normalizeKind,
  supportsDirectPortForward,
  flattenSections,
  extractContainerPorts,
  extractContainerNames,
  formatContainerState,
  formatValueFrom,
  buildEnvLine,
  formatEnvFromSource,
  formatProbe,
  formatVolumeSource,
  recordsOf,
} from "../resource-parser";

// ── Type guards ──────────────────────────────────────────────────────────────

describe("asRecord", () => {
  test("returns record for plain object", () => {
    expect(asRecord({ a: 1 })).toEqual({ a: 1 });
  });

  test("returns undefined for null", () => {
    expect(asRecord(null)).toBeUndefined();
  });

  test("returns undefined for array", () => {
    expect(asRecord([1, 2])).toBeUndefined();
  });

  test("returns undefined for string", () => {
    expect(asRecord("hello")).toBeUndefined();
  });

  test("returns undefined for number", () => {
    expect(asRecord(42)).toBeUndefined();
  });

  test("returns undefined for undefined", () => {
    expect(asRecord(undefined)).toBeUndefined();
  });
});

describe("asString", () => {
  test("returns string for non-empty string", () => {
    expect(asString("hello")).toBe("hello");
  });

  test("returns undefined for empty string", () => {
    expect(asString("")).toBeUndefined();
  });

  test("returns undefined for non-string", () => {
    expect(asString(42)).toBeUndefined();
  });
});

describe("asNumber", () => {
  test("returns number for number", () => {
    expect(asNumber(42)).toBe(42);
  });

  test("returns undefined for non-number", () => {
    expect(asNumber("42")).toBeUndefined();
  });

  test("returns zero for zero", () => {
    expect(asNumber(0)).toBe(0);
  });

  test("returns undefined for NaN", () => {
    expect(asNumber(NaN)).toBeUndefined();
  });

  test("returns undefined for Infinity", () => {
    expect(asNumber(Infinity)).toBeUndefined();
  });

  test("does not let NaN leak through nullish-coalesce fallbacks", () => {
    expect(asNumber(NaN) ?? 0).toBe(0);
  });
});

describe("asBoolean", () => {
  test("returns true", () => {
    expect(asBoolean(true)).toBe(true);
  });

  test("returns false", () => {
    expect(asBoolean(false)).toBe(false);
  });

  test("returns undefined for non-boolean", () => {
    expect(asBoolean("true")).toBeUndefined();
  });
});

describe("asArray", () => {
  test("returns array for array", () => {
    expect(asArray([1, 2, 3])).toEqual([1, 2, 3]);
  });

  test("returns empty array for non-array", () => {
    expect(asArray(null)).toEqual([]);
    expect(asArray(undefined)).toEqual([]);
    expect(asArray("hello")).toEqual([]);
  });
});

// ── Port utilities ───────────────────────────────────────────────────────────

describe("asPort", () => {
  test("valid number port", () => {
    expect(asPort(8080)).toBe(8080);
  });

  test("valid string port", () => {
    expect(asPort("8080")).toBe(8080);
  });

  test("invalid port 0", () => {
    expect(asPort(0)).toBeUndefined();
  });

  test("out of range port", () => {
    expect(asPort(70000)).toBeUndefined();
  });

  test("non-numeric string", () => {
    expect(asPort("abc")).toBeUndefined();
  });
});

describe("suggestedLocalPort", () => {
  test("maps 80 to 8080", () => {
    expect(suggestedLocalPort(80)).toBe(8080);
  });

  test("maps 443 to 8443", () => {
    expect(suggestedLocalPort(443)).toBe(8443);
  });

  test("keeps other ports unchanged", () => {
    expect(suggestedLocalPort(3000)).toBe(3000);
    expect(suggestedLocalPort(9090)).toBe(9090);
    expect(suggestedLocalPort(22)).toBe(22);
  });
});

// ── Label utilities ──────────────────────────────────────────────────────────

describe("summarizeLabels", () => {
  test("returns 'none' for empty labels", () => {
    expect(summarizeLabels({})).toBe("none");
  });

  test("returns 'none' for undefined", () => {
    expect(summarizeLabels(undefined)).toBe("none");
  });

  test("formats single label", () => {
    expect(summarizeLabels({ app: "nginx" })).toBe("app=nginx");
  });

  test("formats multiple labels", () => {
    expect(summarizeLabels({ app: "nginx", env: "prod", version: "1.0" })).toBe("app=nginx, env=prod, version=1.0");
  });

  test("limits to 6 labels", () => {
    const labels = { a: "1", b: "2", c: "3", d: "4", e: "5", f: "6", g: "7" };
    const result = summarizeLabels(labels);
    expect(result).toBe("a=1, b=2, c=3, d=4, e=5, f=6");
  });
});

describe("summarizeIngressHosts", () => {
  test("returns undefined when no rules", () => {
    expect(summarizeIngressHosts({})).toBeUndefined();
  });

  test("returns undefined when rules have no host", () => {
    expect(summarizeIngressHosts({ rules: [{ http: { paths: [] } }] })).toBeUndefined();
  });

  test("formats single host", () => {
    expect(summarizeIngressHosts({ rules: [{ host: "example.com" }] })).toBe("example.com");
  });

  test("formats multiple hosts", () => {
    expect(summarizeIngressHosts({ rules: [{ host: "a.com" }, { host: "b.com" }] })).toBe("a.com, b.com");
  });
});

// ── Kind helpers ─────────────────────────────────────────────────────────────

describe("isPodKind", () => {
  test("pod matches", () => expect(isPodKind("pod")).toBe(true));
  test("pods matches", () => expect(isPodKind("pods")).toBe(true));
  test("Pod matches", () => expect(isPodKind("Pod")).toBe(true));
  test("POD matches", () => expect(isPodKind("POD")).toBe(true));
  test("deployment does not match", () => expect(isPodKind("deployment")).toBe(false));
  test("service does not match", () => expect(isPodKind("service")).toBe(false));
});

describe("normalizeKind", () => {
  test("lowercases", () => expect(normalizeKind("Deployment")).toBe("deployment"));
  test("trims whitespace", () => expect(normalizeKind("  Pod  ")).toBe("pod"));
});

describe("supportsDirectPortForward", () => {
  const supported = ["pod", "pods", "service", "services", "deployment", "deployments",
    "replicaset", "replicasets", "statefulset", "statefulsets"];

  for (const kind of supported) {
    test(`${kind} is supported`, () => expect(supportsDirectPortForward(kind)).toBe(true));
  }

  test("ingress is not supported", () => expect(supportsDirectPortForward("ingress")).toBe(false));
  test("configmap is not supported", () => expect(supportsDirectPortForward("configmap")).toBe(false));
});

// ── Flatten sections ─────────────────────────────────────────────────────────

describe("flattenSections", () => {
  test("flattens sections with string lines", () => {
    const sections = [
      { title: "Overview", lines: ["kind: Pod", "name: test"] },
      { title: "Containers", lines: ["nginx image nginx"] },
    ];
    const result = flattenSections(sections);
    expect(result).toEqual([
      "Overview",
      "  kind: Pod",
      "  name: test",
      "Containers",
      "  nginx image nginx",
    ]);
  });

  test("handles structured lines", () => {
    const sections = [
      {
        title: "Environment",
        lines: [{ id: "e1", text: "KEY=value" }],
      },
    ];
    const result = flattenSections(sections);
    expect(result).toEqual(["Environment", "  KEY=value"]);
  });
});

// ── Container parsing ────────────────────────────────────────────────────────

describe("extractContainerPorts", () => {
  test("extracts ports from containers", () => {
    const spec = {
      containers: [
        { ports: [{ containerPort: 80 }, { containerPort: 443 }] },
        { ports: [{ containerPort: 8080 }] },
      ],
    };
    const ports = extractContainerPorts(spec);
    expect(ports).toEqual(expect.arrayContaining([80, 443, 8080]));
    expect(ports).toHaveLength(3);
  });

  test("deduplicates ports", () => {
    const spec = {
      containers: [
        { ports: [{ containerPort: 80 }] },
        { ports: [{ containerPort: 80 }] },
      ],
    };
    const ports = extractContainerPorts(spec);
    expect(ports).toEqual([80]);
  });

  test("returns empty for no containers", () => {
    expect(extractContainerPorts({})).toEqual([]);
    expect(extractContainerPorts(null)).toEqual([]);
  });

  test("extracts ports from pod-template spec (used by overview-builder)", () => {
    const template = {
      spec: {
        containers: [
          { ports: [{ containerPort: 8080 }] },
          { ports: [{ containerPort: 8080 }] },
        ],
      },
    };
    const ports = extractContainerPorts((template as Record<string, unknown>).spec);
    expect(ports).toEqual([8080]);
  });
});

describe("recordsOf", () => {
  test("returns records from an array", () => {
    expect(recordsOf([{ a: 1 }, "x", { b: 2 }])).toEqual([{ a: 1 }, { b: 2 }]);
  });

  test("returns empty for non-array", () => {
    expect(recordsOf(undefined)).toEqual([]);
    expect(recordsOf(null)).toEqual([]);
    expect(recordsOf({})).toEqual([]);
  });
});

describe("extractContainerNames", () => {
  test("extracts container names", () => {
    const spec = {
      containers: [{ name: "nginx" }, { name: "sidecar" }],
    };
    expect(extractContainerNames(spec)).toEqual(["nginx", "sidecar"]);
  });

  test("returns empty for no containers", () => {
    expect(extractContainerNames({})).toEqual([]);
    expect(extractContainerNames(null)).toEqual([]);
  });
});

// ── Formatting functions ─────────────────────────────────────────────────────

describe("formatContainerState", () => {
  test("running state", () => {
    expect(formatContainerState({ running: {} })).toBe("running");
  });

  test("waiting state with reason", () => {
    expect(formatContainerState({ waiting: { reason: "CrashLoopBackOff" } })).toBe("waiting (CrashLoopBackOff)");
  });

  test("waiting state without reason", () => {
    expect(formatContainerState({ waiting: {} })).toBe("waiting (unknown)");
  });

  test("terminated state with reason", () => {
    expect(formatContainerState({ terminated: { reason: "Completed" } })).toBe("terminated (Completed)");
  });

  test("undefined state", () => {
    expect(formatContainerState(undefined)).toBe("unknown");
  });

  test("null state", () => {
    expect(formatContainerState(null)).toBe("unknown");
  });
});

describe("formatValueFrom", () => {
  test("fieldRef", () => {
    expect(formatValueFrom({ fieldRef: { fieldPath: "metadata.name" } })).toBe("field:metadata.name");
  });

  test("resourceFieldRef", () => {
    expect(formatValueFrom({ resourceFieldRef: { resource: "limits.cpu" } })).toBe("resource:limits.cpu");
  });

  test("configMapKeyRef", () => {
    expect(formatValueFrom({ configMapKeyRef: { name: "myconfig", key: "mykey" } })).toBe("configmap:myconfig/mykey");
  });

  test("secretKeyRef", () => {
    expect(formatValueFrom({ secretKeyRef: { name: "mysecret", key: "password" } })).toBe("secret:mysecret/password");
  });

  test("undefined valueFrom", () => {
    expect(formatValueFrom(undefined)).toBe("-");
  });
});

describe("buildEnvLine", () => {
  test("builds non-revealable line", () => {
    const line = buildEnvLine("env:1", "KEY=value");
    expect(line).toEqual({ id: "env:1", text: "KEY=value" });
  });

  test("builds revealable line with secret ref", () => {
    const line = buildEnvLine("env:2", "KEY=*****", "secret:mysecret/password", { name: "mysecret", key: "password" });
    expect(line).toEqual({
      id: "env:2",
      text: "KEY=*****",
      revealedText: "secret:mysecret/password",
      revealable: true,
      secretRef: { name: "mysecret", key: "password" },
    });
  });

  test("builds revealable line without key in secret ref", () => {
    const line = buildEnvLine("env:3", "envFrom: secret/s", "envFrom: secret/s (all keys imported)", { name: "s" });
    expect(line).toEqual({
      id: "env:3",
      text: "envFrom: secret/s",
      revealedText: "envFrom: secret/s (all keys imported)",
      revealable: true,
      secretRef: { name: "s" },
    });
  });
});

describe("formatEnvFromSource", () => {
  test("configMapRef", () => {
    expect(formatEnvFromSource({ configMapRef: { name: "myconfig" } })).toBe("configmap:myconfig");
  });

  test("configMapRef with prefix", () => {
    expect(formatEnvFromSource({ prefix: "PREFIX_", configMapRef: { name: "myconfig" } })).toBe("PREFIX_ <= configmap:myconfig");
  });

  test("secretRef", () => {
    expect(formatEnvFromSource({ secretRef: { name: "mysecret" } })).toBe("secret:mysecret");
  });

  test("unknown source", () => {
    expect(formatEnvFromSource({})).toBe("-");
  });

  test("undefined", () => {
    expect(formatEnvFromSource(undefined)).toBe("-");
  });
});

describe("formatProbe", () => {
  test("disabled when no probe", () => {
    expect(formatProbe(undefined)).toBe("disabled");
  });

  test("httpGet probe", () => {
    expect(formatProbe({ httpGet: { path: "/healthz", port: 8080 } })).toBe("http /healthz port 8080");
  });

  test("tcp socket probe", () => {
    expect(formatProbe({ tcpSocket: { port: 3306 } })).toBe("tcp port 3306");
  });

  test("exec probe", () => {
    expect(formatProbe({ exec: { command: ["cat", "/tmp/healthy"] } })).toBe("exec cat /tmp/healthy");
  });

  test("grpc probe", () => {
    expect(formatProbe({ grpc: { port: 50051 } })).toBe("grpc port 50051");
  });

  test("configured fallback", () => {
    expect(formatProbe({})).toBe("configured");
  });
});

describe("formatVolumeSource", () => {
  test("configMap", () => {
    expect(formatVolumeSource({ configMap: { name: "myconfig" } })).toBe("configmap:myconfig");
  });

  test("secret", () => {
    expect(formatVolumeSource({ secret: { secretName: "mysecret" } })).toBe("secret:mysecret");
  });

  test("persistentVolumeClaim", () => {
    expect(formatVolumeSource({ persistentVolumeClaim: { claimName: "mypvc" } })).toBe("pvc:mypvc");
  });

  test("projected", () => {
    expect(formatVolumeSource({ projected: {} })).toBe("projected");
  });

  test("emptyDir", () => {
    expect(formatVolumeSource({ emptyDir: {} })).toBe("emptyDir");
  });

  test("downwardAPI", () => {
    expect(formatVolumeSource({ downwardAPI: {} })).toBe("downwardAPI");
  });

  test("unknown", () => {
    expect(formatVolumeSource({})).toBe("other");
  });

  test("undefined", () => {
    expect(formatVolumeSource(undefined)).toBe("unknown");
  });
});
