import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { bundle } from '../library/build/pack.mjs';
import { picture } from './packs.mjs';

const folder = files => {
  const root = mkdtempSync(join(tmpdir(), 'bundle-'));
  for (const [path, data] of Object.entries(files)) { mkdirSync(dirname(join(root, path)), { recursive: true }); writeFileSync(join(root, path), data); }
  return root;
};
function read(file) {
  const data = readFileSync(file), length = data.readUInt32LE(0), files = {};
  let at = 4 + length;
  for (const [path, size] of JSON.parse(data.subarray(4, 4 + length))) files[path] = data.subarray(at, at += size);
  assert.equal(at, data.length);
  return files;
}

test('a bundle keeps the size of a picture, converts shaders and brings the fonts of the texts', async () => {
  const png = await picture('red'), xml = '<Machine><layers><text><text>{progress}%</text><font>VT323</font></text></layers></Machine>';
  const mod = folder({ 'Core/Graphics/Fonts/VT323.rfefont': 'font', 'Core/Graphics/Fonts/Rubik.rfefont': 'other', 'Core/Common.glsl': 'float half_(float x) { return x * .5; }' });
  const pack = folder({ 'About/About.xml': '<a/>', 'Skin/Machines/A/A.png': png, 'Skin/Machines/A/Machine.xml': xml, 'Skin/Machines/A/notes.txt': 'no',
    'Skin/Machines/A/X.frag.glsl': '#version 450\n#include "Common.glsl"\nlayout(location=0) out vec4 c;\nvoid main() { c = vec4(half_(1.)); }' });
  const output = join(folder({}), 'a.pack'), { machines } = await bundle({ pack, mod, output }), files = read(output);
  assert.deepEqual([...machines], ['A']);
  assert.deepEqual(Object.keys(files).sort(), ['Fonts/VT323.rfefont', 'Machines/A/A.png', 'Machines/A/Machine.xml', 'Machines/A/X.frag.glsl']);
  assert.deepEqual(files['Machines/A/A.png'].subarray(0, 24), png.subarray(0, 24));
  assert.equal(files['Machines/A/A.png'].subarray(24, 28).toString(), 'RIFF');
  assert.match(files['Machines/A/X.frag.glsl'].toString(), /^#version 300 es[\s\S]*half_\(float x\)/);
});

test('a folder without machines is refused', async () => {
  await assert.rejects(bundle({ pack: folder({ 'About/About.xml': '<a/>' }), mod: folder({}), output: '/nowhere' }), /not a retexture pack/);
});
