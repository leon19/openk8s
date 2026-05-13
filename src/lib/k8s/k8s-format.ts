export function formatAge(value?: string | undefined): string {
  if (!value) {
    return "-";
  }

  // Normalize helm-style timestamps: "2024-05-12 10:30:00.123456789 +0000 UTC"
  // into ISO 8601: "2024-05-12T10:30:00.123+00:00"
  // Standard ISO strings (from kubectl) pass through unchanged.
  const normalized = value
    .replace(/ [A-Z]+$/, "")           // strip trailing timezone name: " UTC", " EST"
    .replace(/(\.\d{3})\d*/, "$1")     // truncate sub-millisecond digits
    .replace(" ", "T")                 // first space → T (date/time separator)
    .replace(" ", "")                  // second space (before offset) → removed
    .replace(/([+-]\d{2})(\d{2})$/, "$1:$2"); // +0000 → +00:00

  const created = new Date(normalized);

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
