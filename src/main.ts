import "./styles.css";
import { createJunkView, createPokemonView, type View } from "./components/list-views.ts";
import { createMyPokemonView } from "./components/my-pokemon-view.ts";
import { loadData } from "./data/rankings.ts";
import { loadSettings, saveSettings } from "./data/settings-storage.ts";
import type { Settings } from "./logic/settings.ts";

function getElement(id: string): HTMLElement {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing #${id}`);
  return element;
}

const page = getElement("view");

try {
  const { lines, metadata } = await loadData();
  const date = new Date(metadata.sourceDate).toLocaleDateString("en-GB", {
    dateStyle: "long",
    timeZone: "UTC",
  });
  getElement("data-date").textContent = `, updated ${date}`;

  let settings = loadSettings();
  const changeSettings = (changed: Partial<Settings>) => {
    settings = { ...settings, ...changed };
    saveSettings(settings);
    currentView().update(settings);
  };
  const pokemon = createPokemonView(lines, changeSettings);
  const mine = createMyPokemonView(lines);
  const junk = createJunkView(lines, changeSettings);

  const help = getElement("help-text");
  help.remove();
  help.hidden = false;

  // Links and the Back button work, because the address names the tab.
  const views = new Map<string, View>([
    ["#pokemon", pokemon],
    ["#my-pokemon", mine],
    ["#junk", junk],
    ["#help", { element: help, update() {} }],
  ]);
  const currentView = () => views.get(location.hash) ?? pokemon;

  let carriedQuery = "";
  const showView = () => {
    const view = currentView();
    // Checking the IVs is the usual next step after a search.
    if (view === mine && pokemon.query() && pokemon.query() !== carriedQuery) {
      carriedQuery = pokemon.query();
      mine.setQuery(carriedQuery);
    }
    for (const link of document.querySelectorAll<HTMLAnchorElement>("nav a")) {
      if (views.get(link.hash) === view) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    }
    view.update(settings);
    page.replaceChildren(view.element);
  };
  window.addEventListener("hashchange", showView);
  showView();
} catch (error) {
  console.error(error);
  page.textContent = "The rankings could not be loaded. Reload the page to try again.";
}
