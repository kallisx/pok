import { COLUMN_NAMES, COLUMNS, type Settings } from "../logic/settings.ts";
import { createCheckbox, createGroup, element } from "./dom.ts";

export interface SettingsFields {
  element: HTMLElement;
  /** Shows settings that were changed elsewhere. */
  update(settings: Settings): void;
}

type OnChange = (changed: Partial<Settings>) => void;

export function createColumnFields(onChange: OnChange): SettingsFields {
  const columns = COLUMNS.map((column) => ({ column, ...createCheckbox(COLUMN_NAMES[column]) }));
  const group = createGroup("Leagues and raids to show", ...columns.map(({ label }) => label));
  group.addEventListener("change", () => {
    onChange({ columns: columns.filter(({ input }) => input.checked).map(({ column }) => column) });
  });
  return {
    element: group,
    update(settings) {
      for (const { column, input } of columns) {
        input.checked = settings.columns.includes(column);
        // The last one cannot be switched off, because the table would be empty.
        input.disabled = input.checked && settings.columns.length === 1;
      }
    },
  };
}

export function createProtectionFields(onChange: OnChange): SettingsFields {
  const littleCup = createCheckbox("Protect the top 100 of Little Cup");
  const hidden = createCheckbox("");
  const group = createGroup(
    "Protection",
    littleCup.label,
    hidden.label,
    element(
      "p",
      "note",
      "Less protection makes this list longer. Transfers cannot be undone, so change these only if you will never use those Pokémon.",
    ),
  );
  group.addEventListener("change", () => {
    onChange({ protectLittleCup: littleCup.input.checked, hiddenCanBeJunk: hidden.input.checked });
  });
  return {
    element: group,
    update({ columns, protectLittleCup, hiddenCanBeJunk }) {
      littleCup.input.checked = protectLittleCup;
      hidden.input.checked = hiddenCanBeJunk;
      const names = COLUMNS.filter((column) => !columns.includes(column)).map((column) => COLUMN_NAMES[column]);
      hidden.caption.textContent = `Ignore the leagues and raids I have hidden (${names.join(", ") || "none now"})`;
    },
  };
}
