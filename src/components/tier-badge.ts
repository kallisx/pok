import type { LeagueRanking } from "../types/pokemon";

const STATUS_LABELS = {
  unranked: "Not ranked",
  ineligible: "Ineligible",
  unreleased: "Not released",
  missing: "No data",
} as const;

export function createTierBadge(ranking: LeagueRanking): HTMLElement {
  const badge = document.createElement("span");
  badge.className = "tier";

  if (ranking.status === "ranked") {
    badge.dataset.tier = ranking.tier;
    badge.textContent = ranking.tier;
    return badge;
  }

  const dash = document.createElement("span");
  dash.setAttribute("aria-hidden", "true");
  dash.textContent = "–";

  const label = document.createElement("span");
  label.className = "visually-hidden";
  label.textContent = STATUS_LABELS[ranking.status];

  badge.title = STATUS_LABELS[ranking.status];
  badge.append(dash, label);
  return badge;
}
