/** Puts the files of a retexture pack into one file that the player can load: stage.pack(address). */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { posix, save, walk } from './files.mjs';
import { convert } from './shaders.mjs';

const FONT = 'Rubik'; // of a text that names none

/**
 * pack: folder of the pack, with Skin in it. mod: folder with the sources of the mod. output: the file to write.
 * A bundle starts with the length of a list as four bytes, the lowest one first, then come the list of paths and sizes, and the files.
 */
export async function bundle({ pack, mod, output }) {
  const skin = join(pack, 'Skin'), files = new Map();
  if (!existsSync(join(skin, 'Machines'))) throw Error(`${pack} is not a retexture pack: the folder Skin/Machines is missing.`);
  let stages;
  const stage = name => (stages ??= new Map([...walk(mod)].filter(f => f.endsWith('.glsl')).map(f => [f.split(/[\\/]/).at(-1), f]))).get(name);
  for (const file of walk(skin)) {
    const path = posix(skin, file), name = path.split('/').at(-1), data = readFileSync(file);
    // The mod reads the size from the first bytes of a PNG picture. The browser takes the smaller WebP picture behind them.
    if (/\.png$/i.test(name)) files.set(path, Buffer.concat([data.subarray(0, 24), await sharp(data).webp({ quality: 92, alphaQuality: 95, smartSubsample: true }).toBuffer()]));
    else if (/\.frag\.glsl$/i.test(name)) files.set(path, Buffer.from(convert(name, n => n === name ? data.toString() : stage(n) && readFileSync(stage(n), 'utf8')).code));
    else if (/\.(xml|rfefont)$/i.test(name)) files.set(path, data);
  }
  // Fonts of the mod that the texts use.
  for (const [path, data] of [...files]) if (path.endsWith('/Machine.xml')) for (const [, layer] of data.toString().matchAll(/<text>\s*(<[\s\S]*?>)\s*<\/text>/g)) {
    const font = /<font>\s*([^<]*?)\s*<\/font>/.exec(layer)?.[1] || FONT, own = `Fonts/${font}.rfefont`, supplied = join(mod, 'Core/Graphics', own);
    if (!files.has(own) && existsSync(supplied)) files.set(own, readFileSync(supplied));
  }
  const list = Buffer.from(JSON.stringify([...files].map(([path, data]) => [path, data.length]))), length = Buffer.alloc(4);
  length.writeUInt32LE(list.length);
  const made = Buffer.concat([length, list, ...files.values()]);
  save(output, made);
  return { size: made.length, machines: new Set([...files.keys()].filter(p => p.startsWith('Machines/')).map(p => p.split('/')[1])) };
}
