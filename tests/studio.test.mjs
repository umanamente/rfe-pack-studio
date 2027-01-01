// Needs the built Pack Studio: npm run build. The server here answers like studio/server.ps1.
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { after, before, test } from 'node:test';
import sharp from 'sharp';
import { launch } from '../check/browser.mjs';
import { posix, walk } from '../library/build/files.mjs';
import { pack, picture } from './packs.mjs';

const live = resolve(import.meta.dirname, '../dist/PackStudio/live'), types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm' };
const machine = 'Skin/Machines/Recycler/', first = pack({ [machine + 'smart_recycler.png']: await picture('red') });
let folder = first, github = { git: true, account: '', remote: '', changes: 0, pushed: false, checks: true, busy: false, problem: '' };
const asked = [], looks = () => existsSync(join(folder, 'Skin/Machines')) ? readdirSync(join(folder, 'Skin/Machines')) : [];
const start = join(live, 'classic/Skin/Machines'), addLook = look => { const to = join(folder, 'Skin/Machines', look); mkdirSync(to, { recursive: true }); if (!readdirSync(to).length && existsSync(join(start, look))) cpSync(join(start, look), to, { recursive: true }); };
const server = createServer(async (request, response) => {
  const path = decodeURIComponent(new URL(request.url, 'http://x').pathname).slice(1), send = (code, data = '', type = 'text/plain') => response.writeHead(code, { 'content-type': type }).end(data);
  const body = request.method === 'GET' ? null : Buffer.concat(await Array.fromAsync(request)), json = value => send(200, JSON.stringify(value));
  if (path === 'pack' && !folder) return json({ path: '' });
  if (path === 'pack') return json({ path: folder, name: basename(folder), looks: looks(), files: [...walk(join(folder, 'Skin')), ...[join(folder, 'About/ModIcon.png')].filter(existsSync)].map(f => ({ path: posix(folder, f), size: statSync(f).size, time: Math.round(statSync(f).mtimeMs) })) });
  if (path.startsWith('pack/')) {
    const file = join(folder, path.slice(5));
    if (request.method === 'PUT' && path.endsWith('/')) addLook(basename(file));
    else if (request.method === 'PUT') { mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, body); }
    if (request.method === 'DELETE') rmSync(file, { recursive: true });
    if (request.method === 'GET' && !existsSync(file)) return send(404);
    return send(200, request.method === 'GET' ? readFileSync(file) : '');
  }
  if (['new', 'folder', 'places', 'show', 'github'].includes(path)) {
    const wanted = body && JSON.parse(body);
    if (wanted) asked.push([path, wanted]);
    if (path === 'places') return json({ packs: 'C:\\Packs', game: 'C:\\Game\\Mods', account: '' });
    if (path === 'folder') return json({ path: 'D:\\Mine' });
    if (path === 'new') { folder = mkdtempSync(join(tmpdir(), 'new-')); for (const look of wanted.looks) addLook(look); return send(200); }
    if (wanted?.do === 'account') github.account = wanted.account;
    if (wanted?.do === 'exists') return json({ exists: wanted.repository === 'rfe-mine' });
    if (wanted?.do === 'publish') Object.assign(github, { remote: 'https://github.com/tester/rfe-mine.git', pushed: true });
    return path === 'github' ? json(github) : send(200);
  }
  const file = join(live, path.endsWith('/') ? path + 'index.html' : path);
  if (existsSync(file)) send(200, readFileSync(file), types[extname(file)] ?? 'application/octet-stream'); else send(404);
});
let browser, page;
before(async () => {
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  browser = await launch();
  page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await page.route('https://api.github.com/users/*', r => r.fulfill({ json: { login: 'tester', id: 7 } }));
  await page.route('https://api.github.com/repos/**', r => r.fulfill({ json: { tag_name: 'v99.0.0', html_url: 'https://github.com/x' } }));
  await page.goto(`http://127.0.0.1:${server.address().port}/studio/`);
  await page.waitForSelector('body[data-ready]', { timeout: 60000 });
  page.setDefaultTimeout(10000);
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

test('only the machines of the pack are listed, and more can be added and removed', async () => {
  const names = () => page.locator('.machine button:first-child').allTextContents();
  assert.equal((await names()).length, 1);
  await page.click('#add');
  const card = page.locator('.cards button').first(), title = await card.textContent();
  await card.click();
  await page.click('dialog button.main');
  await page.waitForFunction(() => document.querySelectorAll('.machine').length === 2);
  assert.ok((await names()).includes(title));
  page.once('dialog', d => d.accept());
  await page.locator('.machine', { hasText: title }).locator('.remove').click({ force: true });
  await page.waitForFunction(() => document.querySelectorAll('.machine').length === 1);
  assert.deepEqual(looks(), ['Recycler']);
});

/** Chooses a file in the window that a click opens. */
const upload = async (button, buffer, mimeType = 'image/png') => { const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click(button)]); await chooser.setFiles({ name: 'x', mimeType, buffer }); };

test('any picture becomes the icon of the pack', async () => {
  const file = join(folder, 'About/ModIcon.png');
  assert.equal(await page.locator('#icon').textContent(), 'Add an icon');
  await upload('#icon button', Buffer.from('text'));
  await page.waitForSelector('text=This file is not a picture');
  assert.ok(!existsSync(file));
  await upload('#icon button', await sharp({ create: { width: 300, height: 150, channels: 4, background: 'red' } }).webp({ lossless: true }).toBuffer(), 'image/webp');
  await page.waitForSelector('#icon img');
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true }), pixel = (x, y) => [...data.subarray((y * 128 + x) * 4, (y * 128 + x) * 4 + 4)];
  assert.deepEqual([info.width, info.height, pixel(64, 64), pixel(64, 5)[3]], [128, 128, [255, 0, 0, 255], 0]);
  rmSync(file);
  await page.waitForSelector('#icon .empty');
});

test('a picture goes back to Classic Look', async () => {
  const file = join(folder, machine, 'smart_recycler.png'), red = readFileSync(file);
  await page.locator('.picture', { hasText: 'smart_recycler' }).first().locator('text=Use Classic').click();
  const wanted = readFileSync(join(start, 'Recycler/smart_recycler.png'));
  for (let i = 0; i < 100 && !readFileSync(file).equals(wanted); i++) await page.waitForTimeout(100);
  assert.ok(readFileSync(file).equals(wanted));
  assert.deepEqual(await messages(), []);
  writeFileSync(file, red);
  utimesSync(file, 2500, 2500);
  await page.waitForTimeout(2500);
});

test('fish farms bring the tank that they share, and take it with them', async () => {
  await page.click('#add');
  await page.locator('.cards button').filter({ hasText: /fish|aqua/i }).first().click();
  await page.click('dialog button.main');
  await page.waitForFunction(() => document.querySelectorAll('.machine').length === 2);
  assert.ok(looks().includes('AquacultureParts'));
  assert.ok(existsSync(join(folder, 'Skin/Machines/AquacultureParts/RFE_Aquaculture.frag.glsl')));
  assert.deepEqual(await messages(), []);
  page.once('dialog', d => d.accept());
  await page.locator('.machine').filter({ hasNotText: 'ecycler' }).first().locator('.remove').click({ force: true });
  await page.waitForFunction(() => document.querySelectorAll('.machine').length === 1);
  assert.deepEqual(looks(), ['Recycler']);
});

test('an item has pictures, but no work and no layers', async () => {
  await page.click('#add');
  await page.locator('.cards button', { hasText: /robotic arm/i }).click();
  await page.click('dialog button.main');
  await page.waitForFunction(() => document.querySelectorAll('.machine').length === 2);
  await page.waitForSelector('#states', { state: 'hidden' });
  assert.deepEqual(await page.locator('.tabs button:visible').allTextContents(), ['Pictures']);
  assert.ok(existsSync(join(folder, 'Skin/Machines/RoboticArm/RoboticArm.png')));
  assert.deepEqual(await messages(), []);
  page.once('dialog', d => d.accept());
  await page.locator('.machine', { hasText: /robotic arm/i }).locator('.remove').click({ force: true });
  await page.waitForSelector('#states', { state: 'visible' });
  assert.deepEqual(looks(), ['Recycler']);
});

test('the layer editor keeps what it does not know', async () => {
  const file = join(folder, machine, 'Machine.xml'), before = text();
  writeFileSync(file, '<Machine>\n  <!-- mine -->\n  <hide>animation</hide>\n  <sockets>95 50 69</sockets>\n</Machine>\n');
  utimesSync(file, 2600, 2600);
  await page.click('[data-tab=layers]');
  await page.waitForTimeout(2500);
  await page.click('text=+ Bar');
  for (let i = 0; i < 100 && !text().includes('<layers>'); i++) await page.waitForTimeout(100);
  assert.match(text(), /<!-- mine -->[^]*<sockets>95 50 69<\/sockets>[^]*<layers>/);
  await page.click('[data-tab=pictures]');
  writeFileSync(file, before);
  utimesSync(file, 2700, 2700);
  await page.waitForFunction(() => !document.querySelector('#messages li'));
});

test('the button points to the window of Windows until it is closed', async () => {
  let close;
  await page.route('**/pack', async r => r.request().method() === 'POST' ? (await new Promise(done => close = done), r.fulfill({ json: { chosen: false } })) : r.fallback());
  await page.click('#open');
  assert.deepEqual([await page.locator('#open').textContent(), await page.locator('#open').isDisabled()], ['Choose the folder in the new window', true]);
  close();
  await page.waitForSelector('#open:not(:disabled)');
  assert.equal(await page.locator('#open').textContent(), 'Open pack');
  await page.unroute('**/pack');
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

test('without a pack the page offers to open or to create one, and a new pack goes on to GitHub', async () => {
  folder = '';
  await page.waitForSelector('body.none');
  assert.equal(await page.locator('nav').isVisible() && await page.locator('#cover').isVisible(), true);
  await page.click('text=Create a new pack');
  const next = page.locator('dialog button.main').last();
  assert.equal(await next.isDisabled(), true);
  await page.locator('dialog input').first().fill('Copper Works');
  await page.locator('dialog input').nth(1).fill('Tester');
  await next.click();
  await page.locator('.cards button').first().click();
  await page.locator('.cards button').nth(1).click();
  await next.click();
  await page.click('text=Browse');
  await page.waitForSelector('text=D:\\Mine\\CopperWorks');
  await next.click();
  await page.waitForSelector('text=Git is installed');
  await page.fill('[aria-label="Your user name on GitHub"]', 'Tester');
  await page.click('dialog button:text-is("Save")');
  await page.waitForSelector('text=Your account on GitHub is tester');
  await next.click();
  await page.waitForSelector('.machine >> nth=1', { timeout: 30000 });
  const wanted = asked.findLast(([p]) => p === 'new')[1];
  assert.deepEqual(wanted.looks, ['AquacultureI', 'AquacultureParts', 'AquacultureII']);
  assert.deepEqual(await messages(), []);
  assert.ok(looks().every(look => readdirSync(join(folder, 'Skin/Machines', look)).length));
  assert.equal(wanted.inGame, true);
  assert.match(wanted.about, /<packageId>tester\.rfe\.copperworks<\/packageId>/);
  assert.match(wanted.def, /<format>1<\/format>/);

  await page.click('#publish');
  await page.fill('[aria-label="Name of the repository"]', 'rfe-other');
  await page.click('text=I created it');
  await page.waitForSelector('text=GitHub shows no public repository');
  await page.fill('[aria-label="Name of the repository"]', 'rfe-mine');
  const publish = page.locator('dialog .content button', { hasText: /^Publish$/ });
  assert.match(await page.locator('text=Create the repository on GitHub').getAttribute('href'), /name=rfe-mine&.*visibility=public/);
  await page.click('text=I created it');
  await page.waitForSelector('text=The repository rfe-mine is ready');
  assert.equal(await publish.count(), 0);
  await upload('dialog .icon', await picture('red'));
  await publish.click();
  await page.waitForSelector('text=Your pack is on GitHub');
  assert.deepEqual(asked.at(-1)[1], { do: 'publish', repository: 'rfe-mine', message: 'First version', id: 7 });
});
