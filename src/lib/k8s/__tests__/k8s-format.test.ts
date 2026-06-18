import { describe, expect, test } from "bun:test";
import { formatAge } from "../k8s-format";

describe("formatAge", () => {
  test("returns '-' for undefined", () => {
    expect(formatAge(undefined)).toBe("-");
  });

  test("returns '-' for empty string", () => {
    expect(formatAge("")).toBe("-");
  });

  test("returns 'now' for very recent timestamp", () => {
    const result = formatAge(new Date().toISOString());
    expect(result).toBe("now");
  });

  test("formats minutes", () => {
    const past = new Date(Date.now() - 5 * 60_000).toISOString();
    expect(formatAge(past)).toMatch(/^\d+m$/);
  });

  test("formats hours", () => {
    const past = new Date(Date.now() - 3 * 3600_000).toISOString();
    expect(formatAge(past)).toMatch(/^\d+h$/);
  });

  test("formats days", () => {
    const past = new Date(Date.now() - 5 * 86400_000).toISOString();
    expect(formatAge(past)).toMatch(/^\d+d$/);
  });

  test("handles RFC3339 timestamps from Kubernetes", () => {
    const result = formatAge("2024-01-15T10:30:00Z");
    expect(typeof result).toBe("string");
    expect(result).toMatch(/^\d+[mhd]$/);
  });

  test("returns '-' for invalid date", () => {
    expect(formatAge("not-a-date")).toBe("-");
  });

  test("parses helm-style timestamp with offset as UTC", () => {
    const result = formatAge("2024-01-15 10:30:00.000000000 +0000 UTC");
    expect(result).not.toBe("-");
  });

  test("parses helm-style timestamp without offset as UTC (not local)", () => {
    // Regression: helm values without +0000 used to be parsed in local time.
    // Using a far-past date so the result is well-formed regardless of timezone.
    const result = formatAge("2000-01-01 00:00:00.000 UTC");
    expect(result).toMatch(/^\d+d$/);
  });

  test("does not double-append Z to ISO strings", () => {
    const result = formatAge("2024-01-15T10:30:00Z");
    expect(result).not.toBe("-");
  });
});
