import { createCliRenderer } from "@opentui/core";
import { createRoot } from "@opentui/react";
import { setAbortController, abortRunningProcesses } from "./lib/kubectl/spawn-utils";
import { App } from "./app/app";

const abortController = new AbortController();
setAbortController(abortController);

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    abortRunningProcesses();
    process.exit(0);
  });
}

const renderer = await createCliRenderer({
  useMouse: true,
});
createRoot(renderer).render(<App />);
