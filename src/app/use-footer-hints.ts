import { useMemo } from "react";

import { GLYPHS } from "./theme";
import { FOOTER_PADDING, HINT_CELL_OVERHEAD } from "./constants";
import type { ActivePortForward, PaneId, ResourceDetail, ResourceListItem, ResourceRef } from "../lib/k8s/types";
import { isHelmRelease } from "../lib/kubectl/kubectl-helpers";
import { KubectlService } from "../lib/kubectl/kubectl-service";

export function useFooterHints(
  filterMode: boolean,
  activePane: PaneId,
  activeResourceRef: ResourceRef | undefined,
  activeDetail: ResourceDetail | undefined,
  selectedResourcePortForwards: ActivePortForward[],
  activePortForwardsCount: number,
  deleteTargets: ReadonlyArray<ResourceListItem>,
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

    const isHelm = isHelmRelease(activeResourceRef);
    const hasResource = Boolean(activeResourceRef);
    const hasPortForwards =
      (activeDetail?.portForwards?.length ?? 0) > 0 || selectedResourcePortForwards.length > 0;

    if (activePane === "clusters") {
      return [
        [GLYPHS.tab, "panes"],
        ["↑↓", "kinds"],
        ["R", "refresh"],
      ];
    }

    if (activePane === "inspector") {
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
      ["⇧N", "history"],
      ...(activePortForwardsCount > 0 ? [["⇧F", "forwards"] as [string, string]] : []),
      ["?", "help"],
    ];

    if (!hasResource) return hints;

    if (isHelm) {
      hints.push(["E", "edit values"]);
      if (deleteTargets.length > 0) hints.push(["D", "delete"]);
      hints.push(["B", "rollback"], ["U", "upgrade"]);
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
    activePane,
    activeResourceRef,
    activeDetail,
    selectedResourcePortForwards,
    activePortForwardsCount,
    deleteTargets,
    kubectl,
  ]);
}

export function useFooterHintRows(
  footerHints: [string, string][],
  terminalWidth: number,
): { footerHintsRow1: [string, string][]; footerHintsRow2: [string, string][] } {
  return useMemo(() => {
    const innerWidth = terminalWidth - FOOTER_PADDING;
    const row1: [string, string][] = [];
    const row2: [string, string][] = [];
    let used1 = 0;
    let used2 = 0;

    for (const [key, label] of footerHints) {
      const w = key.length + label.length + HINT_CELL_OVERHEAD;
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
