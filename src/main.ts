import "./styles.css";
import { createIvEvaluator } from "./components/iv-evaluator.ts";
import { createJunkPanel } from "./components/junk-panel.ts";
import { createPokemonTable } from "./components/pokemon-table.ts";
import { createSearchControls } from "./components/search-controls.ts";
import { createSearchSummary } from "./components/search-summary.ts";
import { loadData } from "./data/rankings.ts";
import { findAdvice } from "./logic/advice.ts";
import { selectLines, type ViewOptions } from "./logic/filters.ts";
import { junkSearchText } from "./logic/junk.ts";

const DEFAULT_OPTIONS: ViewOptions = {
  query: "",
  show: "all",
  league: "any",
  minTier: "any",
  includeShadow: false,
  sort: "dex",
};

function getElement(id: string): HTMLElement {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing #${id}`);
  return element;
}

const pokedex = getElement("pokedex");
const summary = getElement("summary");
const count = getElement("count");

try {
  const { lines, metadata } = await loadData();
  const date = new Date(metadata.sourceDate).toLocaleDateString("en-GB", {
    dateStyle: "long",
    timeZone: "UTC",
  });
  getElement("data-date").textContent = `, updated ${date}`;

  const table = createPokemonTable();
  const junkPanel = createJunkPanel(junkSearchText(lines));
  const ivEvaluator = createIvEvaluator(lines);
  const update = (options: ViewOptions) => {
    ivEvaluator.setQuery(options.query);
    const selected = selectLines(lines, options);
    table.show(selected, options);
    summary.replaceChildren(
      ...(options.show === "junk" ? [junkPanel] : []),
      ...createSearchSummary(findAdvice(lines, options.query, options.includeShadow)),
    );
    count.textContent =
      selected.length === 0
        ? "No evolution lines match. Try another name or a lower tier."
        : `${selected.length} evolution line${selected.length === 1 ? "" : "s"}`;
  };

  getElement("controls").replaceChildren(createSearchControls(update));
  getElement("iv").replaceChildren(ivEvaluator.element);
  pokedex.replaceChildren(table.element);
  update(DEFAULT_OPTIONS);
} catch (error) {
  console.error(error);
  pokedex.textContent = "The rankings could not be loaded. Reload the page to try again.";
}
