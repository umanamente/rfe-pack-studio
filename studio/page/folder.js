// The folder of a pack on the computer of its author. server.ps1 reads and writes it, and nothing leaves the computer.
async function ask(path, options = {}) {
  // Another website cannot send this header, so it cannot reach the pack.
  const answer = await fetch('/pack' + path.split('/').map(encodeURIComponent).join('/'), { cache: 'no-store', ...options, headers: { 'X-Pack-Studio': '1' } }).catch(() => { throw Error('Pack Studio is closed. Start it again.'); });
  if (!answer.ok) throw Error(await answer.text());
  return answer;
}

export class PackFolder {
  /** `keep` receives new and changed files, `drop` the paths of removed ones. */
  constructor(keep, drop) { Object.assign(this, { keep, drop, name: '', path: '', known: new Map() }); }
  /** Lets the author choose another folder. False if they close the dialog. */
  static async choose() { return (await (await ask('', { method: 'POST' })).json()).chosen; }
  /** Looks for changes. Returns true if there are any. */
  async scan() {
    const { path: folder, name, files } = await (await ask('')).json();
    if (this.path && this.path !== folder) { location.reload(); return false; }
    Object.assign(this, { path: folder, name });
    const seen = new Set(files.map(f => f.path));
    let changed = false;
    for (const { path, time, size } of files) {
      const stamp = time + ':' + size;
      if (this.known.get(path)?.stamp === stamp) continue;
      let data;
      // A file that a program is saving right now is left for the next look.
      try { data = new Uint8Array(await (await ask('/' + path)).arrayBuffer()); } catch { continue; }
      this.known.set(path, { stamp, data });
      this.keep(path, data, time);
      changed = true;
    }
    for (const path of this.known.keys()) if (!seen.has(path)) { this.known.delete(path); this.drop(path); changed = true; }
    return changed;
  }
  /** The last known content of a file, or undefined. */
  read(path) { return this.known.get(path)?.data; }
  /** Names of the files directly in a folder. */
  names(folder) { return [...this.known.keys()].filter(p => p.startsWith(folder + '/') && !p.slice(folder.length + 1).includes('/')).map(p => p.slice(folder.length + 1)).sort(); }
  write(path, data) { return ask('/' + path, { method: 'PUT', body: data }); }
  remove(path) { return ask('/' + path, { method: 'DELETE' }); }
}
