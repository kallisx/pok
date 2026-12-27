import {
  findBestUse,
  tierNeedsXL,
  verdictFor,
  type BestUse,
  type LeagueEvaluation,
  type MemberEvaluation,
} from "../logic/iv-evaluation.ts";
import { IV_COMBINATIONS, type Build } from "../logic/iv.ts";
import {
  compareDamage,
  findOpponents,
  OPPONENT_COUNT,
  type DamageChanges,
} from "../logic/matchups.ts";
import { isRaidWorthy } from "../logic/raids.ts";
import { findBestSpecialty } from "../logic/roles.ts";
import { visibleLeagues, type Settings } from "../logic/settings.ts";
import {
  LEAGUES,
  type BaseStats,
  type EvolutionLine,
  type League,
  type PokemonPvPData,
} from "../types/pokemon.ts";
import { element } from "./dom.ts";
import { formatPercent } from "./iv-list.ts";
import { LEAGUE_NAMES, ROLE_NAMES } from "./labels.ts";
import { createTierBadge } from "./tier-badge.ts";

export interface IvResults {
  element: HTMLDetailsElement;
  /** Fills in the details and returns the best use in one sentence. */
  show(evaluations: MemberEvaluation[], maxLevel: number, settings: Settings): string;
}

const formatIvs = ({ atk, def, hp }: BaseStats) => `${atk}/${def}/${hp}`;
const formatBuild = ({ level, cp }: Build) => `level ${level}, CP ${cp}`;

function describeBestUse(
  use: BestUse | undefined,
  evaluations: MemberEvaluation[],
  leagues: readonly League[],
  showRaids: boolean,
): string {
  if (!use) {
    const raider = showRaids
      ? evaluations.find(({ member }) => isRaidWorthy(member))?.member
      : undefined;
    const raidNote = raider ? ` ${raider.name} is useful in raids, where high Attack is better.` : "";
    for (const { member } of evaluations) {
      const specialty = findBestSpecialty(member, leagues);
      if (!specialty) continue;
      const { role, league } = specialty;
      return `Only a specialist: ${member.name} as a ${ROLE_NAMES[role]} in ${LEAGUE_NAMES[league]} League.${raidNote}`;
    }
    const where = leagues.length === LEAGUES.length ? "any league" : "the leagues you show";
    return `Not recommended for PvP in ${where}, whatever the IVs.${raidNote}`;
  }
  const { member, league, ranking, iv } = use;
  const where = `${member.name} in ${LEAGUE_NAMES[league]} League`;
  const verdict = verdictFor(iv.percent);
  return verdict === "Weak"
    ? `Best use: ${where}. ${ranking.tier}-tier Pokémon, but weak IVs, so a better one is worth looking for.`
    : `Best use: ${where}. ${ranking.tier}-tier Pokémon, ${verdict.toLowerCase()} IVs.`;
}

function createDamageChanges(changes: DamageChanges): HTMLElement {
  const groups: [label: string, names: string[]][] = [
    [`${changes.move} deals more to`, changes.dealsMore],
    [`${changes.move} deals less to`, changes.dealsLess],
    ["Takes less per fast move from", changes.takesLess],
    ["Takes more per fast move from", changes.takesMore],
  ];
  const used = groups.filter(([, names]) => names.length > 0);
  if (used.length === 0) return element("p", "moves", "Same fast move damage as the best IVs.");

  const details = element("details", "damage");
  const better = changes.dealsMore.length + changes.takesLess.length;
  const worse = changes.dealsLess.length + changes.takesMore.length;
  details.append(element("summary", "", `Fast move damage: ${better} better, ${worse} worse`));
  for (const [label, names] of used) {
    details.append(element("p", "", `${label}: ${names.join(", ")}`));
  }
  return details;
}

function createLeagueResult(
  { league, ranking, iv }: LeagueEvaluation,
  member: PokemonPvPData,
  maxLevel: number,
  opponentsFor: (league: League) => ReturnType<typeof findOpponents>,
): HTMLElement {
  const result = element("div", "result");
  const heading = element("div", "result-heading");
  heading.append(element("span", "result-league", LEAGUE_NAMES[league]), createTierBadge(ranking));
  result.append(heading);
  if (ranking.status !== "ranked" || !iv) return result;

  const verdict = verdictFor(iv.percent);
  const tag = element("span", "iv-verdict", `${verdict} IVs`);
  tag.dataset["verdict"] = verdict;
  heading.append(tag);
  if (iv.build.level > 40) heading.append(element("span", "tag", "XL Candy"));

  result.append(
    element(
      "p",
      "moves",
      `IV rank #${iv.rank} of ${IV_COMBINATIONS}, ${formatPercent(iv.percent)} of the best`,
    ),
    element("p", "moves", `Yours: ${formatIvs(iv.build.ivs)}, ${formatBuild(iv.build)}`),
    element("p", "moves", `Best: ${formatIvs(iv.best.ivs)}, ${formatBuild(iv.best)}`),
  );
  if (tierNeedsXL(league, ranking, maxLevel)) {
    result.append(element("p", "moves", "The tier assumes XL Candy, so expect worse results."));
  }
  // Fine details would only distract when the species itself is weak.
  if (ranking.tier !== "D" && ranking.fastMove) {
    const changes = compareDamage(
      member,
      ranking.fastMove,
      iv.build,
      iv.best,
      opponentsFor(league),
    );
    if (changes) result.append(createDamageChanges(changes));
  }
  return result;
}

/** The full results of one Pokémon and its evolutions. */
export function createIvResults(lines: EvolutionLine[]): IvResults {
  const opponents = new Map<League, ReturnType<typeof findOpponents>>();
  const opponentsFor = (league: League) => {
    const known = opponents.get(league) ?? findOpponents(lines, league);
    opponents.set(league, known);
    return known;
  };

  const members = element("div", "members");
  const panel = element("details", "panel iv-single");
  panel.append(
    element("summary", "", "Full results for the IVs above"),
    members,
    element(
      "p",
      "note",
      `The tier rates the species, and the IV rank rates your own Pokémon. A Pokémon already above the listed level cannot enter that league. Fast move damage is compared with the best IVs against the top ${OPPONENT_COUNT} Pokémon, and does not tell who wins.`,
    ),
  );

  return {
    element: panel,
    show(evaluations, maxLevel, settings) {
      members.replaceChildren(
        ...evaluations.map(({ member, leagues }) => {
          const section = element("section", "member");
          const grid = element("div", "results");
          grid.append(
            ...leagues.map((entry) => createLeagueResult(entry, member, maxLevel, opponentsFor)),
          );
          section.append(element("h3", "member-name", member.name), grid);
          return section;
        }),
      );
      return describeBestUse(
        findBestUse(evaluations, maxLevel),
        evaluations,
        visibleLeagues(settings),
        settings.columns.includes("raid"),
      );
    },
  };
}
