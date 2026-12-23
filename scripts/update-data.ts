// Downloads PvPoke rankings and raw game data, and rewrites public/data. Existing files are left
// untouched unless every check passes.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { isRaidWorthy } from "../src/logic/raids.ts";
import type { MetadataFile, RankingsFile } from "../src/types/pokemon.ts";
import { buildLines, correctEvolutions, type EvolutionOverrides } from "./build-evolutions.ts";
import { addKeepInfo, type KeepOverride } from "./build-keep.ts";
import { parseRaidMoves, rateRaids, type RaidSourceEntry } from "./build-raids.ts";
import overridesJson from "./evolution-overrides.json" with { type: "json" };
import keepOverridesJson from "./keep-overrides.json" with { type: "json" };
import { buildPokemon, buildRankings, isSupported } from "./process-rankings.ts";
import type { GameMaster, SourceRanking } from "./pvpoke-types.ts";
import {
  validateAgainstPrevious,
  validateLines,
  validateLittleCup,
  validateOverrides,
  validateRaidMoves,
  validateRoles,
  validateSource,
} from "./validate-data.ts";

const REPO = "pvpoke/pvpoke";
const GAME_FILE_URL =
  "https://raw.githubusercontent.com/alexelgt/game_masters/HEAD/GAME_MASTER.json";
/** Pokémon ranked this high in Little Cup are never junk. */
const LITTLE_CUP_KEEP = 100;
const overrides: EvolutionOverrides = overridesJson;
const keepOverrides = keepOverridesJson as KeepOverride[];
const OUTPUT_DIR = join(import.meta.dirname, "..", "public", "data");

async function getJson<T>(url: string): Promise<T> {
  // GitHub Actions provides a token, which avoids the low limit for anonymous API calls.
  const token = process.env.GITHUB_TOKEN;
  const useToken = token && url.startsWith("https://api.github.com/");
  const response = await fetch(url, {
    signal: AbortSignal.timeout(60_000),
    headers: useToken ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) throw new Error(`${url} returned ${response.status}`);
  return (await response.json()) as T;
}

function stopOnErrors(errors: string[]): void {
  if (errors.length === 0) return;
  throw new Error(`Data rejected, existing files kept:\n  ${errors.join("\n  ")}`);
}

/** One record per line keeps the files compact but the Git diffs readable. */
function toLines(items: unknown[]): string {
  return `[\n${items.map((item) => JSON.stringify(item)).join(",\n")}\n]`;
}

async function main(): Promise<void> {
  const [commit] = await getJson<{ sha: string; commit: { committer: { date: string } } }[]>(
    `https://api.github.com/repos/${REPO}/commits?path=src/data&per_page=1`,
  );
  if (!commit) throw new Error("PvPoke commit not found");

  const base = `https://raw.githubusercontent.com/${REPO}/${commit.sha}/src/data`;
  const ranking = (cp: number) =>
    getJson<SourceRanking[]>(`${base}/rankings/all/overall/rankings-${cp}.json`);
  const [gameMaster, great, ultra, master, little, gameFile] = await Promise.all([
    getJson<GameMaster>(`${base}/gamemaster.json`),
    ranking(1500),
    ranking(2500),
    ranking(10000),
    getJson<SourceRanking[]>(`${base}/rankings/little/overall/rankings-500.json`),
    getJson<RaidSourceEntry[]>(GAME_FILE_URL),
  ]);
  const source = { great, ultra, master };
  stopOnErrors(validateSource(gameMaster, source));
  stopOnErrors(validateRoles(gameMaster, source));
  stopOnErrors(validateLittleCup(gameMaster, little, LITTLE_CUP_KEEP));
  const raidMoves = parseRaidMoves(gameFile);
  stopOnErrors(validateRaidMoves(gameMaster, raidMoves));
  const raids = rateRaids(
    gameMaster.pokemon.filter((entry) => entry.released && isSupported(entry)),
    gameMaster,
    raidMoves,
  );

  const sourcePokemon = buildPokemon(gameMaster);
  stopOnErrors(
    validateOverrides(
      sourcePokemon,
      overrides,
      keepOverrides.flatMap(({ ids }) => ids),
    ),
  );
  const pokemon = addKeepInfo(
    correctEvolutions(sourcePokemon, overrides),
    sourcePokemon,
    gameMaster,
    raids,
    [
      ...keepOverrides,
      {
        ids: little.slice(0, LITTLE_CUP_KEEP).map((entry) => entry.speciesId),
        reason: "little-cup",
      },
    ],
  );
  const lines = buildLines(pokemon, overrides);
  stopOnErrors(validateLines(pokemon, lines));

  const rankings = buildRankings(gameMaster, source);
  const metadata: MetadataFile = {
    sourceCommit: commit.sha,
    sourceDate: commit.commit.committer.date,
  };

  const rankingsPath = join(OUTPUT_DIR, "rankings.json");
  if (existsSync(rankingsPath)) {
    const previous = JSON.parse(readFileSync(rankingsPath, "utf8")) as RankingsFile;
    stopOnErrors(validateAgainstPrevious(rankings, previous));
  }

  const rankingsJson = `{
"moveNames": ${JSON.stringify(rankings.moveNames)},
"fastMoves": ${JSON.stringify(rankings.fastMoves)},
"ineligible": ${JSON.stringify(rankings.ineligible)},
"leagues": {
"great": ${toLines(rankings.leagues.great)},
"ultra": ${toLines(rankings.leagues.ultra)},
"master": ${toLines(rankings.leagues.master)}
}
}
`;

  mkdirSync(OUTPUT_DIR, { recursive: true });
  writeFileSync(join(OUTPUT_DIR, "pokemon.json"), `${toLines(pokemon)}\n`);
  writeFileSync(join(OUTPUT_DIR, "lines.json"), `${toLines(lines)}\n`);
  writeFileSync(rankingsPath, rankingsJson);
  writeFileSync(join(OUTPUT_DIR, "metadata.json"), `${JSON.stringify(metadata, null, 2)}\n`);

  console.log(`PvPoke ${commit.sha.slice(0, 7)} (${metadata.sourceDate})`);
  console.log(
    `${pokemon.length} Pokémon in ${lines.length} lines; ranked: great ${great.length}, ultra ${ultra.length}, master ${master.length}; raid-worthy: ${pokemon.filter(isRaidWorthy).length}`,
  );
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
