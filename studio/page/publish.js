// The way of a pack to GitHub. Git and GitHub do the work and the sign-in, and the page explains each step.
import { call } from './folder.js';
import { make } from './layers.js';
import { ICON } from './pictures.js';
import { steps } from './wizard.js';

const link = (textContent, href) => make('a', { textContent, href, target: '_blank', rel: 'noopener' });
const button = (textContent, click, className = '') => make('button', { type: 'button', textContent, className, on: { click } });
const task = (mark, done, title, ...content) => {
  const made = make('section', { className: done ? 'task done' : 'task' }, make('b', { textContent: title }), ...content.filter(Boolean));
  made.dataset.mark = mark;
  return made;
};
/** Runs the work of a button and shows its error beside it. */
const run = (work, said) => async e => {
  const pressed = e.currentTarget;
  pressed.disabled = true;
  said.textContent = '';
  try { await work(); } catch (error) { said.textContent = error.message; } finally { pressed.disabled = false; }
};
/** The page of the repository. Git may know it by its SSH address. */
const site = state => state.remote.replace(/^(?:ssh:\/\/)?git@github\.com[:/]/, 'https://github.com/').replace(/\.git$/, '');
const words = text => make('span', { className: 'soft', textContent: text });

export function git(state, again) {
  if (state.git) return task(1, true, 'Git is installed');
  const said = words('');
  return task(1, false, 'Install Git', words('Git is the free program that sends your files to GitHub. Windows asks for your permission. When the installation is over, check again.'),
    make('div', { className: 'actions' }, button('Install Git', run(() => call('github', { do: 'install' }), said), 'main'), button('Check again', run(again, said))), link('Or download it yourself', 'https://git-scm.com/downloads/win'), said);
}

/** GitHub tells everybody whether an account exists and which number it has. */
async function person(name) {
  const answer = await fetch('https://api.github.com/users/' + encodeURIComponent(name)).catch(() => { throw Error('GitHub does not answer. Check the internet connection.'); });
  if (answer.status === 404) throw Error(`GitHub has no account "${name}".`);
  if (!answer.ok) throw Error('GitHub does not answer now. Try again later.');
  return answer.json();
}
export function account(state, again) {
  const said = words(''), name = make('input', { value: state.account, placeholder: 'Your user name on GitHub', ariaLabel: 'Your user name on GitHub', spellcheck: false });
  const save = run(async () => { await call('github', { do: 'account', account: (await person(name.value.trim())).login }); await again(); }, said);
  if (state.account) return task(2, true, `Your account on GitHub is ${state.account}`, make('div', { className: 'actions' }, button('Use another account', run(async () => { await call('github', { do: 'account', account: '' }); await again(); }, said))), said);
  return task(2, false, 'Your account on GitHub', words('An account is free. GitHub needs only an e-mail address. Then enter your user name here, never your password.'), link('Create an account on GitHub', 'https://github.com/signup'),
    make('div', { className: 'field' }, make('div', { className: 'line' }, name, button('Save', save, 'main'))), said);
}

/** GitHub creates the repository on its own page, where the author is signed in. */
function repository(state, choice, again) {
  if (state.remote) return task(3, true, 'The pack has its repository', link(site(state), site(state)));
  if (choice.ready) return task(3, true, `The repository ${choice.name} is ready`);
  const said = words(''), name = make('input', { value: choice.name, spellcheck: false, ariaLabel: 'Name of the repository', on: { input: e => { choice.name = e.target.value.trim(); address.href = to(); } } });
  const to = () => 'https://github.com/new?' + new URLSearchParams({ name: choice.name, description: choice.about, visibility: 'public' });
  const address = link('Create the repository on GitHub', to());
  const check = run(async () => {
    if (!(await call('github', { do: 'exists', repository: choice.name })).exists) throw Error(`GitHub shows no public repository ${state.account}/${choice.name}. Create it, and leave it empty and public.`);
    choice.ready = true;
    await again();
  }, said);
  return task(3, false, 'Create a repository', words('This is the page of your pack on GitHub. The form is filled in: press the green button at its end and add no other files. Then come back.'),
    make('div', { className: 'field' }, make('div', { className: 'line' }, name, button('I created it', check, 'main'))), address, said);
}

const picture = (ready, icon, again) => task(4, ready, ready ? 'The pack has an icon' : 'Add an icon', words('Players see it in the list of mods and on the website. Any picture works, a simple one is easier to recognize when it is small.'), icon(again));

function send(state, choice, again) {
  const said = words(state.problem), page = site(state);
  const message = make('input', { value: choice.message ?? (state.pushed ? 'Update the pack' : 'First version'), ariaLabel: 'What is new', on: { input: e => { choice.message = e.target.value; } } });
  if (state.busy) return task(5, false, 'Sending the files to GitHub…', words('The first time, a window of Git asks you to sign in to GitHub in the browser. It can open behind this one.'));
  if (state.pushed && !state.changes) return task(5, true, 'Your pack is on GitHub', words((state.checks ? 'GitHub checks it now and writes to you if something is wrong. ' : '') + 'Come back here after your next changes.'), state.checks ? link('See the result of the check', page + '/actions') : null, link('Tell the players about it: add the pack to the list', 'https://github.com/umanamente/rimfactory-evolved/tree/main/RetexturePacks#add-a-pack-to-the-list'));
  const publish = run(async () => {
    await call('github', { do: 'publish', repository: choice.name, message: message.value.trim() || 'Update the pack', id: state.remote ? 0 : (await person(state.account)).id });
    await again();
  }, said);
  return task(5, false, state.pushed ? 'Publish your changes' : 'Publish the pack', words('Everybody can see the files on GitHub. Publish only pictures that you made or changed.'),
    make('div', { className: 'field' }, make('div', { className: 'line' }, message, button('Publish', publish, 'main'))), said);
}

/** `icon` makes the button for the icon of the pack. */
export async function publish(folder, icon) {
  const parts = folder.path.split('\\'), last = parts.at(-1) === 'Mod' ? parts.at(-2) : parts.at(-1);
  const choice = { name: `rfe-${last.replace(/[^\w.-]+/g, '-').toLowerCase()}`, about: `${folder.name}: a retexture pack for RimFactory Evolved` };
  const tasks = make('div', { className: 'content' });
  let timer;
  const draw = async () => {
    clearTimeout(timer);
    const state = await call('github'), known = state.git && (state.account || state.remote), ready = Boolean(folder.read(ICON));
    tasks.replaceChildren(git(state, draw), ...state.remote ? [] : [account(state, draw)], ...known ? [repository(state, choice, draw), picture(ready, icon, draw)] : [], ...known && ready && (state.remote || choice.ready) || state.busy ? [send(state, choice, draw)] : []);
    if (state.busy) timer = setTimeout(draw, 1500);
  };
  draw().catch(e => tasks.replaceChildren(e.message));
  await steps([{ title: 'Publish the pack on GitHub', content: () => [tasks] }], 'Close');
  clearTimeout(timer);
}
