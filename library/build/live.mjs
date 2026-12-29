/** Builds the machines of the mod for the browser: machine code to WebAssembly, shaders and textures. */
import { execFileSync } from 'node:child_process';
import { appendFileSync, cpSync, existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import sharp from 'sharp';
import { posix, save, walk } from './files.mjs';
import { gameTextures, prepare } from './game-code.mjs';
import { convert, convertKernel, programs } from './shaders.mjs';

const library = resolve(import.meta.dirname, '..'), game = join(library, 'game');

/**
 * mod: folder with the sources of the mod.
 * scenes: folder with the C# scenes of the project. One of its files holds the class Web.Scenes, which opens a scene by name.
 * art: folder with more pictures for the scenes, or nothing. They get the names Site/...
 * work: folder for files between the steps. output: folder for the result.
 * change: may change the pictures of the mod in the given folder before they are packed.
 * exact: keeps every pixel of the mod's pictures. The files get larger.
 * single: tells which pictures stay single files, because a page shows them without the player.
 */
export async function build({ mod, scenes, art = null, work, output, change = () => {}, exact = false, single = () => false }) {
  work = resolve(work);
  const settings = await prepare(mod, scenes, work), arts = [join(game, 'Art'), ...(art ? [art] : [])];
  const published = join(work, 'published');
  rmSync(published, { recursive: true, force: true }); // file names carry hashes, old ones would pile up
  try { execFileSync('dotnet', ['publish', '-c', 'Release', '-o', published], { cwd: work, stdio: ['ignore', 'pipe', 'inherit'] }); }
  catch (error) { throw Error('The machine code was not compiled:\n' + [...new Set(String(error.stdout).split('\n').filter(l => l.includes('error')))].join('\n')); }
  rmSync(output, { recursive: true, force: true });
  mkdirSync(output, { recursive: true });
  cpSync(join(published, 'wwwroot/_framework'), join(output, '_framework'), { recursive: true });

  const files = [...walk(mod)].map(f => posix(mod, f)).filter(f => !f.startsWith('.git/') && !f.startsWith('.local/'));
  const code = settings.compiled.map(f => readFileSync(f, 'utf8')).join('\n')
    + [...settings.pictures, ...settings.shaders].map(p => JSON.stringify(p)).join('\n'); // names that the code puts together from parts

  // Only shaders that the compiled code names are sent to the browser.
  const stages = new Map(files.filter(f => f.endsWith('.glsl')).map(f => [f.split('/').at(-1), readFileSync(join(mod, f), 'utf8')]));
  const used = files.filter(f => /\/Shaders\/Defs\/.*\.xml$/.test(f)).flatMap(f => programs(readFileSync(join(mod, f), 'utf8'), f)).filter(p => code.includes(`"${p.defName}"`));
  const shaders = { programs: [], stages: {}, code: {}, kernels: {} };
  // Animation kernels. A kernel that reads a picture builds the frost of a cold port, which no scene has.
  for (const [name, text] of stages) if (name.endsWith('.comp.glsl') && code.includes(`"${name}"`) && !text.includes('sampler2D')) shaders.kernels[name] = convertKernel(name, n => stages.get(n));
  for (const p of used) {
    shaders.programs.push({ defName: p.defName, vertex: p.vertex, fragment: p.fragment, state: p.state, engineVertex: stages.has(p.vertex) ? null : p.vertex });
    for (const name of [p.vertex, p.fragment]) if (stages.has(name) && !shaders.code[name]) {
      const { code: text, interfaces } = convert(name, n => stages.get(n));
      shaders.code[name] = text;
      shaders.stages[name] = { interfaces };
    }
  }

  // Take a picture of the mod if the code names it, or its folder prefix plus its name. A picture with _m is the color mask of the picture without it.
  const textures = join(output, 'textures');
  let count = 0;
  const add = async (picture, path, options) => {
    const target = join(textures, path + '.webp');
    mkdirSync(dirname(target), { recursive: true });
    await picture.webp(options).toFile(target);
    count++;
  };
  for (const [path, file] of gameTextures(mod)) {
    const name = path.split('/').at(-1);
    if (new RegExp(`"(?:${path.split('/').slice(0, -1).join('/')}/)?${name.replace(/_(?:m|(?:north|east|south|west)m?)$/, '').replace(/\d$/, '\\d?')}"`).test(code))
      await add(sharp(join(mod, file)), path, exact ? { lossless: true, exact: true } : { quality: 92, alphaQuality: 95, smartSubsample: true });
  }
  // Animals, goods and scenery are not part of the mod.
  for (const folder of arts) for (const file of walk(folder)) if (/\.(svg|png)$/.test(file)) await add(sharp(file, { density: 144 }), 'Site/' + posix(folder, file).replace(/\.\w+$/, ''), { quality: 90 });
  // The spray shader of the mod asks for a picture of the base game. It gets our own drops.
  mkdirSync(join(textures, 'Things/Mote'), { recursive: true });
  cpSync(join(textures, 'Site/Effects/Splash.webp'), join(textures, 'Things/Mote/BloodSplash.webp'));
  await change(textures);

  shaders.textures = [...walk(textures)].map(f => posix(textures, f).slice(0, -5));
  // One file for each folder.
  shaders.packs = {};
  for (const path of shaders.textures) {
    if (/^Site\/(Items|Animals)\//.test(path) || single(path)) continue;
    const folder = dirname(path), pack = shaders.packs[folder] ??= {}, file = join(textures, path + '.webp'), data = readFileSync(file);
    pack[path.slice(folder.length + 1)] = [Object.values(pack).reduce((sum, [, size]) => sum + size, 0), data.length];
    appendFileSync(join(textures, folder + '.pack.webp'), data);
    rmSync(file);
  }
  save(join(output, 'shaders.json'), JSON.stringify(shaders));
  cpSync(join(library, 'player'), output, { recursive: true });
  return { shaders: used.length, textures: count };
}
