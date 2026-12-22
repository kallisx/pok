import type { LeagueRanking } from "../types/pokemon.ts";

const STATUS_LABELS = {
  unranked: "Not ranked",
  ineligible: "Ineligible",
  unreleased: "Not released",
  missing: "No data",
} as const;

function hiddenText(text: string): HTMLElement {
  const span = document.createElement("span");
  span.className = "visually-hidden";
  span.textContent = text;
  return span;
}

function decoration(text: string): HTMLElement {
  const span = document.createElement("span");
  span.setAttribute("aria-hidden", "true");
  span.textContent = text;
  return span;
}

export function createTierBadge(ranking: LeagueRanking): HTMLElement {
  const badge = document.createElement("span");
  badge.className = "tier";

  if (ranking.status !== "ranked") {
    const label = STATUS_LABELS[ranking.status];
    badge.title = label;
    badge.append(decoration("–"), hiddenText(label));
    return badge;
  }

  badge.dataset.tier = ranking.tier;
  badge.append(ranking.tier);
  if (ranking.exclusiveMoves.length > 0) {
    const label = `Needs exclusive move: ${ranking.exclusiveMoves.join(", ")}`;
    badge.title = label;
    badge.append(decoration(" ★"), hiddenText(`, ${label}`));
  }
  return badge;
}
