import { findBestMember } from "../logic/line-ranking.ts";
import {
  LEAGUES,
  type EvolutionLine,
  type KeepReason,
  type League,
  type LeagueRanking,
  type PokemonPvPData,
  type RaidRating,
} from "../types/pokemon.ts";
import { createTierBadge } from "./tier-badge.ts";

export const LEAGUE_NAMES: Record<League, string> = {
  great: "Great",
  ultra: "Ultra",
  master: "Master",
};

function element(tag: string, className: string, text = ""): HTMLElement {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

function createResult(league: League, ranking: LeagueRanking, isBest: boolean): HTMLElement {
  const result = element("div", "result");
  const heading = element("div", "result-heading");
  heading.append(element("span", "result-league", LEAGUE_NAMES[league]), createTierBadge(ranking));
  result.append(heading);

  if (ranking.status !== "ranked") return result;

  heading.append(element("span", "result-rank", `#${ranking.rank}, score ${ranking.score}`));
  if (isBest) heading.append(element("span", "tag", "Best"));
  if (ranking.needsXL) heading.append(element("span", "tag", "XL Candy"));

  const moves = ranking.moves.map((move) =>
    ranking.exclusiveMoves.includes(move) ? `${move} ★` : move,
  );
  const [fast, ...charged] = moves;
  result.append(element("p", "moves", [fast, charged.join(", ")].filter(Boolean).join(" + ")));
  return result;
}

const KEEP_LABELS: Record<KeepReason, string> = {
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

function describeRaid(raid: RaidRating): string {
  const moves = raid.moves.map((move) => (raid.exclusiveMoves.includes(move) ? `${move} ★` : move));
  const type = raid.type[0]!.toUpperCase() + raid.type.slice(1);
  return `Raids: #${raid.rank} ${type} attacker with ${moves.join(" + ")}`;
}

function describe(member: PokemonPvPData): string {
  const notes: string[] = [];
  if (member.raid) notes.push(describeRaid(member.raid));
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

export function createMemberDetails(line: EvolutionLine, includeShadow: boolean): HTMLElement {
  const details = element("div", "members");
  const best = Object.fromEntries(
    LEAGUES.map((league) => [league, findBestMember(line, league, includeShadow)?.member]),
  );

  for (const member of line.members) {
    const section = element("section", "member");
    section.append(element("h2", "member-name", member.name));
    const description = describe(member);
    if (description) section.append(element("p", "member-notes", description));

    const results = element("div", "results");
    results.append(
      ...LEAGUES.map((league) =>
        createResult(
          league,
          member.leagues[league],
          line.members.length > 1 && best[league] === member,
        ),
      ),
    );
    section.append(results);
    details.append(section);
  }
  return details;
}
