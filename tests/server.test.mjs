// The local server with a page that is only simulated. It needs Windows and Git. Git writes into a folder instead of GitHub.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after, before, test } from 'node:test';
import { about, def, pack } from './packs.mjs';

const skip = process.platform !== 'win32' && 'only on Windows', base = realpathSync.native(mkdtempSync(join(tmpdir(), 'studio-'))), program = join(base, 'program'), hub = join(base, 'hub'), port = 8179;
const ask = async (path, options = {}) => {
  const answer = await fetch(`http://localhost:${port}/${path}`, { ...options, headers: { 'X-Pack-Studio': '1' } }), text = await answer.text();
  if (!answer.ok) throw Error(text);
  return text;
};
const call = async (path, body) => { const text = await ask(path, body && { method: 'POST', body: JSON.stringify(body) }); return text ? JSON.parse(text) : null; };
const copper = { folder: 'Copper', place: join(base, 'my packs'), looks: ['SalI', 'Recycler'], about, def, readme: '# Copper \u00e9\n', inGame: false };
let server;
const start = () => new Promise(done => {
  const env = { ...process.env, LOCALAPPDATA: join(base, 'settings'), GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: `url.${hub.replaceAll('\\', '/')}/.insteadOf`, GIT_CONFIG_VALUE_0: 'https://github.com/' };
  const run = spawn('powershell', ['-NoProfile', '-STA', '-ExecutionPolicy', 'Bypass', '-File', join(program, 'server.ps1'), '-Quiet', '-Port', String(port)], { env, stdio: ['ignore', 'pipe', 'inherit'] });
  run.stdout.once('data', said => done({ run, said: String(said) }));
});
before(async () => {
  if (skip) return;
  cpSync(resolve(import.meta.dirname, '../studio'), program, { recursive: true });
  mkdirSync(join(program, 'project/.github/workflows'), { recursive: true });
  writeFileSync(join(program, 'project/.gitignore'), 'Samples/\n');
  mkdirSync(join(program, 'live/classic/Skin/Machines/Recycler'), { recursive: true });
  writeFileSync(join(program, 'live/classic/Skin/Machines/Recycler/Machine.xml'), '<Machine/>');
  writeFileSync(join(program, 'live/classic/LICENSE.txt'), 'MIT');
  execFileSync('git', ['init', '--bare', '-q', join(hub, 'tester/rfe-copper.git')]);
  server = (await start()).run;
});
after(() => { server?.kill(); });

test('a second studio does not send its author to the first one', { skip }, async () => {
  const { run, said } = await start();
  assert.match(said, new RegExp(`localhost:${port + 1}/studio/`));
  assert.equal((await fetch(`http://localhost:${port + 1}/pack`)).status, 403);
  run.kill();
});

test('nothing is open at first, and another website gets nothing', { skip }, async () => {
  assert.deepEqual(await call('pack'), { path: '' });
  assert.equal((await fetch(`http://localhost:${port}/pack`)).status, 403);
});

test('a new pack is a project for GitHub with the pack in Mod', { skip }, async () => {
  await call('new', copper);
  const project = join(copper.place, 'Copper'), open = await call('pack');
  assert.equal(open.path, join(project, 'Mod'));
  assert.equal(open.name, 'Test');
  assert.deepEqual(open.looks.sort(), ['Recycler', 'SalI']);
  assert.deepEqual(open.files.map(f => f.path), ['Skin/Machines/Recycler/Machine.xml']);
  assert.equal(readFileSync(join(project, 'Mod/LICENSE-Classic-Look.txt'), 'utf8'), 'MIT');
  assert.equal(readFileSync(join(project, 'README.md'), 'utf8'), copper.readme);
  await assert.rejects(call('new', copper), /exists/);
  await assert.rejects(call('new', { ...copper, folder: '..' }), /not possible/);
});

test('files and machines stay in their folders', { skip }, async () => {
  const project = join(copper.place, 'Copper');
  await ask('pack/Skin/Machines/Shredder/', { method: 'PUT' });
  await ask('pack/Skin/Machines/SalI/Machine.xml', { method: 'PUT', body: '<Machine/>' });
  const changed = 'Skin/Machines/Recycler/Machine.xml';
  await ask('pack/' + changed, { method: 'PUT', body: '<Machine>1</Machine>' });
  await ask('pack/Skin/Machines/Recycler/', { method: 'PUT' });
  assert.equal(readFileSync(join(project, 'Mod', changed), 'utf8'), '<Machine>1</Machine>');
  await ask('pack/' + changed, { method: 'DELETE' });
  const { files: [file, ...more], looks } = await call('pack');
  assert.deepEqual([file.path, file.size, more.length, looks.length], ['Skin/Machines/SalI/Machine.xml', 10, 0, 3]);
  await ask('pack/Skin/Machines/Shredder/', { method: 'DELETE' });
  assert.ok(!existsSync(join(project, 'Mod/Skin/Machines/Shredder')));
  await ask('pack/About/ModIcon.png', { method: 'PUT', body: 'icon' });
  assert.equal(readFileSync(join(project, 'Mod/About/ModIcon.png'), 'utf8'), 'icon');
  assert.ok((await call('pack')).files.some(f => f.path === 'About/ModIcon.png' && f.size === 4));
  await ask('pack/About/ModIcon.png', { method: 'DELETE' });
  for (const path of ['pack/About/Preview.png', 'pack/About/About.xml', 'pack/Skin/x.exe', 'pack/Skin/%2e%2e%5cAbout%5cAbout.xml', 'pack/Skin/Machines/']) await assert.rejects(ask(path, { method: 'DELETE' }), /not a file of a pack/);
});

test('a pack is found by its project too, and a wrong folder changes nothing', { skip }, async () => {
  const other = realpathSync.native(pack({ 'Skin/Machines/SalI/Machine.xml': '<Machine/>' }));
  assert.match((await call('pack', { path: base })).problem, /not a pack/);
  assert.equal((await call('pack')).path, join(copper.place, 'Copper/Mod'));
  assert.equal((await call('pack', { path: `"${other}"` })).problem, '');
  assert.equal((await call('pack')).path, other);
  await call('pack', { path: join(copper.place, 'Copper') });
  assert.equal((await call('pack')).path, join(copper.place, 'Copper/Mod'));
});

test('Git publishes the pack and its changes', { skip }, async () => {
  const project = join(copper.place, 'Copper'), git = (...words) => execFileSync('git', ['-C', project, ...words]).toString().trim();
  const wait = async () => { for (;;) { const state = await call('github'); if (!state.busy) return state; await new Promise(done => setTimeout(done, 200)); } };
  await assert.rejects(call('github', { do: 'account', account: 'a b' }), /not a name/);
  await call('github', { do: 'account', account: 'tester' });
  assert.deepEqual([(await call('github', { do: 'exists', repository: 'nothing' })).exists, (await call('github', { do: 'exists', repository: 'rfe-copper' })).exists], [false, true]);
  await call('github', { do: 'publish', repository: 'rfe-copper', message: 'First "version" & 100%', id: 7 });
  let state = await wait();
  assert.deepEqual([state.problem, state.pushed, state.changes, state.remote], ['', true, 0, 'https://github.com/tester/rfe-copper.git']);
  assert.equal(git('log', '-1', '--format=%an %ae'), 'tester 7+tester@users.noreply.github.com');
  assert.deepEqual(git('ls-files').split('\n'), ['.gitignore', 'Mod/About/About.xml', 'Mod/Defs/Pack.xml', 'Mod/LICENSE-Classic-Look.txt', 'Mod/Skin/Machines/SalI/Machine.xml', 'README.md']);
  writeFileSync(join(project, 'Mod/Skin/Machines/SalI/Machine.xml'), '<Machine></Machine>');
  assert.equal((await call('github')).changes, 1);
  // A failed push explains itself, and the next one sends everything.
  rmSync(join(hub, 'tester/rfe-copper.git/HEAD'));
  await call('github', { do: 'publish', message: 'Second', id: 0 });
  state = await wait();
  assert.notEqual(state.problem, '');
  assert.equal(state.changes, 1);
  writeFileSync(join(hub, 'tester/rfe-copper.git/HEAD'), 'ref: refs/heads/main\n');
  await call('github', { do: 'publish', message: 'Third', id: 0 });
  state = await wait();
  assert.deepEqual([state.problem, state.changes, git('rev-list', '--count', 'origin/main')], ['', 0, '2']);
});
