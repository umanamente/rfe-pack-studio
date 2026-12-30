// Needs the built Pack Studio: npm run build
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { check } from '../check/check.mjs';
import { pack, picture } from './packs.mjs';

const studio = resolve(import.meta.dirname, '../dist/PackStudio'), glsl = JSON.parse(readFileSync(join(studio, 'live/studio/glsl.json'), 'utf8'));
const machine = 'Skin/Machines/Recycler/', layout = '<Machine><hide>animation</hide><layers><text><text>{progress}</text><area>20 20 60 20</area></text></layers></Machine>';
const icon = { 'About/ModIcon.png': await picture('red', 128) }, found = async files => (await check(pack({ ...icon, ...files }), studio)).errors;

test('a good pack has no messages', async () => {
  const { errors, machines } = await check(pack({ ...icon, [machine + 'Own.png']: await picture('red', 32), [machine + 'Machine.xml']: layout }), studio);
  assert.deepEqual([errors, machines], [[], 1]);
});

test('files that the game needs are not forgotten', async () => {
  const errors = await found({ 'About/About.xml': '<ModMetaData><name>A</name></ModMetaData>', 'Defs/Pack.xml': null, [machine + 'Machine.xml']: layout });
  for (const part of [/packageId is missing/, /author is missing/, /modDependencies/, /Pack\.xml is missing/]) assert.ok(errors.some(e => part.test(e)), `${part} in ${errors}`);
  assert.match((await found({}))[0], /changes nothing/);
});

test('a pack has an icon of the right size', async () => {
  const icons = async data => (await found({ [machine + 'Machine.xml']: layout, 'About/ModIcon.png': data })).join();
  assert.match(await icons(null), /ModIcon\.png is missing/);
  for (const wrong of [await picture('red', 64), 'text']) assert.match(await icons(wrong), /^About\/ModIcon\.png must be a PNG picture of 128 x 128 pixels/);
});

test('the mod itself reports mistakes in the Skin folder', async () => {
  const [broken] = await found({ [machine + 'Machine.xml']: '<Machine><layers>' });
  assert.match(broken, /^Recycler: Machine\.xml: .+line/);
  const [unknown] = await found({ [machine + 'Machine.xml']: '<Machine><hide>moon</hide></Machine>' });
  assert.match(unknown, /^Recycler: .*moon/);
  assert.match((await found({ 'Skin/Machines/Recyclr/a.png': await picture('red') }))[0], /no machine for the folder Recyclr/);
});

test('a shader is compiled, and an unchanged one is fine too', async () => {
  const machine = 'Skin/Machines/ArtPrinter/', name = 'RFE_Carriage.frag.glsl', source = glsl[name];
  assert.deepEqual(await found({ [machine + name]: source.replaceAll('\n', '\r\n') }), []);
  assert.deepEqual(await found({ [machine + name]: source.replace(/}\s*$/, ' float extra = 1.; }') }), []);
  assert.match((await found({ [machine + name]: source.replace(/}\s*$/, ' nonsense; }') }))[0], /nonsense/);
});

test('a folder for 3D models and sources beside the pictures disturb nobody', async () => {
  assert.deepEqual(await found({ [machine + 'Machine.xml']: layout, [machine + 'Model/recycler.glb']: 'x' }), []);
});
