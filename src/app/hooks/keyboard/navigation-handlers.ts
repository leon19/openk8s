import type { AppAction } from "../../app-actions";
import { INSPECTOR_TABS } from "../../components/inspector";
import type { AppState, ResourceKind, ResourceListItem } from "../../../lib/k8s/types";

export function handlePaneNavigation(
  key: { name: string; shift?: boolean },
  state: AppState,
  dispatch: React.Dispatch<AppAction>,
  filteredResources: ResourceListItem[],
  visibleSelectedResourceName: string | undefined,
): boolean {
  if (key.name === "tab") {
    dispatch({ type: "cyclePane", direction: key.shift ? -1 : 1 });
    return true;
  }

  // Clusters pane navigation
  if (state.activePane === "clusters") {
    const currentIndex = Math.max(0, state.resourceKinds.findIndex((kind) => kind.name === state.selectedKind));

    if ((key.name === "up" || key.name === "k") && currentIndex > 0) {
      const nextKind = state.resourceKinds[currentIndex - 1];
      if (nextKind) {
        dispatch({ type: "setSelectedKind", kind: nextKind.name });
      }
      return true;
    }

    if ((key.name === "down" || key.name === "j") && currentIndex < state.resourceKinds.length - 1) {
      const nextKind = state.resourceKinds[currentIndex + 1];
      if (nextKind) {
        dispatch({ type: "setSelectedKind", kind: nextKind.name });
      }
      return true;
    }

    if (key.name === "right") {
      dispatch({ type: "setActivePane", pane: "resources" });
      return true;
    }

    return true;
  }

  // Resources pane navigation
  if (state.activePane === "resources") {
    const currentIndex = Math.max(
      0,
      filteredResources.findIndex((resource) => resource.ref.name === visibleSelectedResourceName),
    );

    if ((key.name === "up" || key.name === "k") && currentIndex > 0) {
      const nextResource = filteredResources[currentIndex - 1];
      if (nextResource) {
        dispatch({ type: "setSelectedResourceName", name: nextResource.ref.name });
      }
      return true;
    }

    if ((key.name === "down" || key.name === "j") && currentIndex < filteredResources.length - 1) {
      const nextResource = filteredResources[currentIndex + 1];
      if (nextResource) {
        dispatch({ type: "setSelectedResourceName", name: nextResource.ref.name });
      }
      return true;
    }

    if (key.name === "left" || key.name === "h") {
      dispatch({ type: "setActivePane", pane: "clusters" });
      return true;
    }

    if (key.name === "right") {
      dispatch({ type: "setActivePane", pane: "inspector" });
      return true;
    }
  }

  // Inspector pane navigation
  if (state.activePane === "inspector") {
    if (key.name === "left" || key.name === "h") {
      const currentIndex = INSPECTOR_TABS.findIndex((tab) => tab.id === state.inspectorTab);
      if (currentIndex > 0) {
        const prevTab = INSPECTOR_TABS[currentIndex - 1];
        if (prevTab) dispatch({ type: "setInspectorTab", tab: prevTab.id });
      } else {
        dispatch({ type: "setActivePane", pane: "resources" });
      }
      return true;
    }

    if (key.name === "right") {
      const currentIndex = INSPECTOR_TABS.findIndex((tab) => tab.id === state.inspectorTab);
      const nextTab = INSPECTOR_TABS[currentIndex + 1];
      if (nextTab) {
        dispatch({ type: "setInspectorTab", tab: nextTab.id });
      }
      return true;
    }
  }

  return false;
}
