import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, dirname } from "node:path";

export interface PersistedAppState {
  activeContext?: string | undefined;
  activeNamespace?: string | undefined;
}

function configPath(): string {
  const home = process.env.HOME ?? process.env.USERPROFILE ?? homedir();
  return join(home, ".config", "openk8s", "state.json");
}

/** Synchronously loads persisted context/namespace from disk. Returns {} on any error. */
export function loadPersistedState(): PersistedAppState {
  try {
    const text = readFileSync(configPath(), "utf8");
    const parsed = JSON.parse(text) as unknown;

    if (typeof parsed !== "object" || parsed === null) {
      return {};
    }

    const data = parsed as Record<string, unknown>;

    const isNonEmptyString = (value: unknown): value is string =>
      typeof value === "string" && value.length > 0;

    return {
      activeContext: isNonEmptyString(data.activeContext) ? data.activeContext : undefined,
      activeNamespace: isNonEmptyString(data.activeNamespace) ? data.activeNamespace : undefined,
    };
  } catch {
    return {};
  }
}

/** Best-effort write of context/namespace to disk. Errors are silently ignored. */
export function savePersistedState(state: PersistedAppState): void {
  try {
    const path = configPath();
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, JSON.stringify(state, null, 2), "utf8");
  } catch {
    // Best-effort; ignore write errors
  }
}
