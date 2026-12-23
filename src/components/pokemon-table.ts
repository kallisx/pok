import type { EvolutionLine } from "../types/pokemon.ts";
import type { ViewOptions } from "../logic/filters.ts";
import { createPokemonRow } from "./pokemon-row.ts";

const COLUMNS = [
  { label: "#", className: "dex" },
  { label: "Evolution line", className: "" },
  { label: "Great", className: "league" },
  { label: "Ultra", className: "league" },
  { label: "Master", className: "league" },
  { label: "Raids", className: "league" },
];

export interface PokemonTable {
  element: HTMLTableElement;
  show(lines: EvolutionLine[], view: Pick<ViewOptions, "show" | "includeShadow">): void;
}

export function createPokemonTable(): PokemonTable {
  const table = document.createElement("table");

  const caption = table.createCaption();
  caption.className = "visually-hidden";
  caption.textContent = "Best PvP tier by league and best raid tier in each evolution line";

  const headerRow = table.createTHead().insertRow();
  for (const { label, className } of COLUMNS) {
    const th = document.createElement("th");
    th.scope = "col";
    th.className = className;
    th.textContent = label;
    headerRow.append(th);
  }
  const body = table.createTBody();

  // Rows are reused, so filtering is fast and expanded rows stay expanded.
  const caches = new Map<string, Map<string, HTMLElement[]>>();

  return {
    element: table,
    show(lines, { show, includeShadow }) {
      const key = `${show} ${includeShadow}`;
      const cache = caches.get(key) ?? new Map<string, HTMLElement[]>();
      caches.set(key, cache);
      const rows = lines.flatMap((line) => {
        let pair = cache.get(line.lineId);
        if (!pair) {
          pair = createPokemonRow(line, includeShadow, show === "junk");
          cache.set(line.lineId, pair);
        }
        return pair;
      });
      body.replaceChildren(...rows);
    },
  };
}
