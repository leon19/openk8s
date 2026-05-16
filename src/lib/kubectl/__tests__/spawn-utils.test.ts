import { describe, expect, test } from "bun:test";
import { runCommand, runText, runJson, startPersistentProcess } from "../spawn-utils";

describe("runCommand", () => {
  test("successfully runs echo", async () => {
    const result = await runCommand({ command: "echo", args: ["hello"], timeoutMs: 5000 });
    expect(result.stdout.trim()).toBe("hello");
    expect(result.stderr).toBe("");
  });

  test("captures stdout only (no exitCode in result)", async () => {
    const result = await runCommand({ command: "echo", args: ["-n", "hello world"], timeoutMs: 5000 });
    expect(result.stdout).toBe("hello world");
  });

  test("throws on non-zero exit", async () => {
    expect(
      runCommand({ command: "sh", args: ["-c", "exit 1"], timeoutMs: 5000 }),
    ).rejects.toThrow();
  });

  test("throws on timeout", async () => {
    expect(
      runCommand({ command: "sleep", args: ["10"], timeoutMs: 100 }),
    ).rejects.toThrow();
  });
});

describe("runText", () => {
  test("returns stdout as string", async () => {
    const text = await runText({ command: "echo", args: ["-n", "hello world"], timeoutMs: 5000 });
    expect(text).toBe("hello world");
  });
});

describe("runJson", () => {
  test("parses JSON output", async () => {
    const result = await runJson<{ name: string }>({ command: "echo", args: ["-n", '{"name":"test"}'], timeoutMs: 5000 });
    expect(result.name).toBe("test");
  });

  test("throws on invalid JSON", async () => {
    expect(
      runJson({ command: "echo", args: ["-n", "not-json"], timeoutMs: 5000 }),
    ).rejects.toThrow();
  });
});

describe("startPersistentProcess", () => {
  test("starts a process and returns object with pid", () => {
    const child = startPersistentProcess({ command: "echo", args: ["hello"], stdio: ["ignore", "pipe", "pipe"] });
    expect(child).toBeDefined();
    expect(typeof child.pid).toBe("number");
    child.kill();
  });
});
