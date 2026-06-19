import { join } from "node:path";
import { createCliRenderer, addDefaultParsers } from "@opentui/core";
import { createRoot } from "@opentui/react";
import { setAbortController, abortRunningProcesses } from "./lib/kubectl/spawn-utils";
import { App } from "./app/app";

const yamlAssetsDir = join(import.meta.dirname, "assets", "tree-sitter", "yaml");
addDefaultParsers([
  {
    filetype: "yaml",
    aliases: ["yml"],
    queries: {
      highlights: [join(yamlAssetsDir, "highlights.scm")],
    },
    wasm: join(yamlAssetsDir, "tree-sitter-yaml.wasm"),
  },
]);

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
