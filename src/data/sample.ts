// ILLUSTRATIVE DATA ONLY. These ranks are invented to exercise the layout.
// Phase 2 replaces this file with real PvPoke data.
import { tierForRank } from "../logic/tiers";
import type { League, LeagueRanking, TableRow } from "../types/pokemon";

type SampleResult = number | "unranked" | "ineligible";

function ranking(league: League, result: SampleResult): LeagueRanking {
  return typeof result === "number"
    ? { status: "ranked", rank: result, tier: tierForRank(league, result) }
    : { status: result };
}

function row(
  dex: number,
  memberNames: string[],
  great: SampleResult,
  ultra: SampleResult,
  master: SampleResult,
): TableRow {
  return {
    dex,
    lineId: `sample-${dex}`,
    memberNames,
    leagues: {
      great: ranking("great", great),
      ultra: ranking("ultra", ultra),
      master: ranking("master", master),
    },
  };
}

export const SAMPLE_ROWS: TableRow[] = [
  row(1, ["Bulbasaur", "Ivysaur", "Venusaur"], 45, 62, 180),
  row(4, ["Charmander", "Charmeleon", "Charizard"], 70, 20, 95),
  row(7, ["Squirtle", "Wartortle", "Blastoise"], 210, 140, 260),
  row(10, ["Caterpie", "Metapod", "Butterfree"], 640, "unranked", "unranked"),
  row(131, ["Lapras"], 12, 110, 48),
  row(150, ["Mewtwo"], "ineligible", 33, 7),
];
