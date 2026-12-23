import "./styles.css";
import { createIvEvaluator } from "./components/iv-evaluator.ts";
import { createJunkPanel } from "./components/junk-panel.ts";
import { createPokemonTable } from "./components/pokemon-table.ts";
import { createSettingsPanel } from "./components/settings-panel.ts";
import { createSearchControls, type SearchOptions } from "./components/search-controls.ts";
import { createSearchSummary } from "./components/search-summary.ts";
import { loadData } from "./data/rankings.ts";
import { loadSettings, saveSettings } from "./data/settings-storage.ts";
import { findAdvice } from "./logic/advice.ts";
import { selectLines } from "./logic/filters.ts";
import { junkSearchText } from "./logic/junk.ts";
import { junkRules, visibleLeagues, type JunkRules } from "./logic/settings.ts";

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
  let settings = loadSettings();
  // Kept until the rules change, so that typing in the search field stays fast.
  let junk: { key: string; panel: HTMLElement } | undefined;
  const junkPanelFor = (rules: JunkRules) => {
    const key = JSON.stringify(rules);
    if (junk?.key !== key) {
      junk = { key, panel: createJunkPanel(junkSearchText(lines, rules), rules) };
    }
    return junk.panel;
  };
  const ivEvaluator = createIvEvaluator(lines);
  const update = (search: SearchOptions) => {
    const options = { ...search, settings };
    ivEvaluator.update(options.query, settings);
    const selected = selectLines(lines, options);
    table.show(selected, options);
    summary.replaceChildren(
      ...(options.show === "junk" ? [junkPanelFor(junkRules(settings))] : []),
      ...createSearchSummary(
        findAdvice(lines, options.query, options.includeShadow, visibleLeagues(settings)),
        settings,
      ),
    );
    count.textContent =
      selected.length === 0
        ? "No evolution lines match. Try another name or a lower tier."
        : `${selected.length} evolution line${selected.length === 1 ? "" : "s"}`;
  };

  const controls = createSearchControls(update);
  const settingsPanel = createSettingsPanel(settings, (changed) => {
    settings = changed;
    saveSettings(settings);
    controls.setColumns(settings.columns);
  });
  getElement("controls").replaceChildren(controls.element, settingsPanel);
  getElement("iv").replaceChildren(ivEvaluator.element);
  pokedex.replaceChildren(table.element);
  controls.setColumns(settings.columns);
} catch (error) {
  console.error(error);
  pokedex.textContent = "The rankings could not be loaded. Reload the page to try again.";
}
