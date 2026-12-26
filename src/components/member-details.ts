import { findBestBuild, type Build } from "../logic/iv.ts";
import { findBestMember } from "../logic/line-ranking.ts";
import { findBestRaider } from "../logic/raids.ts";
import { bestRoles, findSpecialty, type RoleResult } from "../logic/roles.ts";
import { COLUMN_NAMES, type Column } from "../logic/settings.ts";
import {
  LEAGUES,
  type EvolutionLine,
  type KeepReason,
  type League,
  type PokemonPvPData,
  type Role,
} from "../types/pokemon.ts";
import { createRaidBadge, createTierBadge } from "./tier-badge.ts";

export const LEAGUE_NAMES: Record<League, string> = COLUMN_NAMES;

export const ROLE_NAMES: Record<Role, string> = {
  lead: "lead",
  closer: "closer",
  switch: "safe switch",
  charger: "charger",
  attacker: "attacker",
};

function element(tag: string, className: string, text = ""): HTMLElement {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

/** Level cap for the best IVs. The IV evaluator offers other caps. */
const MAX_LEVEL = 50;

export function typeName(type: string): string {
  return type.charAt(0).toUpperCase() + type.slice(1);
}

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

export const KEEP_LABELS: Record<KeepReason, string> = {
  legendary: "Legendary",
  mythical: "Mythical",
  "ultra-beast": "Ultra Beast",
  "region-exclusive": "Found only in some regions",
  mega: "Can Mega Evolve or undergo Primal Reversion",
  "future-evolution": "Has an evolution or form that is not released yet",
  "event-evolution": "May evolve into a regional form during special events",
  "gym-defender": "Strong gym defender",
  "little-cup": "Top 100 in Little Cup",
  "hard-to-find": "Hard to find",
};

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

export function createMemberDetails(
  line: EvolutionLine,
  includeShadow: boolean,
  columns: readonly Column[],
): HTMLElement {
  const details = element("div", "members");
  const leagues = LEAGUES.filter((league) => columns.includes(league));
  const best = Object.fromEntries(
    leagues.map((league) => [league, findBestMember(line, league, includeShadow)?.member]),
  );

  const bestRaider = findBestRaider(line, includeShadow)?.member;

  for (const member of line.members) {
    const section = element("section", "member");
    section.append(element("h2", "member-name", member.name));
    const description = describe(member);
    if (description) section.append(element("p", "member-notes", description));

    const results = element("div", "results");
    results.append(
      ...leagues.map((league) =>
        createResult(
          league,
          member,
          line.members.length > 1 && best[league] === member,
        ),
      ),
    );
    if (columns.includes("raid")) {
      results.append(createRaidResult(member, line.members.length > 1 && bestRaider === member));
    }
    section.append(results);
    details.append(section);
  }
  return details;
}
