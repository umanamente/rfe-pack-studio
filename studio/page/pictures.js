// Pictures that the author chooses or drops.
import { make } from './layers.js';

/** The icon of a pack. The game reads this file too. */
export const ICON = 'About/ModIcon.png';
const ICON_SIZE = 128;

async function load(url) {
  const picture = new Image();
  picture.src = url;
  try { await picture.decode(); } catch { throw Error('This file is not a picture that the browser can show.'); }
  return picture;
}
/** Draws a picture on a new PNG file. `plan` returns the size of the file and the place of the picture on it. */
async function draw(source, plan) {
  const url = URL.createObjectURL(source);
  try {
    const picture = await load(url), { width, height, place } = await plan({ width: picture.naturalWidth || 256, height: picture.naturalHeight || 256 }), paper = new OffscreenCanvas(width, height), pen = paper.getContext('2d');
    pen.imageSmoothingQuality = 'high';
    pen.drawImage(picture, ...place ?? [0, 0, width, height]);
    return await paper.convertToBlob({ type: 'image/png' });
  } finally { URL.revokeObjectURL(url); }
}
/** Any picture that the browser can show becomes a PNG file. A drawing takes the size of the original. */
export const png = async (source, like) => source.type === 'image/png' ? source : draw(source, async own => {
  const original = like && source.type === 'image/svg+xml' && await load(like);
  return original ? { width: original.naturalWidth, height: original.naturalHeight } : own;
});
/** The whole picture on the square of an icon. The rest stays transparent. */
const square = source => draw(source, ({ width, height }) => {
  const scale = ICON_SIZE / Math.max(width, height), size = [width * scale, height * scale];
  return { width: ICON_SIZE, height: ICON_SIZE, place: [...size.map(s => (ICON_SIZE - s) / 2), ...size] };
});

export const ask = (accept, take) => () => { const i = make('input', { type: 'file', accept, on: { change: () => take(i.files[0]) } }); i.click(); };
/** The author can drop a file on the element. */
export function target(element, take) {
  const over = on => e => { e.preventDefault(); element.classList.toggle('over', on); };
  for (const [event, on] of [['dragover', true], ['dragleave', false], ['drop', false]]) element.addEventListener(event, over(on));
  element.addEventListener('drop', e => { if (e.dataTransfer.files[0]) take(e.dataTransfer.files[0]); });
  return element;
}
/** A button with the icon of the pack. `shown` returns its address, if there is one, and `take` receives a new one. */
export function icon(shown, take) {
  const show = (problem = '') => {
    const src = shown();
    button.classList.toggle('empty', !src);
    button.title = 'The icon of the pack in the game and on the website. Choose any picture or drop it here';
    button.replaceChildren(src ? make('img', { alt: 'Icon of the pack', src }) : 'Add an icon', ...problem ? [make('span', { textContent: problem })] : []);
  };
  const change = async source => { try { await take(await square(source)); show(); } catch (e) { show(e.message); } };
  const button = make('button', { type: 'button', className: 'icon', on: { click: ask('image/*', change) } });
  show();
  return target(button, change);
}
