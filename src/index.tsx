import { createCliRenderer } from "@opentui/core";
import { createRoot } from "@opentui/react";
import { setAbortController } from "./lib/kubectl/spawn-utils";
import { App } from "./app/app";

const abortController = new AbortController();
setAbortController(abortController);

const renderer = await createCliRenderer({
  useMouse: true,
});
createRoot(renderer).render(<App />);
