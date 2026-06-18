export function parseCpuNano(value: string): number {
  if (!value) return 0;
  if (value.endsWith("n")) return Number.parseInt(value, 10);
  if (value.endsWith("m")) return Number.parseInt(value, 10) * 1_000_000;
  const n = Number.parseFloat(value);
  return Number.isFinite(n) ? n * 1_000_000_000 : 0;
}

export function parseMemBytes(value: string): number {
  if (!value) return 0;
  // Order matters: multi-character (binary) suffixes must be checked before their
  // single-letter decimal counterparts (e.g. "Ki" before "K").
  const units: Array<[string, number]> = [
    ["Ei", 1024 ** 6],
    ["Pi", 1024 ** 5],
    ["Ti", 1024 ** 4],
    ["Gi", 1024 ** 3],
    ["Mi", 1024 ** 2],
    ["Ki", 1024],
    ["E", 1000 ** 6],
    ["P", 1000 ** 5],
    ["T", 1000 ** 4],
    ["G", 1000 ** 3],
    ["M", 1000 ** 2],
    ["K", 1000],
  ];
  for (const [suffix, mult] of units) {
    if (value.endsWith(suffix)) {
      const n = Number.parseFloat(value);
      return Number.isFinite(n) ? n * mult : 0;
    }
  }
  const n = Number.parseFloat(value);
  return Number.isFinite(n) ? n : 0;
}

export function formatCpu(nano: number): string {
  if (nano >= 1_000_000_000) return `${(nano / 1_000_000_000).toFixed(2)}`;
  return `${Math.round(nano / 1_000_000)}m`;
}

export function formatMem(bytes: number): string {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)}Gi`;
  if (bytes >= 1024 ** 2) return `${Math.round(bytes / 1024 ** 2)}Mi`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)}Ki`;
  return `${bytes}B`;
}
