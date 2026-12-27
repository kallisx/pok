import { LEVEL_CAPS, type SavedPokemon } from "../logic/collection.ts";
import { findCandidates, type Candidate } from "../logic/iv-evaluation.ts";
import { parseIvs, stepIv } from "../logic/iv-input.ts";
import { findLevel } from "../logic/iv.ts";
import type { EvolutionLine } from "../types/pokemon.ts";
import { createButton, createField, createSearchField, element } from "./dom.ts";
import { createIvBars } from "./iv-bars.ts";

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

/** Close to the best IVs in most cases with a CP limit. */
const INITIAL_IVS = "0/15/15";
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

/** One field for all three IVs, because switching fields is slow on a phone. */
function createIvInput(): HTMLInputElement {
  const input = element("input");
  input.type = "text";
  // A number keypad that has a comma or a point to separate the IVs with.
  input.inputMode = "decimal";
  input.autocomplete = "off";
  input.value = INITIAL_IVS;
  input.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    const stepped = stepIv(input.value, input.selectionStart ?? 0, event.key === "ArrowUp" ? 1 : -1);
    if (!stepped) return;
    event.preventDefault();
    input.value = stepped.text;
    input.setSelectionRange(stepped.start, stepped.end);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  // Moving the cursor by touch is fiddly, so a tap selects everything to type over.
  let isNew = false;
  input.addEventListener("focus", () => (isNew = true));
  input.addEventListener("click", (event) => {
    if (isNew && (event as PointerEvent).pointerType === "touch") input.select();
    isNew = false;
  });
  return input;
}

export function createIvForm(lines: EvolutionLine[], events: IvFormEvents): IvForm {
  const [searchLabel, search] = createSearchField("Find your Pokémon", "Name or Pokédex number");
  const pokemon = element("select");
  const ivInput = createIvInput();
  let bars = createIvBars(undefined, true);
  const showBars = () => {
    const ivs = parseIvs(ivInput.value);
    const changed = createIvBars(typeof ivs === "string" ? undefined : ivs, true);
    bars.replaceWith(changed);
    bars = changed;
  };
  const cp = createNumberInput(10, 9999);
  const level = element("select");
  level.append(...LEVEL_CAPS.map((cap) => new Option(LEVEL_LABELS[cap] ?? String(cap), String(cap))));
  const add = createButton("Add to my list");
  add.type = "submit";

  const pick = element("div", "controls");
  pick.append(searchLabel, createField("Pokémon", pokemon));
  const values = element("div", "controls iv-controls");
  values.append(
    createField("IVs: Attack, Defense, HP", ivInput),
    bars,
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
    const ivs = parseIvs(ivInput.value);
    if (typeof ivs === "string") return ivs;
    const { member } = candidate;
    if (!cp.checkValidity()) return "CP is a whole number from 10 up.";
    if (cp.value === "") return { candidate, saved: { speciesId: member.speciesId, ivs } };
    if (findLevel(member.stats, ivs, cp.valueAsNumber) === undefined) {
      return `${member.name} with these IVs cannot have this CP. Check the numbers, or leave the CP empty.`;
    }
    return { candidate, saved: { speciesId: member.speciesId, ivs, cp: cp.valueAsNumber } };
  };
  const goToIvs = () => {
    ivInput.focus();
    ivInput.select();
  };

  showBars();
  ivInput.addEventListener("input", showBars);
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
