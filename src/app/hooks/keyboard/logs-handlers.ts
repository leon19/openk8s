import type { ScrollBoxRenderable } from "@opentui/core";

import type { AppAction } from "../../app-actions";
import type { AppState } from "../../../lib/k8s/types";
import type { LogsDialogActions } from "../../components/overlays";
import { isSlash } from "./keys";

export function handleLogsKeys(
  key: { name: string; shift?: boolean; sequence?: string },
  state: AppState,
  dispatch: React.Dispatch<AppAction>,
  logsInputMode: "tail" | "since" | undefined,
  logsInputValue: string,
  logsSearchMode: boolean,
  setLogsInputMode: React.Dispatch<React.SetStateAction<"tail" | "since" | undefined>>,
  setLogsInputValue: React.Dispatch<React.SetStateAction<string>>,
  setLogsSearchMode: React.Dispatch<React.SetStateAction<boolean>>,
  setLogsSearchText: React.Dispatch<React.SetStateAction<string>>,
  setOverlayIndex: React.Dispatch<React.SetStateAction<number>>,
  logsScrollRef: React.MutableRefObject<ScrollBoxRenderable | null>,
  logsActionsRef: React.MutableRefObject<LogsDialogActions | null>,
  containers: string[] | undefined,
): boolean {
  if (state.overlay !== "logs") return false;

  if (key.name === "escape") {
    if (logsInputMode !== undefined) {
      setLogsInputMode(undefined);
      setLogsInputValue("");
      return true;
    }
    if (logsSearchMode) {
      setLogsSearchMode(false);
      setLogsSearchText("");
      return true;
    }
    return false; // fall through to generic escape
  }

  if (!logsInputMode && !logsSearchMode) {
    if (key.name === "up" || key.name === "k") {
      logsScrollRef.current?.scrollBy(-3);
    } else if (key.name === "down" || key.name === "j") {
      logsScrollRef.current?.scrollBy(3);
    } else if (key.name === "c") {
      if ((containers ?? []).length > 1) {
        setOverlayIndex(0);
        dispatch({ type: "setOverlay", overlay: "container-picker" });
      }
    } else if (key.name === "p") {
      dispatch({ type: "setLogsOptions", options: { ...state.logsOptions, previous: !state.logsOptions.previous } });
    } else if (key.name === "t") {
      setLogsInputMode("tail");
      setLogsInputValue(String(state.logsOptions.tail));
    } else if (key.name === "s") {
      setLogsInputMode("since");
      setLogsInputValue(state.logsOptions.since ?? "");
    } else if (isSlash(key)) {
      setLogsSearchMode(true);
    } else if (key.name === "n" && !key.shift) {
      logsActionsRef.current?.nextMatch();
    } else if (key.shift && key.name === "n") {
      logsActionsRef.current?.prevMatch();
    }
  } else if (logsInputMode && key.name === "return") {
    if (logsInputMode === "tail") {
      const tail = Number.parseInt(logsInputValue, 10);
      if (!Number.isNaN(tail) && tail > 0) {
        dispatch({ type: "setLogsOptions", options: { ...state.logsOptions, tail } });
      }
    } else if (logsInputMode === "since") {
      dispatch({ type: "setLogsOptions", options: { ...state.logsOptions, since: logsInputValue || undefined } });
    }
    setLogsInputMode(undefined);
    setLogsInputValue("");
  } else if (logsSearchMode && key.name === "return") {
    setLogsSearchMode(false);
    setLogsSearchText("");
  }

  return true;
}
