import "./styles.css";
import { createPokemonTable } from "./components/pokemon-table";
import { SAMPLE_ROWS } from "./data/sample";

const container = document.querySelector("#pokedex");
if (!container) throw new Error("Missing #pokedex container");

container.append(createPokemonTable(SAMPLE_ROWS));
