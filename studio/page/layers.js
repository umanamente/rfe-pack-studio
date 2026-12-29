// Edits the text of a Machine.xml and builds the form for it. The form knows no property by itself:
// names, kinds, defaults and help come from the mod (LayerProperties.cs). The mod also checks the result.
const EMPTY = '<?xml version="1.0" encoding="utf-8"?>\n<Machine>\n  <layers>\n  </layers>\n</Machine>\n';

export const make = (tag, options = {}, ...children) => {
  const { data, on = {}, ...rest } = options, e = Object.assign(document.createElement(tag), rest);
  for (const [name, handler] of Object.entries(on)) e.addEventListener(name, handler);
  Object.assign(e.dataset, data);
  e.append(...children.filter(c => c != null));
  return e;
};

/** A Machine.xml as a document. Comments and unknown entries survive a change. */
export class Layout {
  constructor(text) {
    this.document = new DOMParser().parseFromString(text || EMPTY, 'application/xml');
    const error = this.document.querySelector('parsererror');
    /** What is wrong with the file itself, or nothing. */
    this.broken = error && (/error on line .*/.exec(error.textContent)?.[0] ?? 'The file is not XML.');
  }
  get text() {
    const text = new XMLSerializer().serializeToString(this.document).replace(/^<\?xml.*?\?>\s*/, '');
    return `<?xml version="1.0" encoding="utf-8"?>\n${text.trimEnd()}\n`;
  }
  get root() { return this.document.documentElement; }
  child(parent, name) { return [...parent.children].find(c => c.localName === name); }
  get layers() { return [...this.child(this.root, 'layers')?.children ?? []]; }
  get hidden() { return (this.child(this.root, 'hide')?.textContent ?? '').split(/\s+/).filter(Boolean); }
  set hidden(names) { this.set(this.root, 'hide', names.join(' ')); }
  get(parent, name) { return this.child(parent, name)?.textContent.trim(); }
  /** Writes a value, or removes the entry without one. */
  set(parent, name, value) {
    const old = this.child(parent, name);
    if (value) { if (old) old.textContent = value; else this.insert(parent, this.element(name, value), name === 'hide'); }
    else if (old) this.remove(old);
  }
  element(name, text) { const e = this.document.createElement(name); if (text) e.textContent = text; return e; }
  // Keeps the file readable for people: every entry on its own line.
  insert(parent, node, first = false) {
    let depth = 0;
    for (let p = parent; p !== this.document; p = p.parentNode) depth++;
    const line = '\n' + '  '.repeat(depth);
    if (first) { parent.prepend(line, node); return; }
    if (parent.lastChild?.nodeType === 3) parent.lastChild.remove();
    parent.append(line, node, '\n' + '  '.repeat(depth - 1));
  }
  remove(node) { if (node.previousSibling?.nodeType === 3 && !node.previousSibling.data.trim()) node.previousSibling.remove(); node.remove(); }
  add(kind, values) {
    let list = this.child(this.root, 'layers');
    if (!list) this.insert(this.root, list = this.element('layers'));
    const layer = this.element(kind);
    this.insert(list, layer);
    for (const [name, value] of Object.entries(values)) this.set(layer, name, value);
    return this.layers.length - 1;
  }
  move(from, to) {
    const all = this.layers, [a, b] = [all[from], all[to]];
    if (!a || !b) return;
    const mark = this.document.createComment('');
    a.replaceWith(mark); b.replaceWith(a); mark.replaceWith(b);
  }
}

const words = text => text.split(/\s+/).filter(Boolean);

/** One control for a property. `change` receives the new text. */
function control(property, value, { files, fonts, values }, change) {
  const pick = (options, current) => {
    const all = options.some(([v]) => v === current) ? options : [[current, current], ...options];
    return make('select', { on: { change: e => change(e.target.value) } }, ...all.map(([v, title]) => make('option', { value: v, selected: v === current, textContent: title })));
  };
  const numbers = values.filter(v => ['Percent', 'Motion'].includes(v.kind)).map(v => `{${v.name}}`);
  switch (property.kind) {
    case 'File': {
      if (property.name === 'font') return pick(fonts.map(f => [f, f]), value);
      const pictures = property.name === 'source' ? values.filter(v => v.kind === 'Picture').map(v => [`{${v.name}}`, v.name + ' of the game']) : [];
      return pick([['', property.name === 'source' ? 'Rectangle' : 'None'], ...pictures, ...files.map(f => [f, f])], value.replace(/\.png$/i, ''));
    }
    case 'Template': {
      const field = make('input', { value, on: { change: e => change(e.target.value.trim()) } });
      const add = name => { field.setRangeText(`{${name}}`, field.selectionStart, field.selectionEnd, 'end'); change(field.value.trim()); };
      return make('div', { className: 'stack' }, field, make('div', { className: 'chips' }, ...values.filter(v => !['Picture', 'Motion'].includes(v.kind)).map(v => make('button', { type: 'button', title: v.help, textContent: `{${v.name}}`, on: { click: () => add(v.name) } }))));
    }
    case 'Numbers': {
      const now = words(value), fields = property.parts.map((part, i) => make('label', { className: 'number' }, part ? make('span', { textContent: part }) : null,
        make('input', { value: now[i] ?? '0', spellcheck: false, title: `A number, or a value such as ${numbers.map(n => n + '*0.5').join(', ')}`, on: { change: () => change(fields.map(f => f.querySelector('input').value.replace(/\s+/g, '') || '0').join(' ')) } })));
      return make('div', { className: 'numbers' }, ...fields);
    }
    case 'Color': return make('input', { type: 'color', value, on: { input: e => change(e.target.value) } });
    case 'Choice': return pick(property.choices.map(c => [c, c]), value);
    case 'Names': {
      const chosen = new Set(words(value));
      return make('div', { className: 'chips' }, ...property.choices.map(c => make('button', { type: 'button', textContent: c, ariaPressed: String(chosen.has(c)),
        on: { click: () => { chosen.has(c) ? chosen.delete(c) : chosen.add(c); if (chosen.size) change(property.choices.filter(n => chosen.has(n)).join(' ')); } } })));
    }
    default: return make('input', { value, on: { change: e => change(e.target.value.trim()) } });
  }
}

/** The form for one layer. */
export function form(layout, layer, format, choices, changed) {
  return make('div', { className: 'form' }, ...format.properties.filter(p => p.kinds.includes(layer.localName)).map(p => {
    const set = value => { layout.set(layer, p.name, value === p.standard && !p.required ? '' : value); changed(); };
    return make('div', { className: 'row', title: p.help, data: { property: p.name } }, make('span', { className: 'name', textContent: p.name }), control(p, layout.get(layer, p.name) ?? p.standard, choices, set));
  }));
}
