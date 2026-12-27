import { arrangeDetails } from "../logic/details.ts";
import { findBestBuild, type Build } from "../logic/iv.ts";
import { bestRoles, findSpecialty, type RoleResult } from "../logic/roles.ts";
import type { Column } from "../logic/settings.ts";
import type { EvolutionLine, League, PokemonPvPData } from "../types/pokemon.ts";
import { element } from "./dom.ts";
import { KEEP_LABELS, LEAGUE_NAMES, ROLE_NAMES, typeName } from "./labels.ts";
import { createRaidBadge, createTierBadge } from "./tier-badge.ts";

/** Level cap for the best IVs. The IV evaluator offers other caps. */
const MAX_LEVEL = 50;

function formatBestIvs({ ivs, level, cp }: Build): string {
  return `Best IVs: ${ivs.atk}/${ivs.def}/${ivs.hp}, level ${level}, CP ${cp}`;
}

/** Marks exclusive moves with a star and puts the fast move first. */
function createMoves(moves: string[], exclusiveMoves: string[]): HTMLElement {
  const [fast, ...charged] = moves.map((move) =>
    exclusiveMoves.includes(move) ? `${move} ★` : move,
  );
  return element("p", "moves", [fast, charged.join(", ")].filter(Boolean).join(" + "));
}

function formatRoles(roles: RoleResult[]): string {
  return `Good as: ${roles.map(({ role, rank }) => `${ROLE_NAMES[role]} (#${rank})`).join(", ")}`;
}

function createRaidResult(member: PokemonPvPData, isBest: boolean): HTMLElement {
  const result = element("div", "result");
  const heading = element("div", "result-heading");
  heading.append(element("span", "result-league", "Raids"), createRaidBadge(member));
  result.append(heading);
  const { raid } = member;
  if (!raid) return result;

  heading.append(element("span", "result-rank", `#${raid.rank} ${typeName(raid.type)} attacker`));
  if (isBest) heading.append(element("span", "tag", "Best"));
  result.append(
    createMoves(raid.moves, raid.exclusiveMoves),
    element("p", "moves", `${raid.score}% of the best ${typeName(raid.type)} attacker`),
  );
  return result;
}

function createResult(
  league: League,
  member: PokemonPvPData,
  isBest: boolean,
): HTMLElement {
  const ranking = member.leagues[league];
  const result = element("div", "result");
  const heading = element("div", "result-heading");
  heading.append(element("span", "result-league", LEAGUE_NAMES[league]), createTierBadge(ranking));
  result.append(heading);

  if (ranking.status !== "ranked") return result;

  heading.append(element("span", "result-rank", `#${ranking.rank}, score ${ranking.score}`));
  if (isBest) heading.append(element("span", "tag", "Best"));
  if (findSpecialty(league, ranking)) heading.append(element("span", "tag", "Specialist"));
  if (ranking.needsXL) heading.append(element("span", "tag", "XL Candy"));

  const roles = bestRoles(league, ranking);
  if (roles.length > 0) result.append(element("p", "moves", formatRoles(roles)));
  result.append(
    createMoves(ranking.moves, ranking.exclusiveMoves),
    element("p", "moves", formatBestIvs(findBestBuild(member.stats, league, MAX_LEVEL))),
  );
  return result;
}

function describe(member: PokemonPvPData): string {
  const notes: string[] = [];
  notes.push(...(member.keep ?? []).map((reason) => KEEP_LABELS[reason]));
  if (member.secondMoveCost) {
    // PvPoke lists the normal cost; Shadow Pokémon cost 20% more.
    const cost = member.secondMoveCost * (member.shadow ? 1.2 : 1);
    notes.push(`Second charged move: ${cost.toLocaleString("en-US")} Stardust`);
  }
  if (member.regionalBranch) {
    notes.push("Evolving a regular Pokémon into this regional form may only be possible during special events");
  }
  return notes.join(". ");
}

function createMember(
  member: PokemonPvPData,
  columns: readonly Column[],
  isBest: (column: Column) => boolean,
): HTMLElement {
  const section = element("section", "member");
  const heading = element("div", "member-heading");
  // Types tell most forms apart, for example Ninetales and Ninetales (Alolan).
  heading.append(
    element("h2", "member-name", member.name),
    element("span", "types", `${member.types.map(typeName).join(" and ")} type`),
  );
  section.append(heading);
  const description = describe(member);
  if (description) section.append(element("p", "note", description));

  const results = element("div", "results");
  results.append(
    ...columns.map((column) =>
      column === "raid"
        ? createRaidResult(member, isBest(column))
        : createResult(column, member, isBest(column)),
    ),
  );
  section.append(results);
  return section;
}

export function createMemberDetails(
  line: EvolutionLine,
  includeShadow: boolean,
  columns: readonly Column[],
): HTMLElement {
  const { best, main, rest } = arrangeDetails(line, includeShadow, columns);
  const create = (member: PokemonPvPData) =>
    createMember(member, columns, (column) => line.members.length > 1 && best.get(column) === member);

  const details = element("div", "members");
  details.append(...main.map(create));
  if (rest.length > 0) {
    const others = element("details", "member other-forms");
    const names = rest.map(({ name }) => name).join(", ");
    others.append(element("summary", "", `Without a good result: ${names}`), ...rest.map(create));
    details.append(others);
  }
  return details;
}
