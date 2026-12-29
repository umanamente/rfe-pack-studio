// The machines of the mod, ready to read a pack. The page and the check of packs use it.
import { stage } from '../stage.js';
import { Layout } from './layers.js';
import { convert } from './shaders.js';

export const FONTS = ['Rubik', 'Oswald', 'JetBrainsMono', 'VT323'];

export async function player(canvas, options) {
  const scene = await stage(canvas, { base: new URL('../', import.meta.url).href, ...options }), code = await (await fetch(new URL('glsl.json', import.meta.url))).json();
  scene.renderer.translate = (name, text) => convert(name, n => n === name ? text : code[n]).code;
  for (const font of FONTS) scene.web.Studio.Write(`/mod/Fonts/${font}.rfefont`, new Uint8Array(await (await fetch(new URL(`fonts/${font}.rfefont`, import.meta.url))).arrayBuffer()), 0);
  return { scene, code };
}

/** The small runtime of the page has no texts for XML errors, but the browser has. `read` returns the Machine.xml that the message is about. */
export const explain = (message, read) => /Xml_\w/.test(message) ? 'Machine.xml: ' + new Layout(new TextDecoder().decode(read())).broken : message;
