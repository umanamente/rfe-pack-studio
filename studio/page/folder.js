// The folder of a pack on the computer of its author. server.ps1 reads and writes it, and nothing leaves the computer.
async function ask(path, options = {}) {
  // Another website cannot send this header, so it cannot reach the pack.
  const answer = await fetch(path.split('/').map(encodeURIComponent).join('/'), { cache: 'no-store', ...options, headers: { 'X-Pack-Studio': '1' } }).catch(() => { throw Error('Pack Studio is closed. Start it again.'); });
  if (!answer.ok) throw Error(await answer.text());
  return answer;
}
/** Asks the local server to do something that the page cannot do. */
export async function call(route, body) {
  const text = await (await ask('/' + route, body ? { method: 'POST', body: JSON.stringify(body) } : {})).text();
  return text ? JSON.parse(text) : null;
}

/** The files of the pack Classic Look, such as Recycler/Machine.xml. A machine that joins a pack starts with them. */
const classics = new Set(await (await fetch('../classic/files.json')).json());
/** The address of a file of Classic Look, or nothing. */
export const classic = path => classics.has(path) ? '../classic/Skin/Machines/' + path : null;
/** The names of a machine and of the parts that it shares with others, as far as Classic Look changes them. */
export const withParts = machine => [machine.name, ...machine.shared.map(s => s.name).filter(name => [...classics].some(f => f.startsWith(name + '/')))];

export class PackFolder {
  /** `keep` receives new and changed files, `drop` the paths of removed ones. */
  constructor(keep, drop) { Object.assign(this, { keep, drop, name: '', path: '', problem: '', looks: [], known: new Map() }); }
  /** Opens another folder, or lets the author choose one. Returns what is wrong with it. False if they close the dialog. */
  static async choose(path) {
    const { problem, chosen } = await call('pack', { path });
    if (problem) throw Error(problem);
    return chosen;
  }
  /** Looks for changes. Returns true if there are any. */
  async scan() {
    const { path: folder, name, files = [], looks = [], problem = '' } = await call('pack');
    if (this.path && this.path !== folder) { location.reload(); return false; }
    let changed = String(looks) !== String(this.looks);
    Object.assign(this, { path: folder, name, looks, problem });
    const seen = new Set(files.map(f => f.path));
    for (const { path, time, size } of files) {
      const stamp = time + ':' + size;
      if (this.known.get(path)?.stamp === stamp) continue;
      let data;
      // A file that a program is saving right now is left for the next look.
      try { data = new Uint8Array(await (await ask('/pack/' + path)).arrayBuffer()); } catch { continue; }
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
  write(path, data) { return ask('/pack/' + path, { method: 'PUT', body: data }); }
  /** A machine belongs to the pack if it has a folder. The server puts the files of Classic Look into a new one. */
  add(look) { return ask(`/pack/Skin/Machines/${look}/`, { method: 'PUT' }); }
  removeLook(look) { return ask(`/pack/Skin/Machines/${look}/`, { method: 'DELETE' }); }
  remove(path) { return ask('/pack/' + path, { method: 'DELETE' }); }
}
