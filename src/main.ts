import "./styles.css";
import { createPokemonTable } from "./components/pokemon-table.ts";
import { loadData } from "./data/rankings.ts";

function getElement(id: string): HTMLElement {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing #${id}`);
  return element;
}

const pokedex = getElement("pokedex");

try {
  const { pokemon, metadata } = await loadData();
  const date = new Date(metadata.sourceDate).toLocaleDateString("en-GB", {
    dateStyle: "long",
    timeZone: "UTC",
  });
  getElement("data-date").textContent = `, updated ${date}`;
  pokedex.replaceChildren(createPokemonTable(pokemon.filter((member) => member.released)));
} catch (error) {
  console.error(error);
  pokedex.textContent = "The rankings could not be loaded. Reload the page to try again.";
}
