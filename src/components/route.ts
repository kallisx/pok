import type { PokemonPvPData, Tier } from "../types/pokemon.ts";
import { element } from "./dom.ts";

/** With more branches than this, only the best one is named. */
const MAX_BRANCHES = 2;

export interface Goal {
  /** The regular form, also when the Shadow form is the best. */
  name: string;
  tier: Tier;
}

export function goalFor({ name }: PokemonPvPData, tier: Tier): Goal {
  return { name: name.replace(" (Shadow)", ""), tier };
}

/** Draws stages of evolution as stops, and lights the one worth reaching. */
export function createRoute(stages: string[][], goal: Goal | undefined): HTMLElement {
  const route = element("span", "route");
  for (const names of stages) {
    const stop = element("span", "stop");
    const isGoal = goal !== undefined && names.includes(goal.name);
    if (isGoal) stop.dataset["tier"] = goal.tier;
    const shown = names.length <= MAX_BRANCHES ? names : [isGoal ? goal.name : names[0]!];
    for (const name of shown) {
      stop.append(element("span", isGoal && name === goal.name ? "stop-name goal" : "stop-name", name));
    }
    const hidden = names.length - shown.length;
    if (hidden > 0) stop.append(element("span", "stop-name", `+${hidden} others`));
    route.append(stop);
  }
  return route;
}
