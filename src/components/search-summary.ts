import type { Advice, Recommendation } from "../logic/advice.ts";
import { isRaidWorthy } from "../logic/raids.ts";
import { bestRoles, findBestSpecialty } from "../logic/roles.ts";
import { visibleLeagues, type Settings } from "../logic/settings.ts";
import { LEAGUES, type PokemonPvPData } from "../types/pokemon.ts";
import { LEAGUE_NAMES, ROLE_NAMES } from "./member-details.ts";
import { createTierBadge } from "./tier-badge.ts";

function createRecommendation(advice: Advice, { target, results }: Recommendation): HTMLElement {
  const item = document.createElement("p");
  item.className = "recommendation";

  let action = `Evolve to ${target.name}`;
  if (target === advice.member) action = advice.canEvolve ? "Keep it unevolved" : "Use it as it is";
  item.append(`${action}: `);

  for (const { league, ranking } of results) {
    const result = document.createElement("span");
    result.className = "recommendation-result";
    result.append(`${LEAGUE_NAMES[league]} `, createTierBadge(ranking));
    const role = bestRoles(league, ranking)[0];
    if (role) result.append(` ${ROLE_NAMES[role.role]}`);
    item.append(result);
  }

  const moves = new Set(results.flatMap(({ ranking }) => ranking.exclusiveMoves));
  if (moves.size > 0) item.append(`Needs ${[...moves].join(", ")} ★`);
  return item;
}

/** What a Pokémon without a good tier can still be used for. */
function describeOtherUses(member: PokemonPvPData, settings: Settings): string {
  const uses: string[] = [];
  const specialty = findBestSpecialty(member, visibleLeagues(settings));
  if (specialty) {
    uses.push(`specialist ${ROLE_NAMES[specialty.role]} in ${LEAGUE_NAMES[specialty.league]} League`);
  }
  if (settings.columns.includes("raid") && isRaidWorthy(member)) uses.push("useful in raids");
  return uses.length > 0 ? ` (${uses.join(", ")})` : "";
}

/** One shared card, because some Pokémon have many weak forms. */
function createNotRecommended(advice: Advice[], settings: Settings): HTMLElement {
  const section = document.createElement("section");
  section.className = "advice";
  const heading = document.createElement("h2");
  const leagues = visibleLeagues(settings);
  heading.textContent =
    leagues.length === LEAGUES.length
      ? "Not recommended for PvP"
      : `Not recommended for ${leagues.map((league) => LEAGUE_NAMES[league]).join(" or ")} League`;
  const names = document.createElement("p");
  names.className = "recommendation";
  names.textContent = advice
    .map(({ member }) => member.name + describeOtherUses(member, settings))
    .join(", ");
  section.append(heading, names);
  return section;
}

function createAdvice(advice: Advice): HTMLElement {
  const section = document.createElement("section");
  section.className = "advice";

  const heading = document.createElement("h2");
  heading.textContent = advice.member.name;
  section.append(heading);

  section.append(...advice.recommendations.map((entry) => createRecommendation(advice, entry)));
  return section;
}

export function createSearchSummary(advice: Advice[], settings: Settings): HTMLElement[] {
  if (visibleLeagues(settings).length === 0) return [];
  const useful = advice.filter(({ recommendations }) => recommendations.length > 0);
  const weak = advice.filter(({ recommendations }) => recommendations.length === 0);
  return [...useful.map(createAdvice), ...(weak.length > 0 ? [createNotRecommended(weak, settings)] : [])];
}
