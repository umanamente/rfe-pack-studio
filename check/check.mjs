/** Finds the mistakes in a pack. The machine code of the mod reads the Skin folder, so its messages are those of the game. */
import { readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join } from 'node:path';
import sharp from 'sharp';
import { posix, walk } from '../library/build/files.mjs';
import { xml } from '../library/build/game-code.mjs';
import { launch } from './browser.mjs';

const MOD = 'umanamente.rimfactoryevolved', types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.wasm': 'application/wasm', '.webp': 'image/webp' };

export async function check(pack, studio) {
  const errors = [], files = [...walk(pack)].map(f => posix(pack, f)).filter(f => !f.startsWith('.git/'));
  const has = name => files.includes(name), read = name => readFileSync(join(pack, name));
  const parse = name => { try { return xml(read(name).toString('utf8').replace(/^\uFEFF/, '')); } catch { return null; } };
  const child = (node, name) => node?.children.find(c => c.name === name);

  if (!has('About/About.xml')) errors.push('About/About.xml is missing. The game does not list the pack without it.');
  else {
    const about = parse('About/About.xml');
    for (const name of ['name', 'packageId', 'author', 'supportedVersions']) if (!child(about, name) && !(name === 'author' && child(about, 'authors'))) errors.push(`About/About.xml: ${name} is missing.`);
    if (/^yourname\./i.test(child(about, 'packageId')?.value.trim() ?? '')) errors.push('About/About.xml: packageId is still the one of the template. Two packs with the same ID cannot be used together.');
    const needs = child(about, 'modDependencies')?.children.map(c => child(c, 'packageId')?.value.trim().toLowerCase()) ?? [];
    if (!needs.includes(MOD)) errors.push(`About/About.xml: modDependencies must name ${MOD}. The license allows the pictures of the mod only in a pack that needs the mod.`);
  }
  if (!files.some(f => /^Defs\/.*\.xml$/.test(f) && /SkinPackDef>/.test(read(f)))) errors.push('Defs/Pack.xml is missing. It tells the mod that this is a pack.');
  if (has('About/Preview.png') && statSync(join(pack, 'About/Preview.png')).size >= 1 << 20) errors.push('About/Preview.png must be smaller than 1 MB. Steam refuses the upload.');
  const icon = has('About/ModIcon.png') && await sharp(join(pack, 'About/ModIcon.png')).metadata().catch(() => ({}));
  if (!icon) errors.push('About/ModIcon.png is missing. It is the icon of the pack in the game and on the website. Pack Studio makes it from any picture.');
  else if (icon.format !== 'png' || icon.width !== 128 || icon.height !== 128) errors.push('About/ModIcon.png must be a PNG picture of 128 x 128 pixels. Pack Studio makes it from any picture.');
  const code = files.filter(f => /\.(dll|exe|cmd|bat|ps1)$/i.test(f));
  if (code.length) errors.push(`A pack contains no programs: ${code.join(', ')}`);

  const skin = files.filter(f => /^Skin\/.*\.(png|xml|glsl|rfefont)$/i.test(f));
  for (const f of skin.filter(f => /\.png$/i.test(f))) await sharp(join(pack, f)).stats().catch(() => errors.push(`${f} is not a readable PNG picture.`));
  const machines = new Set(skin.map(f => /^Skin\/Machines\/([^/]+)\/[^/]+$/.exec(f)?.[1]).filter(Boolean)).size;
  if (!machines) errors.push('Skin/Machines has no files. The pack changes nothing.');
  else errors.push(...await listen(studio, skin.map(f => [f, read(f).toString('base64')])));
  return { errors: [...new Set(errors)], machines };
}

/** Opens the pack in a browser without a window and returns the messages of the mod. */
async function listen(studio, files) {
  const live = join(studio, 'live'), known = new Set([...walk(live)].map(f => posix(live, f)));
  const server = createServer((request, response) => {
    const path = decodeURIComponent(new URL(request.url, 'http://x').pathname).slice(1);
    if (!path) return response.writeHead(200, { 'content-type': 'text/html' }).end('<!doctype html><canvas>');
    if (!known.has(path)) return response.writeHead(404).end();
    response.writeHead(200, { 'content-type': types[extname(path)] ?? 'application/octet-stream' }).end(readFileSync(join(live, path)));
  });
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  const browser = await launch();
  try {
    const page = await browser.newPage();
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    return await page.evaluate(async files => {
      const { explain, player } = await import('/studio/player.js'), data = new Map(files.map(([path, text]) => [path, Uint8Array.from(atob(text), c => c.charCodeAt(0))]));
      const { scene } = await player(document.querySelector('canvas'), { width: 64, height: 64 }), { Studio: studio, Packs: packs } = scene.web;
      // The mod reads a pack while the game runs, so a machine must stand there.
      studio.Choose(JSON.parse(studio.Machines())[0].name);
      await scene.change({ scene: 'studio', view: { x: 10, z: 10, width: 4, height: 4 }, preload: /^$/ });
      for (const [path, bytes] of data) packs.Write('/pack/' + path, bytes, 0);
      return packs.Open('pack').split('\n').filter(Boolean).map(line => {
        const [, key, said] = /^\[RimFactory\] Pack ".*?", (\w+): (.*)$/.exec(line) ?? [];
        return key ? `${key}: ${explain(said, () => data.get(`Skin/Machines/${key}/Machine.xml`))}` : line.replace('[RimFactory] ', '');
      });
    }, files);
  } finally {
    await browser.close();
    server.close();
  }
}
