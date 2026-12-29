# Shows the Pack Studio in the browser and gives it one folder: the pack that its author chose.
# Only this computer can reach the page. Close the window to stop it.
param([string]$Pack, [switch]$Quiet)
$ErrorActionPreference = 'Stop'
$address = 'http://localhost:8177/'
$root = Join-Path $PSScriptRoot 'live'
# The file remembers the pack for the next start. A second start only changes it, and the open page follows.
$memory = Join-Path $PSScriptRoot 'pack.txt'
$types = @{ '.html' = 'text/html'; '.js' = 'text/javascript'; '.css' = 'text/css'; '.json' = 'application/json'; '.wasm' = 'application/wasm'; '.webp' = 'image/webp' }
$allowed = '.png', '.xml', '.glsl', '.rfefont'

function Remember([string]$folder) { [IO.File]::WriteAllText($memory, [IO.Path]::GetFullPath($folder).TrimEnd('\')) }
function Opened { if ([IO.File]::Exists($memory)) { [IO.File]::ReadAllText($memory).Trim() } else { '' } }
function Send($context, [int]$code, [byte[]]$data, [string]$type) {
    $context.Response.StatusCode = $code
    $context.Response.ContentType = $type
    $context.Response.ContentLength64 = $data.Length
    $context.Response.OutputStream.Write($data, 0, $data.Length)
}
function Say($context, [int]$code, [string]$text) { Send $context $code ([Text.Encoding]::UTF8.GetBytes($text)) 'text/plain; charset=utf-8' }
function Inside([string]$folder, [string]$path) {
    $file = [IO.Path]::GetFullPath((Join-Path $folder $path))
    if ($file.StartsWith($folder.TrimEnd('\') + '\', [StringComparison]::OrdinalIgnoreCase)) { $file }
}
function Choose {
    Add-Type -AssemblyName System.Windows.Forms
    $front = New-Object Windows.Forms.Form -Property @{ TopMost = $true }
    $dialog = New-Object Windows.Forms.FolderBrowserDialog -Property @{ Description = 'Choose the folder of your pack, the one with About, Defs and Skin.'; SelectedPath = (Opened); ShowNewFolderButton = $false }
    $chosen = $dialog.ShowDialog($front) -eq 'OK'
    if ($chosen) { Remember $dialog.SelectedPath }
    $front.Dispose()
    $chosen
}
function Serve-Pack($context, [string]$path) {
    $request = $context.Request
    if ($request.Headers['X-Pack-Studio'] -ne '1') { Say $context 403 'Only the Pack Studio can read the pack.'; return }
    if (-not $path -and $request.HttpMethod -eq 'POST') { Say $context 200 (ConvertTo-Json @{ chosen = (Choose) }); return }
    $folder = Opened
    if (-not $folder) { Say $context 404 'Open the folder of your pack first.'; return }
    $skin = Join-Path $folder 'Skin'
    if (-not [IO.Directory]::Exists($skin)) { Say $context 404 "The folder `"$folder`" holds no Skin folder. Open the folder of your pack, the one with About, Defs and Skin."; return }
    if (-not $path) {
        $files = @(foreach ($file in [IO.DirectoryInfo]::new($skin).EnumerateFiles('*', 'AllDirectories')) {
            if ($allowed -contains $file.Extension) { @{ path = $file.FullName.Substring($folder.Length + 1).Replace('\', '/'); size = $file.Length; time = ([DateTimeOffset]$file.LastWriteTimeUtc).ToUnixTimeMilliseconds() } }
        })
        Say $context 200 (ConvertTo-Json @{ path = $folder; name = [IO.Path]::GetFileName($folder); files = $files } -Compress -Depth 3)
        return
    }
    $file = if ($path -like 'Skin/*') { Inside $skin $path.Substring(5) }
    if (-not $file -or $allowed -notcontains [IO.Path]::GetExtension($file)) { Say $context 403 "$path is not a file of a pack."; return }
    switch ($request.HttpMethod) {
        'GET' { if ([IO.File]::Exists($file)) { Send $context 200 ([IO.File]::ReadAllBytes($file)) 'application/octet-stream' } else { Say $context 404 "There is no file $path." } }
        'PUT' {
            $data = New-Object IO.MemoryStream
            $request.InputStream.CopyTo($data)
            [void][IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($file))
            [IO.File]::WriteAllBytes($file, $data.ToArray())
            Say $context 200 ''
        }
        'DELETE' { [IO.File]::Delete($file); Say $context 200 '' }
        default { Say $context 405 '' }
    }
}

if ($Pack) {
    if (-not [IO.Directory]::Exists((Join-Path $Pack 'Skin'))) { Write-Host "`"$Pack`" is not the folder of a pack. It must hold About, Defs and Skin."; exit 1 }
    Remember $Pack
}
$listener = [Net.HttpListener]::new()
$listener.Prefixes.Add($address)
try { $listener.Start() } catch {
    # The studio already runs in another window. Its page shows the new pack.
    if (-not $Quiet) { Start-Process ($address + 'studio/') }
    exit 0
}
Write-Host "Pack Studio: ${address}studio/   Close this window to stop it."
if (-not $Quiet) { Start-Process ($address + 'studio/') }
while ($listener.IsListening) {
    $context = $listener.GetContext()
    try {
        $path = [Uri]::UnescapeDataString($context.Request.Url.AbsolutePath)
        if ($path -match '^/pack(?:/|$)') { Serve-Pack $context $path.Substring(5).TrimStart('/') }
        elseif ($path -eq '/') { $context.Response.Redirect($address + 'studio/') }
        else {
            if ($path.EndsWith('/')) { $path += 'index.html' }
            $file = Inside $root $path.TrimStart('/')
            if ($file -and [IO.File]::Exists($file)) {
                $type = $types[[IO.Path]::GetExtension($file)]
                Send $context 200 ([IO.File]::ReadAllBytes($file)) $(if ($type) { $type } else { 'application/octet-stream' })
            } else { Say $context 404 '' }
        }
    } catch { try { Say $context 500 $_.Exception.Message } catch { } } finally { try { $context.Response.Close() } catch { } }
}
