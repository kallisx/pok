import type { BaseStats } from "../types/pokemon.ts";
import { element } from "./dom.ts";

const STATS = [["atk", "Attack"], ["def", "Defense"], ["hp", "HP"]] as const;

/** Bars like in the game's appraisal. The numbers are always written next to them. */
export function createIvBars(ivs: BaseStats | undefined, showNames = false): HTMLElement {
  const bars = element("span", "iv-bars");
  bars.setAttribute("aria-hidden", "true");
  for (const [stat, name] of STATS) {
    if (showNames) bars.append(element("span", "", name));
    const bar = element("span", "iv-bar");
    bar.style.setProperty("--iv", String(ivs?.[stat] ?? 0));
    bars.append(bar);
  }
  return bars;
}
