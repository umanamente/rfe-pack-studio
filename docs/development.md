# Build Pack Studio and use its library

| Folder | Content |
|---|---|
| `library/game/` | Stand-ins for the classes of the game, the base of all scenes, and artwork. `sources.json` lists the files of the mod |
| `library/player/` | The page's side: canvas, worker, WebGL |
| `library/build/` | Compiles the machine code to WebAssembly, converts shaders, packs textures |
| `studio/` | The program for authors: its scene, its page and the local server |
| `check/` | The check of a pack |

```sh
npm ci
npm run build                      # dist/PackStudio
npm test                           # needs the build and Chrome, and Windows for the local server
node check/run.mjs <pack folder>
```

The build needs Node.js 22, the .NET 10 SDK, and clones of three repositories beside this one:

| Clone | Variable with another path | Used for |
|---|---|---|
| The mod in `../RimFactoryEvolved` | `MOD_PATH` | The machines. `config.json` or `MOD_REVISION` names the revision |
| The [template](https://github.com/umanamente/rfe-pack-template) in `../rfe-pack-template` | `TEMPLATE_PATH` | The GitHub files of a new pack |
| [Classic Look](https://github.com/umanamente/rfe-classic-look) in `../rfe-classic-look` | `CLASSIC_PATH` | The first pictures of a new pack |

`MOD_SOURCE` names a folder with sources that are taken as they are.

The [website](https://github.com/umanamente/rfe) uses the library from the file `library.tgz` of a release and adds its own scenes. A project gives the library a folder with C# scenes, and its class `Web.Scenes` opens a scene by name. `library/build/pack.mjs` puts a pack into one file, and `pack(address)` of the player shows it on the machines of any scene.

New code of the mod can need new stand-ins. The daily check builds the library with the branch `develop` of the mod and fails when this happens.

## Release

1. Set the revision of the mod in `config.json` and the version in `package.json`.
2. Push a tag with this version, such as `v1.2.0`. The workflow builds, tests and publishes it, and moves the tag `v1`.
3. Set the new version in the website.

Raise the first number only if packs that were all right before would fail the check.
