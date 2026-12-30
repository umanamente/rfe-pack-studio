# Pack Studio for RimFactory Evolved

Shows the machines of [RimFactory Evolved](https://github.com/umanamente/rimfactory-evolved) at work in a browser, with the code and the shaders of the mod.

![Pack Studio with the Classic look: the list of machines, the basic assembler at work, and the layers of its Machine.xml](docs/pack-studio.png)

## For authors of retexture packs

1. Download `PackStudio.zip` from the [latest release](https://github.com/umanamente/rfe-pack-studio/releases/latest) and unpack it outside your pack.
2. Open `Start.cmd`, then create a new pack or open yours. The machines of a new pack start with the pictures of [Classic Look](https://github.com/umanamente/rfe-classic-look), and you change them. The program needs Windows and a browser.
3. Save a picture, a shader or a `Machine.xml` with any program. The machine shows it after a second, and a mistake is explained below the machine.
4. Select **Add an icon** and choose any picture. Every pack needs an icon, the game and the website show it. The program saves it as `About/ModIcon.png`, 128 × 128 pixels.
5. Press **Publish** when the pack is ready. The program helps to install Git, to get an account on GitHub and to send the pack there.

The [guide](https://github.com/umanamente/rimfactory-evolved/blob/main/RetexturePacks/Guide.md) explains the files of a pack. Drills, belts, storage units and wagons are not shown yet.

A pack on GitHub can check itself after every push. The [template](https://github.com/umanamente/rfe-pack-template) has this step already:

```yaml
- uses: umanamente/rfe-pack-studio@v1
  with: { pack: Mod }
```

## For developers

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

The build needs Node.js 22, the .NET 10 SDK a clone of the mod in `../RimFactoryEvolved`, or its path in `MOD_PATH`, a clone of the [template](https://github.com/umanamente/rfe-pack-template) in `../rfe-pack-template`, or its path in `TEMPLATE_PATH`, and a clone of [Classic Look](https://github.com/umanamente/rfe-classic-look) in `../rfe-classic-look`, or its path in `CLASSIC_PATH`. New packs get their files for GitHub from the template, and their machines from Classic Look. It takes the revision from `config.json`, or from `MOD_REVISION`. `MOD_SOURCE` names a folder with sources that are taken as they are.

The [website](https://github.com/umanamente/rfe) uses the library from the file `library.tgz` of a release and adds its own scenes. A project gives the library a folder with C# scenes, and its class `Web.Scenes` opens a scene by name.

`library/build/pack.mjs` puts a retexture pack into one file, and `pack(address)` of the player shows it on the machines of any scene. The website offers approved packs in its demos this way.

New code of the mod can need new stand-ins. The daily check builds the library with the branch `develop` of the mod and fails when this happens.

### Release

1. Set the revision of the mod in `config.json` and the version in `package.json`.
2. Push a tag with this version, such as `v1.2.0`. The workflow builds, tests and publishes it, and moves the tag `v1`.
3. Set the new version in the website.

Raise the first number only if packs that were all right before would fail the check.

## License

[MIT](LICENSE). It covers everything in this repository and `library.tgz`.

`PackStudio.zip` also contains parts of the mod: its compiled code in `RimFactory.Web.*.wasm`, its shaders, and its pictures in `live/textures`. The machines need them to work, and the program shows a picture of the mod where a pack has none. They stay under the [license of the mod](https://github.com/umanamente/rimfactory-evolved/blob/main/LICENSE). You may use the pictures and shaders in retexture packs for the mod, and publish your own version of this program if it is free and only for such packs. Other uses are not allowed. Sections 2.1 and 2.2 list the conditions.
