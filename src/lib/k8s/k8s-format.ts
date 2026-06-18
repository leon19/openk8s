export function formatAge(value?: string | undefined): string {
  if (!value) {
    return "-";
  }

  // Standard ISO strings (from kubectl) pass through unchanged (sub-ms digits are truncated).
  // Helm-style timestamps ("2024-05-12 10:30:00.123456789 +0000 UTC") are normalized to ISO 8601.
  const isHelmFormat = value.includes(" ");
  const strippedTz = value.replace(/ [A-Z]+$/, ""); // strip trailing timezone name: " UTC", " EST"
  const hasNumericOffset = /[+-]\d{4}$/.test(strippedTz);
  const normalized = strippedTz
    .replace(/(\.\d{3})\d*/, "$1") // truncate sub-millisecond digits
    .replace(" ", "T") // first space → T (date/time separator)
    .replace(" ", "") // second space (before offset, if any) → removed
    .replace(/([+-]\d{2})(\d{2})$/, "$1:$2"); // +0000 → +00:00

  // Helm timestamps are UTC. If a helm-format value lacked a numeric offset,
  // append Z so it parses as UTC rather than the host's local timezone.
  const iso = isHelmFormat && !hasNumericOffset ? `${normalized}Z` : normalized;

  const created = new Date(iso);

  if (Number.isNaN(created.valueOf())) {
    return "-";
  }

  const diffMs = Date.now() - created.valueOf();
  const diffMinutes = Math.max(0, Math.floor(diffMs / 60_000));

  if (diffMinutes < 1) {
    return "now";
  }

  if (diffMinutes < 60) {
    return `${diffMinutes}m`;
  }

  const diffHours = Math.floor(diffMinutes / 60);

  if (diffHours < 24) {
    return `${diffHours}h`;
  }

  const diffDays = Math.floor(diffHours / 24);

  return `${diffDays}d`;
}
