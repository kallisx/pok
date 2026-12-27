import { raidTier } from "../logic/raids.ts";
import type { LeagueRanking, PokemonPvPData, Tier } from "../types/pokemon.ts";

/** The parts of a league ranking that the badge shows. Raid ratings use them too. */
type BadgeContent =
  | { status: "ranked"; tier: Tier; exclusiveMoves: string[] }
  | Exclude<LeagueRanking, { status: "ranked" }>;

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

export function createTierBadge(ranking: BadgeContent): HTMLElement {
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
    const star = decoration("★");
    star.className = "star";
    badge.append(star, hiddenText(`, ${label}`));
  }
  return badge;
}

export function createRaidBadge(member: PokemonPvPData | undefined): HTMLElement {
  const raid = member?.raid;
  if (!raid) return createTierBadge({ status: "unranked" });
  const { exclusiveMoves } = raid;
  return createTierBadge({ status: "ranked", tier: raidTier(raid), exclusiveMoves });
}
