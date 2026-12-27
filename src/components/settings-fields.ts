import {
  COLUMN_NAMES,
  COLUMNS,
  KEEP_USE_NAMES,
  KEEP_USES,
  type Settings,
} from "../logic/settings.ts";
import { createCheckbox, createGroup, element } from "./dom.ts";

export interface SettingsFields {
  element: HTMLFieldSetElement;
  /** Shows settings that were changed elsewhere. */
  update(settings: Settings): void;
}

type OnChange = (changed: Partial<Settings>) => void;

/** Checkboxes of which at least one stays checked. */
function createChoices<T extends string>(
  title: string,
  values: readonly T[],
  names: Record<T, string>,
  onChange: (chosen: T[]) => void,
) {
  const boxes = values.map((value) => ({ value, ...createCheckbox(names[value]) }));
  const group = createGroup(title, ...boxes.map(({ label }) => label));
  group.addEventListener("change", () => {
    onChange(boxes.filter(({ input }) => input.checked).map(({ value }) => value));
  });
  return {
    group,
    show(chosen: readonly T[]) {
      for (const { value, input } of boxes) {
        input.checked = chosen.includes(value);
        input.disabled = input.checked && chosen.length === 1;
      }
    },
  };
}

export function createColumnFields(onChange: OnChange): SettingsFields {
  const { group, show } = createChoices("Leagues and raids to show", COLUMNS, COLUMN_NAMES, (columns) =>
    onChange({ columns }),
  );
  return { element: group, update: ({ columns }) => show(columns) };
}

/** Decides what counts as junk. It does not depend on the visible columns. */
export function createKeepFields(onChange: OnChange): SettingsFields {
  const { group, show } = createChoices("I keep Pokémon for", KEEP_USES, KEEP_USE_NAMES, (keepFor) =>
    onChange({ keepFor }),
  );
  group.classList.add("panel", "keep-for");
  group.append(
    element("p", "note", "Fewer choices make the junk list longer. Leave out only what you will never play."),
  );
  return { element: group, update: ({ keepFor }) => show(keepFor) };
}
