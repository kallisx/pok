export function element<Tag extends keyof HTMLElementTagNameMap>(
  tag: Tag,
  className = "",
  text = "",
): HTMLElementTagNameMap[Tag] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

export function createButton(text: string, onClick?: () => void): HTMLButtonElement {
  const button = element("button", "button", text);
  button.type = "button";
  if (onClick) button.addEventListener("click", onClick);
  return button;
}

/** A caption above its control. */
export function createField(text: string, control: HTMLElement): HTMLLabelElement {
  const label = element("label", "field");
  label.append(element("span", "", text), control);
  return label;
}

export function createSearchField(text: string, placeholder: string): [HTMLLabelElement, HTMLInputElement] {
  const input = element("input");
  input.type = "search";
  input.placeholder = placeholder;
  input.autocomplete = "off";
  input.spellcheck = false;
  const label = createField(text, input);
  label.classList.add("search");
  return [label, input];
}

export interface Checkbox {
  label: HTMLLabelElement;
  input: HTMLInputElement;
  caption: HTMLElement;
}

export function createCheckbox(text: string, checked = false): Checkbox {
  const input = element("input");
  input.type = "checkbox";
  input.checked = checked;
  const caption = element("span", "", text);
  const label = element("label", "option");
  label.append(input, caption);
  return { label, input, caption };
}

export function createGroup(title: string, ...content: HTMLElement[]): HTMLFieldSetElement {
  const group = element("fieldset");
  group.append(element("legend", "", title), ...content);
  return group;
}
