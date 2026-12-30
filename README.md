# Pack Studio for RimFactory Evolved

> [!WARNING]
> This is a test version. Pack Studio is still being tested, and you may run into bugs. [Tell us about them](https://github.com/umanamente/rfe-pack-studio/issues).

Draw your own look for the machines of [RimFactory Evolved](https://github.com/umanamente/rimfactory-evolved) and watch them work, without starting RimWorld.

![The smart recycler at work in Pack Studio, with the layers of its look](docs/studio.jpg)

**[Download Pack Studio](https://github.com/umanamente/rfe-pack-studio/releases/latest)** for Windows, unpack `PackStudio.zip` outside your pack and open `Start.cmd`. It opens in your browser, and your files stay on your computer until you publish them.

## Make a pack

<table>
<tr><td width="50%"><img src="docs/wizard.jpg" alt="The list of machines for a new pack"><br><b>1. Choose the machines.</b> They start with the pictures of <a href="https://github.com/umanamente/rfe-classic-look">Classic Look</a>, and you change them.</td>
<td width="50%"><img src="docs/pictures.jpg" alt="The pictures of the adaptive assembler"><br><b>2. Change the pictures.</b> Drop a file on a card or save it from any program. The machine shows it after a second.</td></tr>
<tr><td><img src="docs/studio.jpg" alt="The layers of the smart recycler"><br><b>3. Add moving layers.</b> Wheels turn, bars fill and texts count with the progress of the machine, without a shader.</td>
<td><img src="docs/publish.jpg" alt="The steps to publish a pack"><br><b>4. Add an icon and publish.</b> The program helps with Git and GitHub, and GitHub checks the pack after every change.</td></tr>
</table>

If a file has a mistake, the program explains it below the machine. The [guide](https://github.com/umanamente/rimfactory-evolved/blob/develop/RetexturePacks/Guide.md) describes every file of a pack.

Drills, belts, storage units and wagons are not shown yet. A pack can still change them.

## Check a pack on GitHub

A pack can check itself after every push. New packs and the [template](https://github.com/umanamente/rfe-pack-template) have this step already:

```yaml
- uses: umanamente/rfe-pack-studio@v1
  with: { pack: Mod }
```

## More

- [Report a problem](https://github.com/umanamente/rfe-pack-studio/issues)
- [Build the program or use its library](docs/development.md)

## License

[MIT](LICENSE) for this repository and `library.tgz`.

`PackStudio.zip` also contains parts of RimFactory Evolved: compiled code, shaders and pictures. They stay under the [license of the mod](https://github.com/umanamente/rimfactory-evolved/blob/develop/LICENSE). You may use the pictures and shaders in free packs for the mod, but not in other projects. Sections 2.1 and 2.2 list the conditions.
