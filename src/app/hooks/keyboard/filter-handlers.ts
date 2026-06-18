import type { AppAction } from "../../app-actions";
import { isSlash } from "./keys";

export function handleFilterKeys(
  key: { name: string; ctrl?: boolean; sequence?: string },
  filterMode: boolean,
  activePane: string,
  dispatch: React.Dispatch<AppAction>,
  setFilterMode: React.Dispatch<React.SetStateAction<boolean>>,
): boolean {
  if (filterMode && key.name === "escape") {
    setFilterMode(false);
    return true;
  }

  if (activePane === "resources" && isSlash(key)) {
    setFilterMode(true);
    return true;
  }

  if (filterMode && activePane === "resources") {
    if (key.ctrl && key.name === "u") {
      dispatch({ type: "setResourceFilter", value: "" });
      return true;
    }

    if (key.name === "return") {
      setFilterMode(false);
      return true;
    }

    return true;
  }

  if (activePane === "resources" && !filterMode && key.ctrl && key.name === "u") {
    dispatch({ type: "setResourceFilter", value: "" });
    return true;
  }

  return false;
}
