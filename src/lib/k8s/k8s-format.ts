export function formatAge(value?: string | undefined): string {
  if (!value) {
    return "-";
  }

  const created = new Date(value);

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
