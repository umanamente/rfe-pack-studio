/** Puts the Pack Studio together: the program for authors of retexture packs. The result is in dist/PackStudio. */
import { cpSync, readFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { checkout, posix, save, walk } from '../library/build/files.mjs';
import { pixels } from '../check/check.mjs';
import { catalog, gameTextures } from '../library/build/game-code.mjs';
import { build } from '../library/build/live.mjs';

const root = resolve(import.meta.dirname, '..'), studio = join(root, 'studio'), cache = join(root, '.cache'), output = join(root, 'dist/PackStudio');
const { mod: { path, revision }, template, classic } = JSON.parse(readFileSync(join(root, 'config.json'), 'utf8')), { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const { path: mod } = checkout({ repository: resolve(root, process.env.MOD_PATH ?? path), revision: process.env.MOD_REVISION ?? revision, cache: join(cache, 'mod') });
rmSync(output, { recursive: true, force: true });
const live = join(output, 'live'), page = join(live, 'studio');
const made = await build({ mod, scenes: join(studio, 'game'), work: join(cache, 'studio'), output: live, exact: true });
for (const name of ['Start.cmd', 'server.ps1', 'packs.ps1', 'github.ps1', 'dialog.cs', 'README.txt']) cpSync(join(studio, name), join(output, name));
// A new pack gets the files for GitHub from the template of packs. The pack itself is made by the mod.
const example = resolve(root, process.env.TEMPLATE_PATH ?? template.path);
for (const name of ['.github', '.gitignore', '.gitattributes', 'Art']) cpSync(join(example, name), join(output, 'project', name), { recursive: true });
cpSync(join(studio, 'page'), page, { recursive: true });
// Packs start with the machines of the pack Classic Look, which has an open license.
const look = join(resolve(root, process.env.CLASSIC_PATH ?? classic.path), 'Mod'), start = join(live, 'classic');
for (const name of ['Skin', 'LICENSE.txt']) cpSync(join(look, name), join(start, name), { recursive: true });
save(join(start, 'files.json'), JSON.stringify([...walk(join(start, 'Skin/Machines'))].map(f => posix(join(start, 'Skin/Machines'), f))));
save(join(page, 'version.json'), JSON.stringify({ version, game: /<li>([\d.]+)<\/li>/.exec(readFileSync(join(example, 'Mod/About/About.xml'), 'utf8'))[1] }));
// It compiles changed shaders in the browser and draws texts with the fonts of the mod.
cpSync(join(root, 'library/build/shaders.mjs'), join(page, 'shaders.js'));
cpSync(join(mod, 'Core/Graphics/Fonts'), join(page, 'fonts'), { recursive: true });
save(join(page, 'glsl.json'), JSON.stringify(Object.fromEntries([...walk(mod)].filter(f => f.endsWith('.glsl') && !/\.(?:vert|comp)\.glsl$/.test(f)).map(f => [f.split(/[\\/]/).at(-1), readFileSync(f, 'utf8')]))));
// The check of packs knows the pictures of the mod by the hash of their pixels.
const pictures = gameTextures(mod), originals = {};
for (const look of catalog(mod).all('.MachineLookDef')) for (const { value } of look.children.find(c => c.name === 'textures')?.children ?? [])
  if (pictures.has(value.trim())) originals[await pixels(join(mod, pictures.get(value.trim())))] = value.trim();
save(join(page, 'originals.json'), JSON.stringify(originals));
// The program is under MIT. The parts of the mod in it keep their own license.
cpSync(join(root, 'LICENSE'), join(output, 'LICENSE'));
cpSync(join(mod, 'LICENSES'), join(output, 'LICENSES'), { recursive: true });
cpSync(join(mod, 'LICENSE'), join(output, 'LICENSES/RimFactoryEvolved.txt'));
console.log(`Built the Pack Studio ${version} in ${output}: ${made.shaders} shaders, ${made.textures} textures.`);
