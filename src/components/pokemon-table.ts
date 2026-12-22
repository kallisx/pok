import type { TableRow } from "../types/pokemon";
import { createPokemonRow } from "./pokemon-row";

const COLUMNS = [
  { label: "#", className: "dex" },
  { label: "Evolution line", className: "" },
  { label: "Great", className: "league" },
  { label: "Ultra", className: "league" },
  { label: "Master", className: "league" },
];

export function createPokemonTable(rows: TableRow[]): HTMLTableElement {
  const table = document.createElement("table");

  const caption = table.createCaption();
  caption.className = "visually-hidden";
  caption.textContent = "PvP tier of each evolution line by league";

  const headerRow = table.createTHead().insertRow();
  for (const { label, className } of COLUMNS) {
    const th = document.createElement("th");
    th.scope = "col";
    th.className = className;
    th.textContent = label;
    headerRow.append(th);
  }

  table.createTBody().append(...rows.map(createPokemonRow));
  return table;
}
