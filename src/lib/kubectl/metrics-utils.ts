export function parseCpuNano(value: string): number {
  if (!value) return 0;
  if (value.endsWith("n")) return Number.parseInt(value, 10);
  if (value.endsWith("m")) return Number.parseInt(value, 10) * 1_000_000;
  const n = Number.parseFloat(value);
  return Number.isFinite(n) ? n * 1_000_000_000 : 0;
}

export function parseMemBytes(value: string): number {
  if (!value) return 0;
  const units: Record<string, number> = {
    Ki: 1024, Mi: 1024 ** 2, Gi: 1024 ** 3, Ti: 1024 ** 4,
    K: 1000, M: 1000 ** 2, G: 1000 ** 3, T: 1000 ** 4,
  };
  for (const [suffix, mult] of Object.entries(units)) {
    if (value.endsWith(suffix)) {
      return Number.parseFloat(value) * mult;
    }
  }
  return Number.parseFloat(value) || 0;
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
