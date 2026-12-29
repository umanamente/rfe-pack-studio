/** Checks a retexture pack without the game: node check/run.mjs <folder of the pack> [folder of the Pack Studio] */
import { appendFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { check } from './check.mjs';

const [pack, studio = join(import.meta.dirname, '../dist/PackStudio')] = process.argv.slice(2);
if (!pack) { console.error('Usage: node check/run.mjs <folder of the pack> [folder of the Pack Studio]'); process.exit(2); }
const { errors, machines } = await check(resolve(pack), resolve(studio));
const result = errors.length ? `${errors.length} ${errors.length === 1 ? 'problem' : 'problems'} found.` : `The pack is all right. It changes ${machines} ${machines === 1 ? 'machine' : 'machines'}.`;
for (const e of errors) console.log((process.env.GITHUB_ACTIONS ? '::error::' : '- ') + e.replaceAll('\n', ' '));
console.log(result);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, [`### Retexture pack`, '', result, '', ...errors.map(e => '- ' + e.replaceAll('\n', ' '))].join('\n') + '\n');
process.exitCode = errors.length ? 1 : 0;
