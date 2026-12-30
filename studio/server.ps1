# Shows the Pack Studio in the browser and gives it one folder: the pack that its author chose.
# Only this computer can reach the page. Close the window to stop it.
param([string]$Pack, [switch]$Quiet, [int]$Port = 8177)
$ErrorActionPreference = 'Stop'
$root = Join-Path $PSScriptRoot 'live'
$types = @{ '.html' = 'text/html'; '.js' = 'text/javascript'; '.css' = 'text/css'; '.json' = 'application/json'; '.wasm' = 'application/wasm'; '.webp' = 'image/webp' }
# The only file outside Skin that the page can change.
$icon = 'About/ModIcon.png'
$allowed = '.png', '.xml', '.glsl', '.rfefont'
. (Join-Path $PSScriptRoot 'packs.ps1')
. (Join-Path $PSScriptRoot 'github.ps1')

function Send($context, [int]$code, [byte[]]$data, [string]$type) {
    $context.Response.StatusCode = $code
    $context.Response.ContentType = $type
    $context.Response.ContentLength64 = $data.Length
    $context.Response.OutputStream.Write($data, 0, $data.Length)
}
function Say($context, [int]$code, [string]$text) { Send $context $code ([Text.Encoding]::UTF8.GetBytes($text)) 'text/plain; charset=utf-8' }
function Answer($context, $value) { Say $context 200 (ConvertTo-Json $value -Compress -Depth 4) }
function Body($context) { (New-Object IO.StreamReader($context.Request.InputStream, [Text.Encoding]::UTF8)).ReadToEnd() | ConvertFrom-Json }

function Serve-Pack($context, [string]$path) {
    $method = $context.Request.HttpMethod
    if (-not $path) {
        if ($method -eq 'GET') { Answer $context (Read-Pack); return }
        $wanted = (Body $context).path
        if (-not $wanted) { $wanted = Choose-Folder 'Choose the folder of your pack, the one with About, Defs and Skin' (Setting 'pack') }
        Answer $context @{ problem = "$(if ($wanted) { Open-Pack $wanted })"; chosen = [bool]$wanted }
        return
    }
    $folder = Setting 'pack'
    $file = if (-not $folder) { } elseif ($path -ceq $icon) { Join-Path $folder $icon } elseif ($path -like 'Skin/*') { Inside (Join-Path $folder 'Skin') $path.Substring(5) }
    $look = $path -match '^Skin/Machines/[\w-]+/$'
    if (-not $file -or -not ($look -or $allowed -contains [IO.Path]::GetExtension($file))) { Say $context 403 "$path is not a file of a pack."; return }
    switch ($method) {
        'GET' { if ([IO.File]::Exists($file)) { Send $context 200 ([IO.File]::ReadAllBytes($file)) 'application/octet-stream' } else { Say $context 404 "There is no file $path." } }
        'PUT' {
            if ($look) { Add-Look $folder ($path.Split('/')[2]) }
            else {
                [void][IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($file))
                $data = New-Object IO.MemoryStream
                $context.Request.InputStream.CopyTo($data)
                [IO.File]::WriteAllBytes($file, $data.ToArray())
            }
            Say $context 200 ''
        }
        'DELETE' { if ($look) { Recycle $file } else { [IO.File]::Delete($file) }; Say $context 200 '' }
        default { Say $context 405 '' }
    }
}
function Serve($context) {
    $request = $context.Request
    $path = [Uri]::UnescapeDataString($request.Url.AbsolutePath)
    if ($path -match '^/(pack|new|folder|places|show|github)(?:/|$)') {
        # Another website cannot send this header, so it cannot reach the pack.
        if ($request.Headers['X-Pack-Studio'] -ne '1') { Say $context 403 'Only the Pack Studio can read the pack.'; return }
        switch ($Matches[1]) {
            'pack' { Serve-Pack $context $path.Substring(5).TrimStart('/') }
            'new' { New-Pack (Body $context); Say $context 200 '' }
            'folder' { $ask = Body $context; Answer $context @{ path = "$(Choose-Folder 'Choose where to keep the pack' $ask.start)" } }
            'places' { Answer $context (Places) }
            'show' { Show-Folder (Body $context).look; Say $context 200 '' }
            'github' { Answer $context $(if ($request.HttpMethod -eq 'GET') { GitHub-State } else { GitHub-Do (Body $context) }) }
        }
    }
    elseif ($path -eq '/') { $context.Response.Redirect($address + 'studio/') }
    else {
        if ($path.EndsWith('/')) { $path += 'index.html' }
        $file = Inside $root $path.TrimStart('/')
        if ($file -and [IO.File]::Exists($file)) {
            $type = $types[[IO.Path]::GetExtension($file)]
            Send $context 200 ([IO.File]::ReadAllBytes($file)) $(if ($type) { $type } else { 'application/octet-stream' })
        } else { Say $context 404 '' }
    }
}

if ($Pack) {
    $problem = Open-Pack $Pack
    if ($problem) { Write-Host $problem; exit 1 }
}
# An older studio, or one that waits for an answer in a dialog, can hold the port. This one takes the next free port then.
for ($last = $Port + 20; ; $Port++) {
    $address = "http://localhost:$Port/"
    $listener = [Net.HttpListener]::new()
    $listener.Prefixes.Add($address)
    try { $listener.Start(); break } catch { if ($Port -eq $last) { throw } }
}
Write-Host "Pack Studio: ${address}studio/   Close this window to stop it."
if (-not $Quiet) { Start-Process ($address + 'studio/') }
while ($listener.IsListening) {
    $context = $listener.GetContext()
    try { Serve $context } catch { try { Say $context 500 $_.Exception.Message } catch { } } finally { try { $context.Response.Close() } catch { } }
}
