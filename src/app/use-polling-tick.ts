import { useEffect, useState } from "react";

export interface UsePollingTickOptions {
  enabled: boolean;
  intervalMs: number;
}

/** Returns a counter that increments every intervalMs when enabled. Use as an effect dependency to trigger periodic re-fetches. */
export function usePollingTick(options: UsePollingTickOptions): number {
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!options.enabled) {
      return;
    }

    const interval = setInterval(() => {
      setTick((current) => current + 1);
    }, options.intervalMs);

    return () => {
      clearInterval(interval);
    };
  }, [options.enabled, options.intervalMs]);

  return tick;
}
