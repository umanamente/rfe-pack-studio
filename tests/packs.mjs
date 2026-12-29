/** Small packs for the tests. */
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

export const about = `<?xml version="1.0" encoding="utf-8"?>
<ModMetaData><name>Test</name><author>Tester</author><packageId>tester.pack</packageId><supportedVersions><li>1.7</li></supportedVersions>
<modDependencies><li><packageId>umanamente.rimfactoryevolved</packageId></li></modDependencies></ModMetaData>`;
export const def = '<Defs><ProjectRimFactory.Skins.SkinPackDef><defName>Test</defName><format>1</format></ProjectRimFactory.Skins.SkinPackDef></Defs>';
// Only the pictures need sharp, the test of the local server runs without packages.
export const picture = async (color, size = 256) => (await import('sharp')).default({ create: { width: size, height: size, channels: 4, background: color } }).png().toBuffer();

export function pack(files) {
  const folder = mkdtempSync(join(tmpdir(), 'pack-'));
  for (const [name, data] of Object.entries({ 'About/About.xml': about, 'Defs/Pack.xml': def, ...files })) if (data !== null) {
    mkdirSync(dirname(join(folder, name)), { recursive: true });
    writeFileSync(join(folder, name), data);
  }
  return folder;
}
