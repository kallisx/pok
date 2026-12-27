import { loadCollection, saveCollection, watchCollection } from "../data/collection-storage.ts";
import type { SavedPokemon } from "../logic/collection.ts";
import { evaluateIvs } from "../logic/iv-evaluation.ts";
import { DEFAULT_SETTINGS, visibleLeagues } from "../logic/settings.ts";
import type { EvolutionLine } from "../types/pokemon.ts";
import { createButton, element } from "./dom.ts";
import { createIvForm } from "./iv-form.ts";
import { createIvList, describeSaved } from "./iv-list.ts";
import { createIvResults } from "./iv-results.ts";
import type { View } from "./list-views.ts";

export interface MyPokemonView extends View {
  setQuery(query: string): void;
}

/** Evaluates one Pokémon, and compares those the user has saved. */
export function createMyPokemonView(lines: EvolutionLine[]): MyPokemonView {
  let settings = DEFAULT_SETTINGS;
  let collection = loadCollection();

  const verdict = element("p", "iv-summary");
  verdict.setAttribute("role", "status");
  const message = element("p", "iv-message");
  message.setAttribute("role", "status");
  const results = createIvResults(lines);
  // With a list, the comparison matters more than the details of one Pokémon.
  results.element.open = collection.pokemon.length === 0;

  const render = () => {
    const leagues = visibleLeagues(settings);
    const isUseful = leagues.length > 0;
    form.element.hidden = !isUseful;
    list.show(collection, settings, form.selectedId());
    results.element.hidden = true;
    if (!isUseful) {
      list.element.hidden = true;
      verdict.textContent = "IV ranks only matter in the leagues. Show at least one league under Filters on the Pokémon tab.";
      return;
    }
    const entry = form.read();
    if (typeof entry === "string") {
      verdict.textContent = entry;
      return;
    }
    const { maxLevel } = collection;
    const evaluations = evaluateIvs(entry.candidate, entry.saved.ivs, maxLevel, leagues);
    verdict.textContent = results.show(evaluations, maxLevel, settings);
    results.element.hidden = false;
  };

  const change = (pokemon: SavedPokemon[], text: string, removed?: SavedPokemon[]) => {
    collection = { ...collection, pokemon };
    message.textContent = saveCollection(collection)
      ? text
      : `${text} Your browser did not save the list, so it will be lost when you close the page.`;
    if (removed) {
      // Added back to the current list, which may have changed since.
      const undo = createButton("Undo", () => change([...collection.pokemon, ...removed], "Restored."));
      message.append(" ", undo);
    }
    render();
  };

  const form = createIvForm(lines, {
    onInput: render,
    onAdd({ candidate, saved }) {
      if (collection.pokemon.length === 0) results.element.open = false;
      change([...collection.pokemon, saved], `Added ${candidate.member.name} ${describeSaved(saved)}.`);
    },
    onMaxLevel(maxLevel) {
      collection = { ...collection, maxLevel };
      saveCollection(collection);
    },
  });
  form.setMaxLevel(collection.maxLevel);

  const list = createIvList(lines, (removed) => {
    const [first] = removed;
    const what = removed.length === 1 && first ? describeSaved(first) : `${removed.length} Pokémon`;
    change(collection.pokemon.filter((one) => !removed.includes(one)), `Removed ${what}.`, removed);
  });

  watchCollection((changed) => {
    collection = changed;
    // An old Undo could add a Pokémon twice.
    message.textContent = "";
    form.setMaxLevel(collection.maxLevel);
    render();
  });

  const view = element("div");
  view.append(form.element, verdict, message, list.element, results.element);
  return {
    element: view,
    setQuery: form.setQuery,
    update(changed) {
      settings = changed;
      render();
    },
  };
}
