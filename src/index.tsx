import { createCliRenderer } from "@opentui/core";
import { createRoot } from "@opentui/react";
import { App } from "./app/app";

const renderer = await createCliRenderer({
  useMouse: true,
});
createRoot(renderer).render(<App />);
