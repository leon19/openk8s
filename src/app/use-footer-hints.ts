import { useMemo } from "react";

import { GLYPHS, KEY_HINT, TEXT_MUTED, TEXT_SUBTLE } from "./theme";
import type { AppState, ActivePortForward, ResourceDetail, ResourceRef } from "../lib/k8s/types";
import { KubectlService } from "../lib/kubectl/kubectl-service";

export function useFooterHints(
  filterMode: boolean,
  state: AppState,
  activeResourceRef: ResourceRef | undefined,
  activeDetail: ResourceDetail | undefined,
  selectedResourcePortForwards: ActivePortForward[],
  deleteTargets: { length: number },
  kubectl: KubectlService,
): [string, string][] {
  return useMemo((): [string, string][] => {
    if (filterMode) {
      return [
        [GLYPHS.enter, "confirm"],
        [GLYPHS.esc, "cancel"],
        ["^U", "clear"],
      ];
    }

    const isHelm = activeResourceRef?.kind.toLowerCase() === "helmreleases";
    const hasResource = Boolean(activeResourceRef);
    const hasPortForwards =
      (activeDetail?.portForwards?.length ?? 0) > 0 || selectedResourcePortForwards.length > 0;

    if (state.activePane === "clusters") {
      return [
        [GLYPHS.tab, "panes"],
        ["↑↓", "kinds"],
        ["R", "refresh"],
      ];
    }

    if (state.activePane === "inspector") {
      return [
        [GLYPHS.tab, "panes"],
        ["←", "back"],
        ["R", "refresh"],
      ];
    }

    const hints: [string, string][] = [
      [GLYPHS.tab, "panes"],
      ["↑↓", "navigate"],
      ["/", "filter"],
      ["R", "refresh"],
    ];

    if (!hasResource) return hints;

    if (isHelm) {
      hints.push(
        ["E", "edit values"],
        ...(deleteTargets.length > 0 ? [["D", "delete"] as [string, string]] : []),
        ["B", "rollback"],
        ["U", "upgrade"],
      );
    } else {
      hints.push(["L", "logs"], ["E", "edit"], ["X", "shell"]);
      if (hasPortForwards) hints.push(["F", "forward"]);
      if (deleteTargets.length > 0) hints.push(["D", "delete"]);
      if (activeResourceRef && kubectl.canScale(activeResourceRef)) hints.push(["⇧S", "scale"]);
      if (activeResourceRef && kubectl.canRolloutRestart(activeResourceRef)) hints.push(["⇧R", "restart"]);
    }

    return hints;
  }, [
    filterMode,
    state.activePane,
    activeResourceRef,
    activeDetail,
    selectedResourcePortForwards,
    deleteTargets,
  ]);
}

export function useFooterHintRows(
  footerHints: [string, string][],
  terminalWidth: number,
): { footerHintsRow1: [string, string][]; footerHintsRow2: [string, string][] } {
  return useMemo(() => {
    const innerWidth = terminalWidth - 4;
    const row1: [string, string][] = [];
    const row2: [string, string][] = [];
    let used1 = 0;
    let used2 = 0;

    for (const [key, label] of footerHints) {
      const w = key.length + label.length + 3;
      const gap1 = row1.length === 0 ? 0 : 2;
      const gap2 = row2.length === 0 ? 0 : 2;
      if (used1 + gap1 + w <= innerWidth) {
        used1 += gap1 + w;
        row1.push([key, label]);
      } else if (used2 + gap2 + w <= innerWidth) {
        used2 += gap2 + w;
        row2.push([key, label]);
      }
    }

    return { footerHintsRow1: row1, footerHintsRow2: row2 };
  }, [footerHints, terminalWidth]);
}
