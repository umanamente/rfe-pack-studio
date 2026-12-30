// The page for authors of retexture packs. The machines, the reading of the pack and all messages about it are the mod's own code.
import { PackFolder, call, classic, withParts } from './folder.js';
import { Layout, form, make } from './layers.js';
import { FONTS, explain, player } from './player.js';
import { publish } from './publish.js';
import { chooseMachines, newPack } from './wizard.js';

const $ = id => document.getElementById(id);
const SIDES = ['north', 'east', 'south', 'west'];
const canvas = $('canvas');
let version, scene, code, machines, format, machine, folder = null, layout, chosen = -1, tab = 'pictures', playing = true;
let state = 1, side = 0, product = 0, place = { x: 0, z: 0, side: 1 }, frame = [1, 1], problems = new Map();

const skin = (name, look = machine.name) => `Skin/Machines/${look}/${name}`;
const file = path => path.split('/').at(-1);

function fail(error) { console.error(error); say([error.message ?? String(error)]); }
/** Runs an action of the page and shows its error. */
const act = work => async (...args) => { try { await work(...args); } catch (e) { if (e.name !== 'AbortError') fail(e); } };
function say(lines) { $('messages').replaceChildren(...lines.map(l => make('li', { textContent: l }))); }

/** The mod names the machine in each message. They stay until that machine is read again. */
function hear(text, changed) {
  for (const name of changed) problems.delete(name);
  for (const line of text.split('\n').filter(Boolean)) {
    const [, key = '', said = line.replace('[RimFactory] ', '')] = /^\[RimFactory\] Pack ".*?", (\w+): (.*)$/.exec(line) ?? [];
    problems.set(key, [...problems.get(key) ?? [], explain(said, () => folder.read(`Skin/Machines/${key}/Machine.xml`))]);
  }
  say(['', machine?.name, ...machine?.shared.map(s => s.name) ?? []].flatMap(name => problems.get(name) ?? []));
}

// The machine and its state.
function view() {
  const size = place.side * (1 + (100 - $('zoom').value) / 25);
  return { x: place.x, z: place.z, width: size, height: size };
}
async function show(next = machine) {
  machine = next;
  scene.web.Studio.Choose(machine.name);
  await scene.change({ scene: 'studio', view: view(), preload: /^$/ });
  const sided = machine.textures.some(t => t.endsWith('_east'));
  if (!sided) side = 0;
  $('sides').hidden = !sided;
  for (const [name, value] of [['side', side], ['product', product], ['state', state]]) scene.player.Set(name, value);
  const [x, z, width] = scene.player.Place(machine.machine).split(' ').map(Number);
  place = { x, z, side: width };
  frame = scene.web.Studio.Size().split(' ').map(Number);
  scene.look(view());
  await scene.renderer.settled();
  scene.step(0);
  scene.run(playing);
  read();
  list();
  buttons();
}
function buttons() {
  for (const [id, now] of [['states', state], ['sides', side]]) [...$(id).children].forEach((b, i) => { b.ariaPressed = String(i === now); });
  $('play').textContent = playing ? 'Pause' : 'Play';
  $('product').hidden = !machine.values.includes('product');
}
function set(name, value) {
  scene.player.Set(name, value);
  buttons();
  box();
  if (!playing) redraw();
}
async function redraw() { scene.step(0); await scene.renderer.settled(); scene.step(0); }

// The pack.
const own = name => folder?.names(`Skin/Machines/${name}`) ?? [];
async function open() {
  const next = new PackFolder((path, data, time) => scene.web.Studio.Write('/pack/' + path, data, time), path => scene.web.Studio.Delete('/pack/' + path));
  // Files are read between frames, so the machine stands still meanwhile.
  scene.run(false);
  scene.web.Studio.Clear();
  try { await next.scan(); } catch (e) { scene.run(playing); throw e; }
  folder = next;
  problems.clear();
  $('publish').hidden = !folder.path;
  if (folder.path) {
    $('pack').textContent = folder.name;
    $('pack').title = folder.path;
    hear(scene.web.Studio.Open(folder.name), []);
    await show(mine().find(m => own(m.name).length) ?? mine()[0] ?? machine);
  }
  cover();
}
/** The machines that the author chose for the pack. */
const mine = () => machines.filter(m => folder?.looks.includes(m.name));
const button = (textContent, click, className = '') => make('button', { textContent, className, on: { click } });
/** Without a pack or its machines there is nothing to show, only a way to go on. */
function cover() {
  const none = !folder?.path, empty = !none && !mine().length, others = none ? 0 : folder.looks.length;
  document.body.classList.toggle('none', none);
  $('cover').hidden = !none && !empty;
  $('cover').replaceChildren(...none ? [make('h2', { textContent: 'Change the look of the machines' }),
    make('p', { textContent: folder?.problem || 'A retexture pack is a mod for RimWorld with your pictures for the machines of RimFactory Evolved.' }),
    make('div', { className: 'choice' },
      make('button', { className: 'main', on: { click: create } }, make('b', { textContent: 'Create a new pack' }), 'Choose a name and the machines, and get a folder that is ready for your pictures'),
      make('button', { on: { click: choose } }, make('b', { textContent: 'Open a pack' }), 'Choose the folder of a pack on this computer. The next time it opens by itself'))]
    : empty ? [make('h2', { textContent: 'This pack has no machines to show yet' }),
      make('p', { textContent: others ? `It changes ${others} other machines, such as drills, belts, storage units and wagons. The Pack Studio cannot show them yet.` : 'Choose the machines that you want to change. You can add and remove them at any time.' }), button('Add machines', add, 'main')] : []);
}
const create = act(async () => { if (await newPack({ machines, files: (name, author) => JSON.parse(scene.web.Studio.NewPack(name, author, version.game)) })) location.reload(); });
const add = act(async () => {
  const names = await chooseMachines(machines.filter(m => !mine().includes(m)));
  for (const name of new Set(machines.filter(m => names.includes(m.name)).flatMap(withParts))) await folder.add(name);
  if (names.length) { await watch(); await show(machines.find(m => m.name === names[0])); cover(); }
});
const removeMachine = act(async m => {
  const files = own(m.name).length;
  if (!confirm(`Remove ${m.title} from the pack?` + (files ? ` Its folder with ${files} ${files === 1 ? 'file' : 'files'} goes to the Recycle Bin.` : ''))) return;
  // Parts that no other machine of the pack uses go too.
  const kept = new Set(mine().filter(o => o !== m).flatMap(o => o.shared.map(s => s.name)));
  for (const name of [m.name, ...m.shared.map(s => s.name).filter(name => folder.looks.includes(name) && !kept.has(name))]) await folder.removeLook(name);
  await watch();
  if (m === machine && mine().length) await show(mine()[0]);
  cover();
});
let looking = false, looked = Promise.resolve();
/** Shows what changed in the folder. One look follows another, so a change of the page is seen when its look ends. */
const watch = () => looked = looked.then(look);
async function look() {
  if (!folder?.path) return;
  looking = true;
  try {
    const before = new Map([...folder.known].map(([path, f]) => [path, f.stamp]));
    if (!await folder.scan()) return;
    const changed = new Set([...folder.known.keys(), ...before.keys()].filter(p => before.get(p) !== folder.known.get(p)?.stamp).map(p => p.split('/')[2]));
    hear(scene.web.Studio.Watch(), changed);
    list();
    cover();
    if ([machine, ...machine.shared].some(l => changed.has(l.name)) || [...changed].some(n => n?.endsWith('.rfefont'))) { if (!playing) await redraw(); if (written !== text()) read(); else if (tab === 'pictures') panel(); }
  } catch (e) { fail(e); } finally { looking = false; }
}
async function save(path, data) {
  await folder.write(path, data);
  await watch();
}

// Machine.xml.
let written = '', undo = [];
const text = () => { const data = folder?.read(skin('Machine.xml')); return data ? new TextDecoder().decode(data) : ''; };
function read() { written = text(); layout = new Layout(written.replace(/^\uFEFF/, '')); chosen = Math.min(chosen, layout.layers.length - 1); panel(); }
const store = act(async (next = layout.text, back = false) => {
  if (!back) undo.push([machine.name, written]);
  written = next;
  if (next) await save(skin('Machine.xml'), new TextEncoder().encode(next));
  else await folder.remove(skin('Machine.xml')).then(watch);
  if (back) read(); else panel();
});

// Panels.
const drawings = new Map();
async function original(path) {
  if (!drawings.has(path)) drawings.set(path, URL.createObjectURL(await scene.renderer.asset(path)));
  return drawings.get(path);
}
const drop = act(async path => { if (confirm(`Delete ${file(path)} from the pack folder?`)) { await folder.remove(path); await watch(); } });
const thumbs = new Map();
function thumb(path) {
  const data = folder.read(path), known = thumbs.get(path);
  if (known?.data === data) return known.url;
  if (known) URL.revokeObjectURL(known.url);
  const url = URL.createObjectURL(new Blob([data], { type: 'image/png' }));
  thumbs.set(path, { data, url });
  return url;
}
/** Any picture that the browser can show becomes a PNG file. A drawing takes the size of the original. */
async function png(source, like) {
  if (source.type === 'image/png') return source;
  const load = async url => { const i = new Image(); i.src = url; await i.decode(); return i; };
  const url = URL.createObjectURL(source), picture = await load(url), size = like && source.type === 'image/svg+xml' ? await load(like) : picture;
  const paper = new OffscreenCanvas(size.naturalWidth || 256, size.naturalHeight || 256);
  paper.getContext('2d').drawImage(picture, 0, 0, paper.width, paper.height);
  URL.revokeObjectURL(url);
  return paper.convertToBlob({ type: 'image/png' });
}
const ask = (accept, take) => () => { const i = make('input', { type: 'file', accept, on: { change: () => take(i.files[0]) } }); i.click(); };

/** Puts the file of Classic Look into the pack. */
const useClassic = (name, look) => {
  const url = classic(`${look}/${name}`);
  return url && make('button', { textContent: 'Use Classic', on: { click: act(async () => save(skin(name, look), await (await fetch(url)).blob())) } });
};
function picture(name, path, look = machine.name) {
  const target = skin(name + '.png', look), mine = folder?.read(target), image = make('img', { alt: '' });
  if (mine) image.src = thumb(target); else original(path).then(u => { image.src = u; });
  const replace = act(async source => save(target, await png(source, path && await original(path))));
  const card = make('div', { className: 'picture', on: {
    dragover: e => { e.preventDefault(); card.classList.add('over'); }, dragleave: () => card.classList.remove('over'),
    drop: e => { e.preventDefault(); card.classList.remove('over'); if (e.dataTransfer.files[0]) replace(e.dataTransfer.files[0]); } } },
  image, make('b', { textContent: name }, make('small', { textContent: !path ? 'Extra picture for layers' : mine ? 'From your pack' : 'From RimFactory Evolved' })),
  make('div', { className: 'actions' }, make('button', { textContent: 'Replace', on: { click: ask('image/*', replace) } }),
    useClassic(name + '.png', look), mine ? make('button', { textContent: 'Delete', on: { click: () => drop(target) } }) : null));
  return card;
}
/** A shader of the mod. Its author changes a copy with any text editor, and the machine shows each saved version. */
function shader(name, look = machine.name) {
  const target = skin(name + '.frag.glsl', look), mine = folder?.read(target), source = scene.renderer.shaders.programs.find(p => p.defName === name)?.fragment;
  return make('div', { className: 'picture shader' }, make('b', { textContent: name }, make('small', { textContent: mine ? 'From your pack. Edit it with any text editor' : 'From RimFactory Evolved' })), make('div', { className: 'actions' },
    useClassic(name + '.frag.glsl', look), mine ? make('button', { textContent: 'Delete', on: { click: () => drop(target) } }) : make('button', { textContent: 'Copy to the pack', disabled: !source, on: { click: act(() => save(target, new TextEncoder().encode(code[source]))) } })));
}
const extras = () => own(machine.name).filter(n => /\.png$/i.test(n)).map(n => n.slice(0, -4)).filter(n => !machine.textures.some(t => file(t) === n));
const addPicture = act(async source => save(skin(source.name.replace(/\.\w+$/, '').replace(/[^\w-]+/g, '_') + '.png'), await png(source)));
const addFont = act(async source => {
  const { bake } = await import('./font.js'), name = source.name.replace(/\.\w+$/, '').replace(/[^\w-]+/g, '');
  await save(`Skin/Fonts/${name}.rfefont`, await bake(await source.arrayBuffer()));
  panel();
});

const panels = {
  pictures() {
    const { drawn = [], others = [] } = Object.groupBy(machine.textures, t => folder?.read(skin(file(t) + '.png')) || classic(`${machine.name}/${file(t)}.png`) ? 'drawn' : 'others');
    return [
      make('p', { className: 'note', textContent: 'Drop a picture on a card, or save it into the pack folder from any program. The machine shows it at once.' }),
      make('div', { className: 'actions' }, button('Open the folder', act(() => call('show', { look: machine.name })))),
      ...drawn.map(t => picture(file(t), t)), make('h3', { textContent: 'Extra pictures for layers' }), ...extras().map(n => picture(n)),
      make('button', { textContent: 'Add a picture', on: { click: ask('image/*', addPicture) } }),
      ...others.length ? [make('h3', { textContent: 'Not changed by the pack' }), make('p', { className: 'note', textContent: 'The machine uses these pictures of RimFactory Evolved, unless Machine.xml hides them.' }), ...others.map(t => picture(file(t), t))] : [],
      ...[machine, ...machine.shared].flatMap(l => [l !== machine && make('h3', { textContent: `${l.name}, shared with other machines` }), ...l === machine ? [] : l.textures.map(t => picture(file(t), t, l.name)), ...l.shaders.map(s => shader(s, l.name))]),
    ];
  },
  layers() {
    if (layout.broken) return [make('p', { className: 'note', textContent: 'Machine.xml has a mistake. Correct it on the Machine.xml tab.' })];
    const layers = layout.layers, layer = layers[chosen], values = format.values.filter(v => machine.values.includes(v.with));
    const add = (kind, start) => () => { chosen = layout.add(kind, start); store(); };
    const swap = to => () => { layout.move(chosen, to); chosen = to; store(); };
    const percent = values.find(v => v.kind === 'Percent')?.name;
    return [
      make('p', { className: 'note', textContent: 'Layers are drawn over the machine, the last one on top.' }),
      machine.parts.length ? make('div', { className: 'row' }, make('span', { className: 'name', textContent: 'Hide' }), make('div', { className: 'chips' }, ...machine.parts.map(part => make('button', {
        textContent: part, ariaPressed: String(layout.hidden.includes(part)),
        on: { click: () => { layout.hidden = layout.hidden.includes(part) ? layout.hidden.filter(p => p !== part) : [...layout.hidden, part]; store(); } } })))) : null,
      ...layers.map((l, i) => make('div', { className: 'layer' }, make('button', { ariaCurrent: String(i === chosen), on: { click: () => { chosen = i === chosen ? -1 : i; panel(); } } },
        layout.get(l, l.localName === 'text' ? 'text' : 'source') || 'Rectangle', make('small', { textContent: [l.localName, layout.get(l, 'side')].filter(Boolean).join(', ') })))),
      make('div', { className: 'actions' }, ...[['Picture', add('picture', { source: extras()[0] ?? '', area: '30 30 40 40' })], ['Bar', add('picture', { area: '20 80 60 6', visible: `0 0 {${percent}} 100`, color: '#60d080' })], ['Text', add('text', { text: `{${percent}}%`, area: '25 40 50 20' })]]
        .map(([title, click]) => make('button', { textContent: '+ ' + title, on: { click } })),
      layer ? make('button', { textContent: 'Up', disabled: !chosen, on: { click: swap(chosen - 1) } }) : null, layer ? make('button', { textContent: 'Down', disabled: chosen === layers.length - 1, on: { click: swap(chosen + 1) } }) : null,
      layer ? make('button', { textContent: 'Delete', on: { click: () => { layout.remove(layer); chosen = -1; store(); } } }) : null,
      make('button', { textContent: 'Undo', disabled: undo.at(-1)?.[0] !== machine.name, on: { click: () => store(undo.pop()[1], true) } })),
      layer ? form(layout, layer, format, { files: extras(), fonts: [...FONTS, ...folder?.names('Skin/Fonts').map(n => n.replace(/\.rfefont$/, '')) ?? []], values }, () => store()) : null,
      make('h3', { textContent: 'Fonts' }), make('p', { className: 'note', textContent: 'Check that the license of a font allows you to share it with your pack.' }),
      make('button', { textContent: 'Add a font file', on: { click: ask('.ttf,.otf,.woff,.woff2', addFont) } }),
    ];
  },
  xml() {
    const area = make('textarea', { value: written, spellcheck: false });
    return [area, make('button', { className: 'main', textContent: 'Save', on: { click: async () => { await store(area.value); read(); } } })];
  },
};
function panel() {
  document.querySelectorAll('[data-tab]').forEach(b => { b.ariaSelected = String(b.dataset.tab === tab); });
  const at = $('panel').scrollTop, focus = document.activeElement?.closest('[data-property]')?.dataset.property;
  $('panel').replaceChildren(...panels[tab]().filter(Boolean));
  $('panel').scrollTop = at;
  if (focus) $('panel').querySelector(`[data-property="${focus}"] input, [data-property="${focus}"] select`)?.focus({ preventScroll: true });
  box();
}
function list() {
  const groups = Map.groupBy(mine(), m => m.group);
  $('machines').replaceChildren(...[...groups].flatMap(([group, all]) => [make('h2', { textContent: group }), ...all.map(m => make('div', { className: 'machine' }, make('button', { ariaCurrent: String(m === machine), title: own(m.name).length ? 'Has files in your pack' : 'Has no files yet',
    on: { click: act(() => { chosen = -1; undo = []; hear('', []); return show(m).then(() => hear('', [])); }) } }, m.title, own(m.name).length ? make('span', { className: 'dot' }) : null), make('button', { className: 'remove', title: `Remove ${m.title} from the pack`, ariaLabel: `Remove ${m.title} from the pack`, textContent: '×', on: { click: () => removeMachine(m) } })))]));
}

// The frame of the selected layer on the machine. A layer whose place depends on a value has none.
function area() {
  const layer = tab === 'layers' && !layout?.broken && layout?.layers[chosen];
  if (!layer) return null;
  const all = format.properties.find(p => p.name === 'area'), a = (layout.get(layer, 'area') ?? all.standard).split(/\s+/).map(Number);
  const sides = layout.get(layer, 'side') ?? format.properties.find(p => p.name === 'side').standard;
  return a.length === 4 && a.every(Number.isFinite) && sides.includes(SIDES[side === 3 ? 1 : side]) ? { layer, a } : null;
}
function box(now = area()?.a) {
  $('box').hidden = !now;
  if (!now) return;
  const cell = canvas.clientHeight / view().height, wide = canvas.clientWidth / canvas.clientHeight > 1, scale = wide ? cell : canvas.clientWidth / view().width;
  const [w, h] = (side % 2 ? [frame[1], frame[0]] : frame).map(s => s * scale), left = side === 3 ? 100 - now[0] - now[2] : now[0];
  Object.assign($('box').style, { left: canvas.clientWidth / 2 - w / 2 + left / 100 * w + 'px', top: canvas.clientHeight / 2 - h / 2 + now[1] / 100 * h + 'px', width: now[2] / 100 * w + 'px', height: now[3] / 100 * h + 'px' });
  Object.assign($('box').dataset, { w, h });
}
$('box').addEventListener('pointerdown', e => {
  const found = area(), { w, h } = $('box').dataset, size = e.target.tagName === 'I', { a, layer } = found;
  let next = a;
  $('box').setPointerCapture(e.pointerId);
  const move = m => {
    const x = (m.clientX - e.clientX) / w * 100 * (side === 3 && !size ? -1 : 1), y = (m.clientY - e.clientY) / h * 100, round = n => +n.toFixed(1);
    next = size ? [a[0], a[1], round(Math.max(1, a[2] + x)), round(Math.max(1, a[3] + y))] : [round(a[0] + x), round(a[1] + y), a[2], a[3]];
    box(next);
  };
  $('box').addEventListener('pointermove', move);
  $('box').addEventListener('lostpointercapture', () => { $('box').removeEventListener('pointermove', move); if (next !== a) { layout.set(layer, 'area', next.join(' ')); store(); } }, { once: true });
  e.preventDefault();
});

// Start.
const measure = () => { const b = canvas.getBoundingClientRect(), r = Math.min(devicePixelRatio || 1, 2); return [Math.max(1, Math.round(b.width * r)), Math.max(1, Math.round(b.height * r))]; };
const start = act(async () => {
  version = await (await fetch('version.json')).json();
  const [width, height] = measure();
  ({ scene, code } = await player(canvas, { width, height, contain: true, onState: ({ progress }) => { if (!playing) return; $('progress').value = progress * 100; $('share').value = Math.round(progress * 100) + '%'; } }));
  machines = JSON.parse(scene.web.Studio.Machines());
  format = JSON.parse(scene.web.Studio.Format());
  $('states').replaceChildren(...format.states.map((s, i) => make('button', { textContent: s, on: { click: () => { state = i; set('state', i); } } })));
  $('sides').replaceChildren(...SIDES.map((s, i) => make('button', { textContent: s, on: { click: () => { side = i; set('side', i); } } })));
  await show(machines.find(m => m.name === 'UniversalAssembler') ?? machines[0]);
  new ResizeObserver(() => { scene.resize(...measure()); box(); }).observe(canvas);
  await open();
  setInterval(() => { if (!document.hidden && !looking) watch(); }, 1000);
  document.body.dataset.ready = 'true';
});
const choose = act(async e => {
  const pressed = e.currentTarget, before = [...pressed.childNodes];
  pressed.disabled = true;
  pressed.replaceChildren('Choose the folder in the new window');
  try { if (await PackFolder.choose()) location.reload(); } finally { pressed.disabled = false; pressed.replaceChildren(...before); }
});
$('open').addEventListener('click', choose);
$('new').addEventListener('click', create);
$('add').addEventListener('click', add);
$('publish').addEventListener('click', act(() => publish(folder)));
$('play').addEventListener('click', () => { playing = !playing; scene.run(playing); buttons(); });
$('progress').addEventListener('input', e => { playing = false; scene.run(false); $('share').value = e.target.value + '%'; set('progress', e.target.value / 100); });
$('product').addEventListener('click', () => { product = (product + 1) % 5; set('product', product); });
$('zoom').addEventListener('input', () => { scene.look(view()); box(); });
document.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => { tab = b.dataset.tab; panel(); }));
start();

// A new version is only announced. Without the internet nothing happens.
(async () => {
  const { version: mine } = await (await fetch('version.json')).json(), { tag_name: tag, html_url: link } = await (await fetch('https://api.github.com/repos/umanamente/rfe-pack-studio/releases/latest')).json();
  const parts = v => v.replace(/^v/, '').split('.').map(Number), [a, b] = [parts(tag), parts(mine)], at = a.findIndex((n, i) => n !== b[i]);
  if (at >= 0 && a[at] > b[at]) Object.assign($('update'), { hidden: false, href: link, textContent: `Version ${tag.replace(/^v/, '')} is available` });
})().catch(() => {});
