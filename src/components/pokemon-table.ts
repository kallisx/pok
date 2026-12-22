import type { PokemonPvPData } from "../types/pokemon.ts";
import { createPokemonRow } from "./pokemon-row.ts";

const COLUMNS = [
  { label: "#", className: "dex" },
  { label: "Pokémon", className: "" },
  { label: "Great", className: "league" },
  { label: "Ultra", className: "league" },
  { label: "Master", className: "league" },
];

export function createPokemonTable(pokemon: PokemonPvPData[]): HTMLTableElement {
  const table = document.createElement("table");

  const caption = table.createCaption();
  caption.className = "visually-hidden";
  caption.textContent = "PvP tier and rank of each Pokémon by league";

  const headerRow = table.createTHead().insertRow();
  for (const { label, className } of COLUMNS) {
    const th = document.createElement("th");
    th.scope = "col";
    th.className = className;
    th.textContent = label;
    headerRow.append(th);
  }

  table.createTBody().append(...pokemon.map(createPokemonRow));
  return table;
}
