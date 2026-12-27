import type { Advice, Recommendation } from "../logic/advice.ts";
import { isRaidWorthy } from "../logic/raids.ts";
import { bestRoles, findBestSpecialty } from "../logic/roles.ts";
import { findPath } from "../logic/route.ts";
import { visibleLeagues, type Settings } from "../logic/settings.ts";
import { LEAGUES, type PokemonPvPData, type Tier } from "../types/pokemon.ts";
import { element } from "./dom.ts";
import { LEAGUE_NAMES, ROLE_NAMES } from "./labels.ts";
import { createRoute } from "./route.ts";
import { createTierBadge } from "./tier-badge.ts";

function describeAction({ member, canEvolve }: Advice, target: PokemonPvPData): string {
  if (target !== member) return `Evolve to ${target.name}`;
  return canEvolve ? `Keep ${member.name} unevolved` : `Use ${member.name} as it is`;
}

function createRecommendation(advice: Advice, { target, results }: Recommendation): HTMLElement {
  const section = element("section", "answer");
  section.append(element("h2", "", describeAction(advice, target)));

  if (target !== advice.member) {
    const [first] = results.map(({ ranking }) => ranking.tier).sort((a, b) => order(a) - order(b));
    const path = findPath(advice.line, advice.member, target).map(({ name }) => [name]);
    section.append(createRoute(path, first && { name: target.name, tier: first }));
  }

  const tiles = element("div", "tiles");
  for (const { league, ranking } of results) {
    const tile = element("div", "tile");
    tile.dataset["tier"] = ranking.tier;
    const label = element("span", "tile-label", LEAGUE_NAMES[league]);
    const role = bestRoles(league, ranking)[0];
    if (role) label.append(" ", element("small", "", ROLE_NAMES[role.role]));
    tile.append(label, " ", createTierBadge(ranking));
    tiles.append(tile);
  }
  section.append(tiles);

  const moves = new Set(results.flatMap(({ ranking }) => ranking.exclusiveMoves));
  if (moves.size > 0) section.append(element("p", "needs", `★ Needs ${[...moves].join(", ")}`));
  return section;
}

const order = (tier: Tier) => "SABCD".indexOf(tier);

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

/** One shared answer, because some Pokémon have many weak forms. */
function createNotRecommended(advice: Advice[], settings: Settings): HTMLElement {
  const leagues = visibleLeagues(settings);
  const where =
    leagues.length === LEAGUES.length
      ? "PvP"
      : `${leagues.map((league) => LEAGUE_NAMES[league]).join(" or ")} League`;
  const names = advice.map(({ member }) => member.name + describeOtherUses(member, settings));
  const section = element("section", "answer");
  section.append(element("h2", "", `Not recommended for ${where}`), element("p", "", names.join(", ")));
  return section;
}

export function createSearchSummary(advice: Advice[], settings: Settings): HTMLElement[] {
  if (visibleLeagues(settings).length === 0) return [];
  const weak = advice.filter(({ recommendations }) => recommendations.length === 0);
  return [
    ...advice.flatMap((one) => one.recommendations.map((entry) => createRecommendation(one, entry))),
    ...(weak.length > 0 ? [createNotRecommended(weak, settings)] : []),
  ];
}
