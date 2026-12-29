// Needs the built Pack Studio: npm run build. The server here answers like studio/server.ps1.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { basename, extname, join, resolve } from 'node:path';
import { after, before, test } from 'node:test';
import sharp from 'sharp';
import { launch } from '../check/browser.mjs';
import { posix, walk } from '../library/build/files.mjs';
import { pack, picture } from './packs.mjs';

const live = resolve(import.meta.dirname, '../dist/PackStudio/live'), types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm' };
const machine = 'Skin/Machines/Recycler/', folder = pack({ [machine + 'smart_recycler.png']: await picture('red') });
const server = createServer(async (request, response) => {
  const path = decodeURIComponent(new URL(request.url, 'http://x').pathname).slice(1), send = (code, data = '', type = 'text/plain') => response.writeHead(code, { 'content-type': type }).end(data);
  if (path === 'pack') return send(200, JSON.stringify({ path: folder, name: basename(folder), files: [...walk(join(folder, 'Skin'))].map(f => ({ path: posix(folder, f), size: statSync(f).size, time: Math.round(statSync(f).mtimeMs) })) }));
  if (path.startsWith('pack/')) {
    const file = join(folder, path.slice(5));
    if (request.method === 'PUT') writeFileSync(file, Buffer.concat(await Array.fromAsync(request)));
    if (request.method === 'DELETE') rmSync(file);
    return send(200, request.method === 'GET' ? readFileSync(file) : '');
  }
  const file = join(live, path.endsWith('/') ? path + 'index.html' : path);
  if (existsSync(file)) send(200, readFileSync(file), types[extname(file)] ?? 'application/octet-stream'); else send(404);
});
let browser, page;
before(async () => {
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  browser = await launch();
  page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await page.route('https://api.github.com/**', r => r.fulfill({ json: { tag_name: 'v99.0.0', html_url: 'https://github.com/x' } }));
  await page.goto(`http://127.0.0.1:${server.address().port}/studio/`);
  await page.waitForSelector('body[data-ready]', { timeout: 60000 });
});
after(async () => { await browser.close(); server.close(); });
const messages = () => page.locator('#messages li').allTextContents(), text = () => readFileSync(join(folder, machine, 'Machine.xml'), 'utf8');

test('the program opens the machine of the pack and names a newer version', async () => {
  assert.deepEqual(await messages(), []);
  assert.equal(await page.locator('#pack').textContent(), basename(folder));
  await page.waitForSelector('#update:not([hidden])');
  assert.equal(await page.locator('#update').textContent(), 'Version 99.0.0 is available');
});

test('a file that another program saves is read, and a mistake is explained until it is repaired', async () => {
  const save = (data, time) => { const file = join(folder, machine, 'Machine.xml'); writeFileSync(file, data); utimesSync(file, time, time); };
  save('<Machine><layers>', 1000);
  await page.waitForFunction(() => document.querySelector('#messages li')?.textContent.startsWith('Machine.xml: '));
  save('<Machine><hide>animation</hide></Machine>', 2000);
  await page.waitForFunction(() => !document.querySelector('#messages li'));
});

test('a changed picture reaches the canvas', async () => {
  const share = async channel => {
    const { data, info } = await sharp(await page.locator('#stage').screenshot()).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    let found = 0;
    for (let i = 0; i < data.length; i += 3) if (data[i + channel] > 200 && data[i + 1] < 60 && data[i + 2 - channel] < 60) found++;
    return found / (info.width * info.height);
  };
  assert.ok(await share(0) > .1);
  const file = join(folder, machine, 'smart_recycler.png');
  writeFileSync(file, await picture('blue'));
  utimesSync(file, 3000, 3000);
  await page.waitForTimeout(2500);
  assert.ok(await share(2) > .1);
  assert.deepEqual(await messages(), []);
  assert.match(text(), /animation/);
});
