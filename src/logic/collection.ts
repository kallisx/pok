import {
  type BaseStats,
  type EvolutionLine,
  type KeepReason,
  type League,
  type PokemonPvPData,
} from "../types/pokemon.ts";
import { tierNeedsXL, verdictFor } from "./iv-evaluation.ts";
import { findLevel, rankIvs, type IvRank } from "./iv.ts";
import { reachableMembers, type RankedResult } from "./line-ranking.ts";
import { isRaidWorthy } from "./raids.ts";
import { findSpecialty } from "./roles.ts";
import { junkRules, visibleLeagues, type Settings } from "./settings.ts";

/** One of the user's own Pokémon. */
export interface SavedPokemon {
  speciesId: string;
  ivs: BaseStats;
  cp?: number;
}

export interface Collection {
  maxLevel: number;
  pokemon: SavedPokemon[];
}

export const LEVEL_CAPS = [50, 40, 51];
export const EMPTY_COLLECTION: Collection = { maxLevel: 50, pokemon: [] };

/** What one Pokémon could become in one league. */
export interface Prospect {
  league: League;
  target: PokemonPvPData;
  ranking: RankedResult;
  iv: IvRank;
  /** Its level is already above what the league allows. */
  tooStrong: boolean;
}

export type Verdict =
  | { kind: "use"; prospect: Prospect; action: "evolve" | "power-up" | "ready"; weak: boolean }
  /** The best remaining one for raids, a hidden league, or a tier that needs XL Candy. */
  | { kind: "keep"; uses: (League | "raid")[] }
  /** Nothing to use it for, but the species is worth a second look before a transfer. */
  | { kind: "check"; reasons: KeepReason[] }
  | { kind: "extra" };

export interface Plan {
  saved: SavedPokemon;
  member: PokemonPvPData;
  /** One per visible league, or undefined where nothing is ranked. */
  prospects: (Prospect | undefined)[];
  verdict: Verdict;
}

export interface Group {
  line: EvolutionLine;
  shadow: boolean;
  plans: Plan[];
}

interface Use {
  league: League;
  target: PokemonPvPData;
  weight: number;
  rank: number;
}

interface Copy {
  saved: SavedPokemon;
  member: PokemonPvPData;
  level: number | undefined;
  reachable: PokemonPvPData[];
}

const TIER_WEIGHTS = { S: 5, A: 4, B: 3, C: 2, D: 0 };
const SPECIALIST_WEIGHT = 1;
/** Keeps the search for the best division small. Only lines with many branches have more. */
const MAX_USES = 10;
/** Every single one may matter, so a better one does not make these redundant. */
const ALWAYS_CHECK: KeepReason[] = [
  "legendary", "mythical", "ultra-beast", "gym-defender", "little-cup",
];

const isIv = (value: unknown) => Number.isInteger(value) && Number(value) >= 0 && Number(value) <= 15;

/** Accepts anything, because stored data may be old or damaged. Keeps every readable entry. */
export function parseCollection(text: string | null): Collection {
  let stored: { maxLevel?: unknown; pokemon?: unknown } | null = null;
  try {
    stored = JSON.parse(text ?? "null");
  } catch {
    // Unreadable data is the same as none.
  }
  if (typeof stored !== "object" || stored === null) return EMPTY_COLLECTION;
  const entries: unknown[] = Array.isArray(stored.pokemon) ? stored.pokemon : [];
  return {
    maxLevel: LEVEL_CAPS.find((cap) => cap === stored.maxLevel) ?? EMPTY_COLLECTION.maxLevel,
    pokemon: entries.flatMap((entry) => {
      const { speciesId, ivs, cp } = (entry ?? {}) as Partial<SavedPokemon>;
      if (typeof speciesId !== "string" || !ivs) return [];
      const { atk, def, hp } = ivs;
      if (![atk, def, hp].every(isIv)) return [];
      const known = Number.isInteger(cp) && Number(cp) >= 10;
      return [{ speciesId, ivs: { atk, def, hp }, ...(known ? { cp: Number(cp) } : {}) }];
    }),
  };
}

function weightOf(league: League, ranking: RankedResult): number {
  return TIER_WEIGHTS[ranking.tier] || (findSpecialty(league, ranking) ? SPECIALIST_WEIGHT : 0);
}

/** Every worthwhile combination of league and final form. */
function findUses(
  line: EvolutionLine,
  members: Iterable<PokemonPvPData>,
  leagues: readonly League[],
  maxLevel: number,
): Use[] {
  const usesIn = (target: PokemonPvPData, league: League): Use[] => {
    const ranking = target.leagues[league];
    if (!target.released || ranking.status !== "ranked") return [];
    if (tierNeedsXL(league, ranking, maxLevel)) return [];
    const weight = weightOf(league, ranking);
    return weight > 0 ? [{ league, target, weight, rank: ranking.rank }] : [];
  };
  return [...members]
    .flatMap((target) =>
      leagues.flatMap((league) =>
        usesIn(target, league).filter(({ weight }) =>
          // Stopping early only makes sense if the evolutions are worse.
          reachableMembers(line, target)
            .slice(1)
            .every((next) => usesIn(next, league).every((use) => use.weight < weight)),
        ),
      ),
    )
    .sort((a, b) => b.weight - a.weight || a.rank - b.rank);
}

function assess(copy: Copy, league: League, target: PokemonPvPData, maxLevel: number): Prospect | undefined {
  const ranking = target.leagues[league];
  if (ranking.status !== "ranked") return undefined;
  const iv = rankIvs(target.stats, copy.saved.ivs, league, maxLevel);
  const tooStrong = copy.level !== undefined && copy.level > iv.build.level;
  return { league, target, ranking, iv, tooStrong };
}

/**
 * Gives each use its own Pokémon, because powering one up for Ultra League
 * makes it too strong for Great League. Better tiers come first, then better
 * IVs in total. Weak IVs are used only where nothing else is left.
 */
function assignUses(copies: Copy[], uses: Use[], maxLevel: number): Map<Copy, Prospect> {
  interface State {
    score: number;
    chosen: [Copy, Prospect][];
  }
  // Index: a bit for each use that has been given a Pokémon.
  let states: (State | undefined)[] = new Array(1 << uses.length).fill(undefined);
  states[0] = { score: 0, chosen: [] };
  for (const copy of copies) {
    const next = [...states];
    uses.forEach(({ league, target, weight }, index) => {
      if (!copy.reachable.includes(target)) return;
      const prospect = assess(copy, league, target, maxLevel);
      if (!prospect || prospect.tooStrong) return;
      const { percent } = prospect.iv;
      const isWeak = verdictFor(percent) === "Weak";
      const value = isWeak ? weight + percent / 100 : weight * 1000 + percent;
      states.forEach((state, taken) => {
        if (!state || taken & (1 << index)) return;
        const score = state.score + value;
        const key = taken | (1 << index);
        if (score > (next[key]?.score ?? 0)) {
          next[key] = { score, chosen: [...state.chosen, [copy, prospect]] };
        }
      });
    });
    states = next;
  }
  const best = states.reduce((a, b) => (b && b.score > (a?.score ?? -1) ? b : a), undefined);
  return new Map(best?.chosen);
}

function bestProspect(copy: Copy, league: League, maxLevel: number): Prospect | undefined {
  const [target] = copy.reachable
    .flatMap((member) => {
      const ranking = member.leagues[league];
      return member.released && ranking.status === "ranked" ? [{ member, rank: ranking.rank }] : [];
    })
    .sort((a, b) => a.rank - b.rank);
  return target && assess(copy, league, target.member, maxLevel);
}

function planGroup(line: EvolutionLine, copies: Copy[], maxLevel: number, settings: Settings): Plan[] {
  const leagues = visibleLeagues(settings);
  const rules = junkRules(settings);
  const members = new Set(copies.flatMap(({ reachable }) => reachable));
  // A visible league that the user does not keep Pokémon for is only informative.
  const played = leagues.filter((league) => rules.leagues.includes(league));
  const uses = findUses(line, members, played, maxLevel).slice(0, MAX_USES);
  const assigned = assignUses(copies, uses, maxLevel);
  const spare = copies.filter((copy) => !assigned.has(copy));

  const kept = new Map<Copy, (League | "raid")[]>();
  const keep = (copy: Copy, use: League | "raid") => kept.set(copy, [...(kept.get(copy) ?? []), use]);

  // Whatever protects a species from the junk list also keeps the best one here.
  const others = findUses(line, members, rules.leagues, Math.max(maxLevel, 50)).filter(
    ({ league, target }) => !uses.some((use) => use.league === league && use.target === target),
  );
  for (const { league, target } of others) {
    const [best] = spare
      .filter(({ reachable }) => reachable.includes(target))
      .flatMap((copy) => {
        const prospect = assess(copy, league, target, maxLevel);
        return prospect && !prospect.tooStrong ? [{ copy, percent: prospect.iv.percent }] : [];
      })
      .sort((a, b) => b.percent - a.percent);
    if (best && !kept.get(best.copy)?.includes(league)) keep(best.copy, league);
  }

  if (rules.raids) {
    const total = ({ saved: { ivs } }: Copy) => ivs.atk * 100 + ivs.def + ivs.hp;
    // One that is powered up for Master League can fight in raids as well.
    const [best] = copies
      .filter((copy) => !assigned.has(copy) || assigned.get(copy)?.league === "master")
      .filter(({ reachable }) => reachable.some((member) => member.released && isRaidWorthy(member)))
      .sort((a, b) => total(b) - total(a));
    if (best && !assigned.has(best)) keep(best, "raid");
  }

  const someKept = assigned.size + kept.size > 0;
  const verdictOf = (copy: Copy): Verdict => {
    const prospect = assigned.get(copy);
    if (prospect) {
      const { target, iv } = prospect;
      const isFinal = target === copy.member;
      const action = !isFinal ? "evolve" : copy.level === iv.build.level ? "ready" : "power-up";
      return { kind: "use", prospect, action, weak: verdictFor(iv.percent) === "Weak" };
    }
    const keptFor = kept.get(copy);
    if (keptFor) return { kind: "keep", uses: keptFor };
    const reasons = [...new Set(copy.reachable.flatMap((member) => member.keep ?? []))].filter(
      (reason) =>
        (rules.littleCup || reason !== "little-cup") &&
        (!someKept || ALWAYS_CHECK.includes(reason)),
    );
    const isIncomplete = copy.reachable.some((member) =>
      rules.leagues.some((league) => member.leagues[league].status === "missing"),
    );
    return reasons.length > 0 || isIncomplete ? { kind: "check", reasons } : { kind: "extra" };
  };

  const order = { use: 0, keep: 1, check: 2, extra: 3 };
  const rankOf = ({ verdict }: Plan) =>
    verdict.kind === "use" ? leagues.indexOf(verdict.prospect.league) : 0;
  const bestPercent = ({ prospects }: Plan) =>
    Math.max(0, ...prospects.map((prospect) => prospect?.iv.percent ?? 0));
  return copies
    .map((copy) => {
      const verdict = verdictOf(copy);
      const prospects = leagues.map((league) =>
        verdict.kind === "use" && verdict.prospect.league === league
          ? verdict.prospect
          : bestProspect(copy, league, maxLevel),
      );
      return { saved: copy.saved, member: copy.member, prospects, verdict };
    })
    .sort(
      (a, b) =>
        order[a.verdict.kind] - order[b.verdict.kind] ||
        rankOf(a) - rankOf(b) ||
        bestPercent(b) - bestPercent(a),
    );
}

/**
 * Compares Pokémon of the same evolution line, because they compete for the
 * same uses. Shadow Pokémon are separate. Unknown species are left out.
 */
export function planCollection(
  lines: EvolutionLine[],
  { maxLevel, pokemon }: Collection,
  settings: Settings,
): Group[] {
  const wanted = new Set(pokemon.map(({ speciesId }) => speciesId));
  return lines.flatMap((line) =>
    [false, true].flatMap((shadow) => {
      const members = new Map(
        line.members
          .filter((member) => member.shadow === shadow && wanted.has(member.speciesId))
          .map((member) => [member.speciesId, member]),
      );
      const copies = pokemon.flatMap((saved): Copy[] => {
        const member = members.get(saved.speciesId);
        if (!member) return [];
        const level = saved.cp === undefined ? undefined : findLevel(member.stats, saved.ivs, saved.cp);
        return [{ saved, member, level, reachable: reachableMembers(line, member) }];
      });
      return copies.length > 0
        ? [{ line, shadow, plans: planGroup(line, copies, maxLevel, settings) }]
        : [];
    }),
  );
}
