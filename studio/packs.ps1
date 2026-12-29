# The folders of packs: which one is open, how to choose one and how to make a new one.

# The settings lie outside the program, so a newer version of it opens the same pack.
$settings = Join-Path $env:LOCALAPPDATA 'RimFactory Pack Studio'
function Setting([string]$name) { $file = Join-Path $settings "$name.txt"; if ([IO.File]::Exists($file)) { [IO.File]::ReadAllText($file).Trim() } else { '' } }
function Remember([string]$name, [string]$value) { [void][IO.Directory]::CreateDirectory($settings); [IO.File]::WriteAllText((Join-Path $settings "$name.txt"), $value) }

function Inside([string]$folder, [string]$path) {
    $file = [IO.Path]::GetFullPath((Join-Path $folder $path))
    if ($file.StartsWith($folder.TrimEnd('\') + '\', [StringComparison]::OrdinalIgnoreCase)) { $file }
}
function Is-Pack([string]$folder) { [IO.File]::Exists((Join-Path $folder 'About\About.xml')) -or [IO.Directory]::Exists((Join-Path $folder 'Skin')) }

# Opens a pack and returns what is wrong, or nothing. The folder around the pack and the folders in it are fine too.
function Open-Pack([string]$folder) {
    $folder = [IO.Path]::GetFullPath($folder.Trim().Trim('"')).TrimEnd('\')
    foreach ($candidate in $folder, (Join-Path $folder 'Mod'), [IO.Path]::GetDirectoryName($folder)) {
        if ($candidate -and (Is-Pack $candidate)) { Remember 'pack' $candidate; return }
    }
    "The folder `"$folder`" is not a pack. Choose the folder with About, Defs and Skin."
}
function Read-Pack {
    $folder = Setting 'pack'
    if (-not $folder) { return @{ path = '' } }
    if (-not (Is-Pack $folder)) { return @{ path = ''; problem = "The last pack is no longer in `"$folder`"." } }
    $name = [IO.Path]::GetFileName($folder)
    try { $about = New-Object Xml.XmlDocument; $about.Load((Join-Path $folder 'About\About.xml')); $name = $about.DocumentElement.SelectSingleNode('name').InnerText } catch { }
    $skin = Join-Path $folder 'Skin'
    $machines = Join-Path $skin 'Machines'
    $files = @(if ([IO.Directory]::Exists($skin)) { foreach ($file in [IO.DirectoryInfo]::new($skin).EnumerateFiles('*', 'AllDirectories')) {
        if ($allowed -contains $file.Extension) { @{ path = $file.FullName.Substring($folder.Length + 1).Replace('\', '/'); size = $file.Length; time = ([DateTimeOffset]$file.LastWriteTimeUtc).ToUnixTimeMilliseconds() } }
    } })
    @{ path = $folder; name = $name; files = $files; looks = @(if ([IO.Directory]::Exists($machines)) { foreach ($look in [IO.DirectoryInfo]::new($machines).EnumerateDirectories()) { $look.Name } }) }
}

function Choose-Folder([string]$title, [string]$start) {
    Add-Type -AssemblyName System.Windows.Forms
    if (-not ('FolderDialog' -as [type])) { Add-Type -Path (Join-Path $PSScriptRoot 'dialog.cs') }
    # Windows opens the dialog behind the browser, because the browser has the focus. An invisible window on top of all others brings it to the front.
    $front = New-Object Windows.Forms.Form -Property @{ TopMost = $true; ShowInTaskbar = $false; Opacity = 0; StartPosition = 'CenterScreen' }
    $front.Show()
    $front.Activate()
    try { [FolderDialog]::Show($front.Handle, $title, $start) } finally { $front.Dispose() }
}
# The original pictures. A pack must not contain them, so they lie outside of it: in the project, or where the game keeps the samples of the packs it makes.
function Samples {
    $pack = Setting 'pack'
    $project = Project
    if ($project -ne $pack) { Join-Path $project 'Samples' }
    else { Join-Path $env:USERPROFILE "AppData\LocalLow\Ludeon Studios\RimWorld by Ludeon Studios\RimFactory Evolved\Retexture samples\$([IO.Path]::GetFileName($pack))" }
}
function Save-Sample([string]$path, [IO.Stream]$picture) {
    $file = Inside (Samples) $path
    if (-not $file -or [IO.Path]::GetExtension($file) -ne '.png') { throw "$path is not a sample." }
    [void][IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($file))
    $target = [IO.File]::Create($file)
    try { $picture.CopyTo($target) } finally { $target.Dispose() }
}
function Show-Folder([string]$look, [bool]$original) {
    $folder = Inside $(if ($original) { Samples } else { Join-Path (Setting 'pack') 'Skin\Machines' }) $look
    if ($folder) { [void][IO.Directory]::CreateDirectory($folder); Start-Process explorer.exe "`"$folder`"" }
}
function Recycle([string]$folder) {
    Add-Type -AssemblyName Microsoft.VisualBasic
    if ([IO.Directory]::Exists($folder)) { [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteDirectory($folder.TrimEnd('\'), 'OnlyErrorDialogs', 'SendToRecycleBin') }
}

# The folder Mods of the game, if Steam installed it.
function Game-Mods {
    try { $steam = (Get-ItemProperty 'HKCU:\Software\Valve\Steam').SteamPath; $libraries = [IO.File]::ReadAllText((Join-Path $steam 'steamapps\libraryfolders.vdf')) } catch { return '' }
    foreach ($found in [regex]::Matches($libraries, '"path"\s+"([^"]+)"')) {
        $mods = Join-Path $found.Groups[1].Value.Replace('\\', '\') 'steamapps\common\RimWorld\Mods'
        if ([IO.Directory]::Exists($mods)) { return $mods }
    }
    ''
}
function Places { @{ packs = Join-Path ([Environment]::GetFolderPath('MyDocuments')) 'RimFactory Packs'; game = [string](Game-Mods); account = Setting 'account' } }

# Makes the folder of a new pack: Mod is the pack itself, and the files around it are for GitHub. The mod's own code wrote About.xml and Pack.xml.
function New-Pack($wanted) {
    if ($wanted.folder -notmatch '^[A-Za-z0-9]+$' -or @($wanted.looks) -notmatch '^\w+$') { throw 'The name of the pack is not possible.' }
    $project = Join-Path ([IO.Path]::GetFullPath($wanted.place)) $wanted.folder
    if (Test-Path -LiteralPath $project) { throw "The folder `"$project`" exists. Choose another name or another place." }
    $mod = Join-Path $project 'Mod'
    $text = New-Object Text.UTF8Encoding($false)
    foreach ($name in 'About', 'Defs', 'Skin\Machines') { [void][IO.Directory]::CreateDirectory((Join-Path $mod $name)) }
    foreach ($look in $wanted.looks) { [void][IO.Directory]::CreateDirectory((Join-Path $mod "Skin\Machines\$look")) }
    [IO.File]::WriteAllText((Join-Path $mod 'About\About.xml'), $wanted.about, $text)
    [IO.File]::WriteAllText((Join-Path $mod 'Defs\Pack.xml'), $wanted.def, $text)
    Copy-Item (Join-Path $PSScriptRoot 'project\*') $project -Recurse -Force
    [IO.File]::WriteAllText((Join-Path $project 'README.md'), $wanted.readme, $text)
    # The game sees the pack in its own folder, but there is only one copy of the files.
    if ($wanted.inGame -and ($mods = Game-Mods) -and -not (Test-Path -LiteralPath (Join-Path $mods $wanted.folder))) {
        [void](New-Item -ItemType Junction -Path (Join-Path $mods $wanted.folder) -Target $mod)
    }
    Remember 'pack' $mod
}
