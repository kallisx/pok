import { LEVEL_CAPS, type SavedPokemon } from "../logic/collection.ts";
import { findCandidates, type Candidate } from "../logic/iv-evaluation.ts";
import { findLevel } from "../logic/iv.ts";
import type { BaseStats, EvolutionLine } from "../types/pokemon.ts";
import { createButton, createField, createSearchField, element } from "./dom.ts";

export interface IvEntry {
  candidate: Candidate;
  saved: SavedPokemon;
}

export interface IvForm {
  element: HTMLFormElement;
  /** The complete entry, or what is missing. */
  read(): IvEntry | string;
  selectedId(): string;
  setQuery(query: string): void;
  setMaxLevel(level: number): void;
}

interface IvFormEvents {
  onInput(): void;
  onAdd(entry: IvEntry): void;
  onMaxLevel(level: number): void;
}

/** The defaults are close to the best IVs in most cases with a CP limit. */
const IV_FIELDS: [key: keyof BaseStats, label: string, initial: number][] = [
  ["atk", "Attack IV", 0],
  ["def", "Defense IV", 15],
  ["hp", "HP IV", 15],
];
const LEVEL_LABELS: Record<number, string> = { 40: "40 (no XL Candy)", 51: "51 (Best Buddy)" };

function createNumberInput(min: number, max: number): HTMLInputElement {
  const input = element("input");
  input.type = "number";
  input.min = String(min);
  input.max = String(max);
  input.step = "1";
  input.inputMode = "numeric";
  return input;
}

function createIvInput(initial: number): HTMLInputElement {
  // One below 0, so that stepping down from 0 is possible and can wrap to 15.
  const input = createNumberInput(-1, 15);
  input.required = true;
  input.value = String(initial);
  input.addEventListener("input", () => {
    if (input.valueAsNumber === -1) input.value = "15";
  });
  return input;
}

export function createIvForm(lines: EvolutionLine[], events: IvFormEvents): IvForm {
  const [searchLabel, search] = createSearchField("Find your Pokémon", "Name or Pokédex number");
  const pokemon = element("select");
  const inputs = IV_FIELDS.map(([key, label, initial]) => ({ key, label, input: createIvInput(initial) }));
  const [first] = inputs;
  const cp = createNumberInput(10, 9999);
  const level = element("select");
  level.append(...LEVEL_CAPS.map((cap) => new Option(LEVEL_LABELS[cap] ?? String(cap), String(cap))));
  const add = createButton("Add to my list");
  add.type = "submit";

  const pick = element("div", "controls");
  pick.append(searchLabel, createField("Pokémon", pokemon));
  const values = element("div", "controls iv-controls");
  values.append(
    ...inputs.map(({ label, input }) => createField(label, input)),
    createField("CP (optional)", cp),
    createField("Maximum level", level),
    add,
  );
  const form = element("form");
  // The page explains what is wrong while typing, so the browser does not have to.
  form.noValidate = true;
  form.append(pick, values);

  let candidates: Candidate[] = [];
  const findPokemon = () => {
    const selected = pokemon.value;
    candidates = findCandidates(lines, search.value);
    pokemon.replaceChildren(
      ...candidates.map(({ member }) => new Option(member.name, member.speciesId)),
    );
    if (candidates.length === 0) pokemon.append(new Option(search.value.trim() ? "No match" : "Search first", ""));
    else if (candidates.some(({ member }) => member.speciesId === selected)) pokemon.value = selected;
    pokemon.disabled = add.disabled = candidates.length === 0;
  };
  findPokemon();

  const read = (): IvEntry | string => {
    const candidate = candidates.find(({ member }) => member.speciesId === pokemon.value);
    if (!candidate) return "Find your Pokémon first, then enter its IVs.";
    if (!inputs.every(({ input }) => input.checkValidity())) {
      const complete = inputs.every(({ input }) => input.value !== "" || input.validity.badInput);
      return complete
        ? "IVs are whole numbers from 0 to 15."
        : "Enter all three IVs. The appraisal in the game shows them as bars from 0 to 15.";
    }
    const ivs = { atk: 0, def: 0, hp: 0 };
    for (const { key, input } of inputs) ivs[key] = input.valueAsNumber;
    const { member } = candidate;
    if (!cp.checkValidity()) return "CP is a whole number from 10 up.";
    if (cp.value === "") return { candidate, saved: { speciesId: member.speciesId, ivs } };
    if (findLevel(member.stats, ivs, cp.valueAsNumber) === undefined) {
      return `${member.name} with these IVs cannot have this CP. Check the numbers, or leave the CP empty.`;
    }
    return { candidate, saved: { speciesId: member.speciesId, ivs, cp: cp.valueAsNumber } };
  };
  const goToIvs = () => {
    first?.input.focus();
    first?.input.select();
  };

  search.addEventListener("input", findPokemon);
  search.addEventListener("keydown", (event) => {
    // Enter would add the Pokémon before its IVs are entered.
    if (event.key !== "Enter") return;
    event.preventDefault();
    if (candidates.length > 0) goToIvs();
  });
  level.addEventListener("input", () => events.onMaxLevel(Number(level.value)));
  form.addEventListener("input", events.onInput);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const entry = read();
    if (typeof entry === "string") return;
    // Ready for the next one.
    cp.value = "";
    events.onAdd(entry);
    goToIvs();
  });

  return {
    element: form,
    read,
    selectedId: () => pokemon.value,
    setQuery(query) {
      search.value = query;
      findPokemon();
    },
    setMaxLevel(maxLevel) {
      level.value = String(maxLevel);
    },
  };
}
