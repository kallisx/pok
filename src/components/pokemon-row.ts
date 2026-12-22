import { LEAGUES, type LeagueRanking, type PokemonPvPData } from "../types/pokemon.ts";
import { createTierBadge } from "./tier-badge.ts";

function createLeagueCell(ranking: LeagueRanking): HTMLTableCellElement {
  const cell = document.createElement("td");
  cell.className = "league";
  cell.append(createTierBadge(ranking));
  if (ranking.status === "ranked") {
    const rank = document.createElement("span");
    rank.className = "rank";
    rank.textContent = `#${ranking.rank}`;
    cell.append(rank);
  }
  return cell;
}

export function createPokemonRow(pokemon: PokemonPvPData): HTMLTableRowElement {
  const row = document.createElement("tr");

  const dex = document.createElement("td");
  dex.className = "dex";
  dex.textContent = String(pokemon.dex).padStart(3, "0");

  const name = document.createElement("th");
  name.scope = "row";
  name.textContent = pokemon.name;

  row.append(dex, name, ...LEAGUES.map((league) => createLeagueCell(pokemon.leagues[league])));
  return row;
}
