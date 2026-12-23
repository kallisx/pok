import { COLUMN_NAMES, COLUMNS, type Settings } from "../logic/settings.ts";

function createCheckbox(text: string, checked: boolean): [HTMLLabelElement, HTMLInputElement] {
  const input = document.createElement("input");
  input.type = "checkbox";
  input.checked = checked;
  const caption = document.createElement("span");
  caption.textContent = text;
  const label = document.createElement("label");
  label.className = "option";
  label.append(input, caption);
  return [label, input];
}

function createGroup(title: string, ...content: HTMLElement[]): HTMLFieldSetElement {
  const group = document.createElement("fieldset");
  const legend = document.createElement("legend");
  legend.textContent = title;
  group.append(legend, ...content);
  return group;
}

/** Calls onChange after every edit. */
export function createSettingsPanel(
  initial: Settings,
  onChange: (settings: Settings) => void,
): HTMLElement {
  const panel = document.createElement("details");
  panel.className = "advice settings";
  const summary = document.createElement("summary");

  const columns = COLUMNS.map((column) => {
    const [label, input] = createCheckbox(COLUMN_NAMES[column], initial.columns.includes(column));
    return { column, label, input };
  });
  const [littleCupLabel, littleCup] = createCheckbox(
    "Protect the top 100 of Little Cup",
    initial.protectLittleCup,
  );
  const [hiddenLabel, hidden] = createCheckbox(
    "Ignore the leagues and raids I have hidden",
    initial.hiddenCanBeJunk,
  );
  const warning = document.createElement("p");
  warning.className = "member-notes";
  warning.textContent =
    "Less protection makes the junk list longer. Transfers cannot be undone, so change these only if you will never use those Pokémon.";

  const refresh = () => {
    const shown = columns.filter(({ input }) => input.checked);
    // The last one cannot be switched off, because the table would be empty.
    for (const { input } of columns) input.disabled = shown.length === 1 && input.checked;
    const names = shown.map(({ column }) => COLUMN_NAMES[column]).join(", ");
    summary.textContent = `Choose what to show (${shown.length === COLUMNS.length ? "all" : names})`;
  };
  refresh();

  panel.append(
    summary,
    createGroup("Columns", ...columns.map(({ label }) => label)),
    createGroup("Junk list", littleCupLabel, hiddenLabel, warning),
  );
  panel.addEventListener("change", () => {
    refresh();
    onChange({
      columns: columns.filter(({ input }) => input.checked).map(({ column }) => column),
      protectLittleCup: littleCup.checked,
      hiddenCanBeJunk: hidden.checked,
    });
  });
  return panel;
}
