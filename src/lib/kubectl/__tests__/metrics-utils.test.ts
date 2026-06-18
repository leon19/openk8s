import { describe, expect, test } from "bun:test";
import { parseCpuNano, parseMemBytes, formatCpu, formatMem } from "../metrics-utils";

// ── parseCpuNano ─────────────────────────────────────────────────────────────

describe("parseCpuNano", () => {
  test("nanocores (suffix 'n')", () => {
    expect(parseCpuNano("500000000n")).toBe(500000000);
  });

  test("millicores (suffix 'm')", () => {
    expect(parseCpuNano("100m")).toBe(100_000_000);
  });

  test("whole cores", () => {
    expect(parseCpuNano("2")).toBe(2_000_000_000);
  });

  test("fractional cores", () => {
    expect(parseCpuNano("0.5")).toBe(500_000_000);
  });

  test("empty string", () => {
    expect(parseCpuNano("")).toBe(0);
  });

  test("invalid string", () => {
    expect(parseCpuNano("abc")).toBe(0);
  });
});

// ── parseMemBytes ────────────────────────────────────────────────────────────

describe("parseMemBytes", () => {
  test("Ki", () => expect(parseMemBytes("512Ki")).toBe(512 * 1024));
  test("Mi", () => expect(parseMemBytes("256Mi")).toBe(256 * 1024 ** 2));
  test("Gi", () => expect(parseMemBytes("2Gi")).toBe(2 * 1024 ** 3));
  test("Ti", () => expect(parseMemBytes("1Ti")).toBe(1024 ** 4));
  test("Pi", () => expect(parseMemBytes("1Pi")).toBe(1024 ** 5));
  test("Ei", () => expect(parseMemBytes("1Ei")).toBe(1024 ** 6));
  test("K (decimal)", () => expect(parseMemBytes("1000K")).toBe(1000 * 1000));
  test("M (decimal)", () => expect(parseMemBytes("10M")).toBe(10 * 1000 ** 2));
  test("G (decimal)", () => expect(parseMemBytes("1G")).toBe(1000 ** 3));
  test("T (decimal)", () => expect(parseMemBytes("1T")).toBe(1000 ** 4));
  test("P (decimal)", () => expect(parseMemBytes("1P")).toBe(1000 ** 5));
  test("E (decimal)", () => expect(parseMemBytes("1E")).toBe(1000 ** 6));
  test("plain bytes", () => expect(parseMemBytes("1024")).toBe(1024));
  test("empty string", () => expect(parseMemBytes("")).toBe(0));
  test("invalid", () => expect(parseMemBytes("abc")).toBe(0));
  test("does not match K before Ki (order-dependent regression guard)", () => {
    expect(parseMemBytes("100Ki")).toBe(100 * 1024);
  });
});

// ── formatCpu ────────────────────────────────────────────────────────────────

describe("formatCpu", () => {
  test("formats cores", () => {
    expect(formatCpu(2_000_000_000)).toBe("2.00");
  });

  test("formats millicores", () => {
    expect(formatCpu(100_000_000)).toBe("100m");
  });

  test("formats small millicores", () => {
    expect(formatCpu(1_000_000)).toBe("1m");
  });
});

// ── formatMem ────────────────────────────────────────────────────────────────

describe("formatMem", () => {
  test("formats GiB", () => {
    expect(formatMem(2 * 1024 ** 3)).toBe("2.0Gi");
  });

  test("formats MiB", () => {
    expect(formatMem(256 * 1024 ** 2)).toBe("256Mi");
  });

  test("formats KiB", () => {
    expect(formatMem(512 * 1024)).toBe("512Ki");
  });

  test("formats bytes", () => {
    expect(formatMem(500)).toBe("500B");
  });

  test("formats zero", () => {
    expect(formatMem(0)).toBe("0B");
  });
});
