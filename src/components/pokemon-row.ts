import { LEAGUES, type TableRow } from "../types/pokemon";
import { createTierBadge } from "./tier-badge";

export function createPokemonRow(row: TableRow): HTMLTableRowElement {
  const tr = document.createElement("tr");

  const dex = document.createElement("td");
  dex.className = "dex";
  dex.textContent = String(row.dex).padStart(3, "0");

  const line = document.createElement("th");
  line.scope = "row";
  line.textContent = row.memberNames.join(" → ");

  tr.append(dex, line);

  for (const league of LEAGUES) {
    const cell = document.createElement("td");
    cell.className = "league";
    cell.append(createTierBadge(row.leagues[league]));
    tr.append(cell);
  }

  return tr;
}
