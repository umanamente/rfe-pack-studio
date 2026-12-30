// The way to a new pack: its name, its machines, its folder and GitHub.
import { PackFolder, call, classic, withParts } from './folder.js';
import { make } from './layers.js';
import { ICON, icon } from './pictures.js';
import { account, git } from './publish.js';

/**
 * Shows steps one after another. A step is { title, content(refresh), ready() }, and `finish` runs at the end.
 * Without `finish` there is nothing to cancel.
 * Returns what `finish` returned, or nothing if the author closes the window.
 */
export function steps(all, last, finish) {
  return new Promise(done => {
    let at = 0, result;
    const said = make('output'), body = make('div', { className: 'content' }), title = make('h2');
    const back = make('button', { type: 'button', textContent: 'Back', on: { click: () => go(at - 1) } }), next = make('button', { className: 'main' });
    const update = () => { next.disabled = !(all[at].ready?.() ?? true); };
    const go = to => {
      at = to;
      said.value = '';
      title.replaceChildren(all[at].title, ...all.length > 1 ? [make('small', { textContent: `Step ${at + 1} of ${all.length}` })] : []);
      back.hidden = !at;
      next.textContent = at === all.length - 1 ? last : 'Next';
      body.replaceChildren(...all[at].content(update).filter(Boolean));
      body.scrollTop = 0;
      update();
      body.querySelector('input:not([type=checkbox])')?.focus();
    };
    const send = async e => {
      e.preventDefault();
      if (next.disabled) return;
      if (at < all.length - 1) return go(at + 1);
      next.disabled = true;
      said.value = '';
      try { result = await finish?.(); dialog.close(); } catch (error) { said.value = error.message; update(); }
    };
    const dialog = make('dialog', { on: { close: () => { dialog.remove(); done(result); } } }, make('form', { on: { submit: send } }, title, body,
      make('footer', {}, said, finish ? make('button', { type: 'button', textContent: 'Cancel', on: { click: () => dialog.close() } }) : null, back, next)));
    document.body.append(dialog);
    dialog.showModal();
    go(0);
  });
}

/** Cards of machines by group. The names of the chosen ones are kept in `chosen`. */
function cards(machines, chosen, changed) {
  return [...Map.groupBy(machines, m => m.group)].flatMap(([group, all]) => {
    const every = make('button', { type: 'button', on: { click: () => { const on = !all.every(m => chosen.has(m.name)); for (const m of all) chosen[on ? 'add' : 'delete'](m.name); mark(); } } });
    const buttons = all.map(m => {
      const src = [m.picture, ...m.textures].map(t => classic(`${m.name}/${t.split('/').at(-1)}.png`)).find(Boolean) ?? '';
      return make('button', { type: 'button', on: { click: () => { chosen.has(m.name) ? chosen.delete(m.name) : chosen.add(m.name); mark(); } } }, make('img', { alt: '', src }), m.title);
    });
    const mark = () => {
      buttons.forEach((b, i) => { b.ariaPressed = String(chosen.has(all[i].name)); });
      every.textContent = all.every(m => chosen.has(m.name)) ? 'Clear' : 'Select all';
      changed();
    };
    mark();
    return [make('div', { className: 'group' }, make('h3', { textContent: group }), every), make('div', { className: 'cards' }, ...buttons)];
  });
}
const note = 'Drills, belts, storage units and wagons are not shown here yet. For them, copy their folders from live\\classic\\Skin\\Machines in the folder of this program to Skin\\Machines in your pack.';

/** Returns the names of the machines to add. */
export async function chooseMachines(machines) {
  const chosen = new Set();
  return await steps([{ title: 'Add machines', ready: () => chosen.size > 0, content: update => [...cards(machines, chosen, update), make('p', { className: 'soft', textContent: note })] }], 'Add', async () => [...chosen]) ?? [];
}

const field = (title, ...children) => make('label', { className: 'field' }, make('span', { textContent: title }), ...children);

/** Makes the folder of a new pack. `files` returns the files that the mod writes for a name and an author. */
export async function newPack({ machines, files }) {
  const places = await call('places'), chosen = new Set();
  let picture, shown;
  const wanted = { name: '', author: places.account, place: places.packs, inGame: Boolean(places.game) };
  const input = (name, update, more = {}) => make('input', { value: wanted[name], spellcheck: false, ...more, on: { input: e => { wanted[name] = e.target.value; update(); } } });
  return steps([
    { title: 'Name your pack', ready: () => wanted.name.trim() && wanted.author.trim(), content: update => [
      field('Name of the pack, as players see it', input('name', update, { placeholder: 'Copper Works', maxLength: 60 })), field('Your name or nickname', input('author', update, { maxLength: 60 })),
      make('div', { className: 'field' }, make('span', { textContent: 'Icon of the pack in the game and on the website. You can also add it later, before you publish the pack' }), icon(() => shown, data => { if (shown) URL.revokeObjectURL(shown); picture = data; shown = URL.createObjectURL(data); }))] },
    { title: 'Choose the machines', ready: () => chosen.size > 0, content: update => [make('p', { className: 'soft', textContent: 'Choose what you want to change. Each machine starts with the pictures of the pack Classic Look, and you change them. You can add and remove machines later.' }), ...cards(machines, chosen, update), make('p', { className: 'soft', textContent: note })] },
    { title: 'Choose a place', ready: () => wanted.place.trim(), content: update => {
      const { folder } = files(wanted.name, wanted.author), path = make('b'), place = input('place', () => { show(); update(); });
      const show = () => { path.textContent = `${wanted.place.trim().replace(/[\\/]+$/, '')}\\${folder}`; };
      const browse = make('button', { type: 'button', textContent: 'Browse', on: { click: async () => {
        browse.disabled = true;
        try { const { path } = await call('folder', { start: wanted.place }); if (path) { place.value = wanted.place = path; show(); update(); } } finally { browse.disabled = false; }
      } } });
      show();
      return [field('Keep the pack in this folder. You can paste a path', make('div', { className: 'line' }, place, browse)), make('p', { className: 'soft' }, 'The pack gets its own folder ', path),
        places.game ? make('label', {}, make('input', { type: 'checkbox', checked: wanted.inGame, on: { change: e => { wanted.inGame = e.target.checked; } } }), ' Show the pack in the game: put a link to it in the folder Mods') : null];
    } },
    { title: 'Get ready for GitHub', content: () => {
      const tasks = make('div', { className: 'content' });
      const draw = async () => {
        const state = await call('github');
        tasks.replaceChildren(git(state, draw), account(state, draw));
      };
      draw().catch(e => tasks.replaceChildren(e.message));
      return [make('p', { textContent: 'Packs are published on GitHub, a free service for projects. It keeps every version of your files, checks the pack after each change, and players and other authors find it there.' }),
        make('p', { className: 'soft', textContent: 'You need Git and an account. You can also do this later: the button Publish is always there, and until you press it, everything stays on your computer.' }), tasks];
    } },
  ], 'Create the pack', async () => {
    const { folder, about, def } = files(wanted.name, wanted.author), name = wanted.name.trim();
    const readme = `# ${name}\n\nA retexture pack for [RimFactory Evolved](https://github.com/umanamente/rimfactory-evolved) by ${wanted.author.trim()}.\n\n| Folder | Content |\n|---|---|\n| \`Mod/\` | The pack. Only this folder goes to the game and to Steam |\n| \`Art/\` | Sources of the pictures |\n\nThe pack started from [Classic Look](https://github.com/umanamente/rfe-classic-look), MIT License, see \`Mod/LICENSE-Classic-Look.txt\`.\n`;
    await call('new', { ...wanted, folder, about, def, readme, looks: [...new Set(machines.filter(m => chosen.has(m.name)).flatMap(withParts))] });
    if (picture) await new PackFolder().write(ICON, picture);
    return true;
  });
}
