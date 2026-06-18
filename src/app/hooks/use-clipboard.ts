import { spawn } from "node:child_process";
import { useCallback } from "react";

import type { AppAction } from "../app-actions";
import type { NotificationTone } from "../../lib/k8s/types";
import { loadError } from "../utils";

export function useClipboard(
  dispatch: React.Dispatch<AppAction>,
  toast: (tone: NotificationTone, message: string) => void,
) {
  const copyToClipboard = useCallback((text: string, label?: string): void => {
    let cmd: string;
    let args: string[];

    if (process.env.WAYLAND_DISPLAY) {
      cmd = "wl-copy";
      args = [];
    } else if (process.platform === "darwin") {
      cmd = "pbcopy";
      args = [];
    } else if (process.env.DISPLAY) {
      cmd = "xclip";
      args = ["-selection", "clipboard"];
    } else {
      dispatch({ type: "setStatusMessage", message: "Clipboard not available on this platform" });
      return;
    }

    const toastMessage = label ? `${label} copied to clipboard` : "Copied to clipboard";

    try {
      const child = spawn(cmd, args, { stdio: ["pipe", "ignore", "ignore"] });
      child.stdin?.write(text);
      child.stdin?.end();
      child.on("error", () => {
        dispatch({ type: "setStatusMessage", message: `Copy failed — is ${cmd} installed?` });
      });
      child.on("close", (code) => {
        if (code === 0) {
          toast("success", toastMessage);
        } else {
          dispatch({ type: "setStatusMessage", message: `Copy failed — is ${cmd} installed?` });
        }
      });
    } catch {
      dispatch({ type: "setStatusMessage", message: `Copy failed — is ${cmd} installed?` });
    }
  }, [toast, dispatch]);

  const toastError = useCallback((error: unknown): void => {
    toast("danger", loadError(error).message);
  }, [toast]);

  return { copyToClipboard, toastError };
}
