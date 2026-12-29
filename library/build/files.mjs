/** Files of the mod and of the projects that use the library. */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';

export function* walk(folder) {
  for (const entry of readdirSync(folder, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) yield* walk(path);
    else yield path;
  }
}

export const posix = (from, to) => relative(from, to).replaceAll('\\', '/');

export function save(path, content) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
}

const parts = ['Docs', 'Core', 'Modules', 'Compatibility', 'Build/Release', 'CREDITS.md', 'LICENSE', 'LICENSES'];

/**
 * Extracts one revision of the mod from its clone. Uncommitted changes in the clone never get into a build.
 * For local previews the variable MOD_SOURCE can name a folder with the mod sources, which is taken as it is.
 */
export function checkout({ repository, revision: ref, cache }) {
  if (process.env.MOD_SOURCE) return { revision: 'working-copy', path: resolve(process.env.MOD_SOURCE) };
  const git = (...args) => execFileSync('git', ['-C', repository, ...args], { maxBuffer: 1 << 30 });
  const revision = git('rev-parse', '--verify', '--end-of-options', `${ref}^{commit}`).toString().trim();
  const target = join(cache, revision);
  if (!existsSync(join(target, '.complete'))) {
    rmSync(cache, { recursive: true, force: true });
    mkdirSync(target, { recursive: true });
    execFileSync('tar', ['-x', '-C', target], { input: git('archive', '--format=tar', revision, ...parts) });
    writeFileSync(join(target, '.complete'), '');
  }
  return { revision, path: target };
}
