import { loadCollection, saveCollection, watchCollection } from "../data/collection-storage.ts";
import type { Collection, SavedPokemon } from "../logic/collection.ts";
import {
  evaluateIvs,
  findBestUse,
  findCandidates,
  tierNeedsXL,
  verdictFor,
  type BestUse,
  type Candidate,
  type LeagueEvaluation,
  type MemberEvaluation,
} from "../logic/iv-evaluation.ts";
import { findLevel, IV_COMBINATIONS, type Build } from "../logic/iv.ts";
import {
  compareDamage,
  findOpponents,
  OPPONENT_COUNT,
  type DamageChanges,
} from "../logic/matchups.ts";
import { isRaidWorthy } from "../logic/raids.ts";
import { findBestSpecialty } from "../logic/roles.ts";
import { DEFAULT_SETTINGS, visibleLeagues, type Settings } from "../logic/settings.ts";
import {
  LEAGUES,
  type BaseStats,
  type EvolutionLine,
  type League,
  type PokemonPvPData,
} from "../types/pokemon.ts";
import { createIvList, describeSaved, formatPercent } from "./iv-list.ts";
import { LEAGUE_NAMES, ROLE_NAMES } from "./member-details.ts";
import { createTierBadge } from "./tier-badge.ts";

/** The defaults are close to the best IVs in most cases with a CP limit. */
const IV_FIELDS: [key: keyof BaseStats, label: string, initial: number][] = [
  ["atk", "Attack IV", 0],
  ["def", "Defense IV", 15],
  ["hp", "HP IV", 15],
];
const LEVEL_CHOICES: [level: number, label: string][] = [
  [50, "50"],
  [40, "40 (no XL Candy)"],
  [51, "51 (Best Buddy)"],
];

export interface IvEvaluator {
  element: HTMLElement;
  /** Offers the Pokémon that match the search text, and evaluates the visible leagues. */
  update(query: string, settings: Settings): void;
}

function element(tag: string, className: string, text = ""): HTMLElement {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

function createLabel(text: string, control: HTMLElement): HTMLLabelElement {
  const label = document.createElement("label");
  const caption = document.createElement("span");
  caption.textContent = text;
  label.append(caption, control);
  return label;
}

const formatIvs = ({ atk, def, hp }: BaseStats) => `${atk}/${def}/${hp}`;
const formatBuild = ({ level, cp }: Build) => `level ${level}, CP ${cp}`;

function describeBestUse(
  use: BestUse | undefined,
  evaluations: MemberEvaluation[],
  leagues: readonly League[],
  showRaids: boolean,
): string {
  if (!use) {
    const raider = showRaids
      ? evaluations.find(({ member }) => isRaidWorthy(member))?.member
      : undefined;
    const raidNote = raider ? ` ${raider.name} is useful in raids, where high Attack is better.` : "";
    for (const { member } of evaluations) {
      const specialty = findBestSpecialty(member, leagues);
      if (!specialty) continue;
      const { role, league } = specialty;
      return `Only a specialist: ${member.name} as a ${ROLE_NAMES[role]} in ${LEAGUE_NAMES[league]} League.${raidNote}`;
    }
    const where = leagues.length === LEAGUES.length ? "any league" : "the leagues you show";
    return `Not recommended for PvP in ${where}, whatever the IVs.${raidNote}`;
  }
  const { member, league, ranking, iv } = use;
  const where = `${member.name} in ${LEAGUE_NAMES[league]} League`;
  const verdict = verdictFor(iv.percent);
  return verdict === "Weak"
    ? `Best use: ${where}. ${ranking.tier}-tier Pokémon, but weak IVs, so a better one is worth looking for.`
    : `Best use: ${where}. ${ranking.tier}-tier Pokémon, ${verdict.toLowerCase()} IVs.`;
}

function createDamageChanges(changes: DamageChanges): HTMLElement {
  const groups: [label: string, names: string[]][] = [
    [`${changes.move} deals more to`, changes.dealsMore],
    [`${changes.move} deals less to`, changes.dealsLess],
    ["Takes less per fast move from", changes.takesLess],
    ["Takes more per fast move from", changes.takesMore],
  ];
  const used = groups.filter(([, names]) => names.length > 0);
  if (used.length === 0) return element("p", "moves", "Same fast move damage as the best IVs.");

  const details = element("details", "damage");
  const better = changes.dealsMore.length + changes.takesLess.length;
  const worse = changes.dealsLess.length + changes.takesMore.length;
  details.append(element("summary", "", `Fast move damage: ${better} better, ${worse} worse`));
  for (const [label, names] of used) {
    details.append(element("p", "", `${label}: ${names.join(", ")}`));
  }
  return details;
}

function createLeagueResult(
  { league, ranking, iv }: LeagueEvaluation,
  member: PokemonPvPData,
  maxLevel: number,
  opponentsFor: (league: League) => ReturnType<typeof findOpponents>,
): HTMLElement {
  const result = element("div", "result");
  const heading = element("div", "result-heading");
  heading.append(element("span", "result-league", LEAGUE_NAMES[league]), createTierBadge(ranking));
  result.append(heading);
  if (ranking.status !== "ranked" || !iv) return result;

  const verdict = verdictFor(iv.percent);
  const tag = element("span", "iv-verdict", `${verdict} IVs`);
  tag.dataset["verdict"] = verdict;
  heading.append(tag);
  if (iv.build.level > 40) heading.append(element("span", "tag", "XL Candy"));

  result.append(
    element(
      "p",
      "moves",
      `IV rank #${iv.rank} of ${IV_COMBINATIONS}, ${formatPercent(iv.percent)} of the best`,
    ),
    element("p", "moves", `Yours: ${formatIvs(iv.build.ivs)}, ${formatBuild(iv.build)}`),
    element("p", "moves", `Best: ${formatIvs(iv.best.ivs)}, ${formatBuild(iv.best)}`),
  );
  if (tierNeedsXL(league, ranking, maxLevel)) {
    result.append(element("p", "moves", "The tier assumes XL Candy, so expect worse results."));
  }
  // Fine details would only distract when the species itself is weak.
  if (ranking.tier !== "D" && ranking.fastMove) {
    const changes = compareDamage(
      member,
      ranking.fastMove,
      iv.build,
      iv.best,
      opponentsFor(league),
    );
    if (changes) result.append(createDamageChanges(changes));
  }
  return result;
}

export function createIvEvaluator(lines: EvolutionLine[]): IvEvaluator {
  const opponents = new Map<League, ReturnType<typeof findOpponents>>();
  const opponentsFor = (league: League) => {
    const known = opponents.get(league) ?? findOpponents(lines, league);
    opponents.set(league, known);
    return known;
  };

  const pokemon = document.createElement("select");
  const level = document.createElement("select");
  level.append(...LEVEL_CHOICES.map(([value, label]) => new Option(label, String(value))));
  const inputs = IV_FIELDS.map(([key, label, initial]) => {
    const input = document.createElement("input");
    input.type = "number";
    // One below 0, so that stepping down from 0 is possible and can wrap to 15.
    input.min = "-1";
    input.max = "15";
    input.step = "1";
    input.required = true;
    input.inputMode = "numeric";
    input.placeholder = "0–15";
    input.value = String(initial);
    input.addEventListener("input", () => {
      if (input.valueAsNumber === -1) input.value = "15";
    });
    return { key, label, input };
  });

  const cp = document.createElement("input");
  cp.type = "number";
  cp.min = "10";
  cp.max = "9999";
  cp.step = "1";
  cp.inputMode = "numeric";
  const add = element("button", "button", "Add to my list") as HTMLButtonElement;
  add.type = "submit";

  const form = document.createElement("form");
  form.className = "controls iv-controls";
  const pokemonLabel = createLabel("Pokémon", pokemon);
  pokemonLabel.className = "search";
  form.append(
    pokemonLabel,
    ...inputs.map(({ label, input }) => createLabel(label, input)),
    createLabel("CP (optional)", cp),
    createLabel("Maximum level", level),
    add,
  );

  const verdict = element("p", "iv-summary");
  verdict.setAttribute("role", "status");
  const message = element("p", "iv-message");
  message.setAttribute("role", "status");
  const results = element("div", "members");
  const note = element(
    "p",
    "member-notes",
    `The tier rates the species, and the IV rank rates your own Pokémon. A Pokémon already above the listed level cannot enter that league. Fast move damage is compared with the best IVs against the top ${OPPONENT_COUNT} Pokémon, and does not tell who wins.`,
  );

  const panel = document.createElement("details");
  panel.className = "advice iv-panel";
  const single = element("details", "iv-single") as HTMLDetailsElement;
  single.append(element("summary", "", "Full results for the IVs above"), results, note);

  let candidates: Candidate[] = [];
  let leagues: readonly League[] = LEAGUES;
  let showRaids = true;
  let settings = DEFAULT_SETTINGS;
  let collection = loadCollection();
  level.value = String(collection.maxLevel);
  // With a list, the comparison matters more than the details of one Pokémon.
  single.open = collection.pokemon.length === 0;

  const change = (pokemon: SavedPokemon[], text: string, undo?: SavedPokemon[]) => {
    collection = { ...collection, pokemon };
    const isSaved = saveCollection(collection);
    message.textContent = isSaved
      ? text
      : `${text} Your browser did not save the list, so it will be lost when you close the page.`;
    if (undo) {
      const button = element("button", "button", "Undo") as HTMLButtonElement;
      button.type = "button";
      button.addEventListener("click", () => {
        // Added back to the current list, which may have changed since.
        change([...collection.pokemon, ...undo], "Restored.");
      });
      message.append(" ", button);
    }
    showList();
  };
  const list = createIvList(lines, (removed) => {
    const [first] = removed;
    const what = removed.length === 1 && first ? describeSaved(first) : `${removed.length} Pokémon`;
    change(collection.pokemon.filter((one) => !removed.includes(one)), `Removed ${what}.`, removed);
  });
  const showList = () => {
    if (panel.open) list.show(collection, settings, pokemon.value);
  };
  watchCollection((changed: Collection) => {
    collection = changed;
    // An old Undo could add a Pokémon twice.
    message.textContent = "";
    level.value = String(collection.maxLevel);
    render();
  });

  panel.append(
    element("summary", "", "Check and compare my Pokémon's IVs"),
    form,
    verdict,
    message,
    list.element,
    single,
  );

  const readIvs = (): BaseStats => {
    const ivs = { atk: 0, def: 0, hp: 0 };
    for (const { key, input } of inputs) ivs[key] = input.valueAsNumber;
    return ivs;
  };

  const render = () => {
    if (!panel.open) return;
    showList();
    const candidate = candidates.find(({ member }) => member.speciesId === pokemon.value);
    results.replaceChildren();
    single.hidden = true;
    cp.setCustomValidity("");
    add.disabled = !candidate;
    if (!candidate) {
      verdict.textContent = "Search for your Pokémon in the field above first.";
      return;
    }
    const ivsAreValid = inputs.every(({ input }) => input.checkValidity());
    if (ivsAreValid && cp.value !== "" && cp.checkValidity()) {
      const isPossible = findLevel(candidate.member.stats, readIvs(), cp.valueAsNumber) !== undefined;
      if (!isPossible) {
        cp.setCustomValidity(`${candidate.member.name} with these IVs cannot have this CP. Check the numbers, or leave the CP empty.`);
      }
    }
    if (!ivsAreValid) {
      const complete = inputs.every(({ input }) => input.value !== "" || input.validity.badInput);
      verdict.textContent = complete
        ? "IVs are whole numbers from 0 to 15."
        : "Enter all three IVs. The appraisal in the game shows them as bars from 0 to 15.";
      return;
    }

    if (!cp.checkValidity()) {
      verdict.textContent = cp.validity.customError
        ? cp.validationMessage
        : "CP is a whole number from 10 up.";
      return;
    }

    const { maxLevel } = collection;
    const evaluations = evaluateIvs(candidate, readIvs(), maxLevel, leagues);
    verdict.textContent = describeBestUse(
      findBestUse(evaluations, maxLevel),
      evaluations,
      leagues,
      showRaids,
    );
    results.append(
      ...evaluations.map(({ member, leagues: results }) => {
        const section = element("section", "member");
        const grid = element("div", "results");
        grid.append(
          ...results.map((entry) => createLeagueResult(entry, member, maxLevel, opponentsFor)),
        );
        section.append(element("h2", "member-name", member.name), grid);
        return section;
      }),
    );
    single.hidden = false;
  };

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const speciesId = pokemon.value;
    if (!speciesId) return;
    const saved: SavedPokemon = {
      speciesId,
      ivs: readIvs(),
      ...(cp.value === "" ? {} : { cp: cp.valueAsNumber }),
    };
    const name = pokemon.selectedOptions[0]?.text ?? "";
    if (collection.pokemon.length === 0) single.open = false;
    change([...collection.pokemon, saved], `Added ${name} ${describeSaved(saved)}.`);
    // Ready for the next one.
    cp.value = "";
    render();
    inputs[0]?.input.focus();
    inputs[0]?.input.select();
  });
  level.addEventListener("input", () => {
    collection = { ...collection, maxLevel: Number(level.value) };
    saveCollection(collection);
  });
  form.addEventListener("input", render);
  panel.addEventListener("toggle", render);

  return {
    element: panel,
    update(query, changed) {
      settings = changed;
      leagues = visibleLeagues(settings);
      showRaids = settings.columns.includes("raid");
      // IV ranks only matter in the leagues.
      panel.hidden = leagues.length === 0;
      const selected = pokemon.value;
      candidates = findCandidates(lines, query);
      pokemon.replaceChildren(
        ...candidates.map(({ member }) => new Option(member.name, member.speciesId)),
      );
      pokemon.disabled = candidates.length === 0;
      if (candidates.length === 0) pokemon.append(new Option("Search first", ""));
      else if (candidates.some(({ member }) => member.speciesId === selected)) pokemon.value = selected;
      render();
    },
  };
}
