/** Small packs for the tests. */
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import sharp from 'sharp';

export const about = `<?xml version="1.0" encoding="utf-8"?>
<ModMetaData><name>Test</name><author>Tester</author><packageId>tester.pack</packageId><supportedVersions><li>1.7</li></supportedVersions>
<modDependencies><li><packageId>umanamente.rimfactoryevolved</packageId></li></modDependencies></ModMetaData>`;
export const def = '<Defs><ProjectRimFactory.Skins.SkinPackDef><defName>Test</defName><format>1</format></ProjectRimFactory.Skins.SkinPackDef></Defs>';
export const picture = (color, size = 256) => sharp({ create: { width: size, height: size, channels: 4, background: color } }).png().toBuffer();

export function pack(files) {
  const folder = mkdtempSync(join(tmpdir(), 'pack-'));
  for (const [name, data] of Object.entries({ 'About/About.xml': about, 'Defs/Pack.xml': def, ...files })) if (data !== null) {
    mkdirSync(dirname(join(folder, name)), { recursive: true });
    writeFileSync(join(folder, name), data);
  }
  return folder;
}
