# Publishes a pack on GitHub with the Git of its author. Git asks for the sign-in itself, so the Pack Studio never sees a password.

function Find-Git {
    $found = Get-Command git -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($found) { return $found.Source }
    # A fresh installation is not in the PATH of this window yet.
    foreach ($key in 'HKLM:\SOFTWARE\GitForWindows', 'HKCU:\SOFTWARE\GitForWindows') {
        $place = (Get-ItemProperty $key -ErrorAction SilentlyContinue).InstallPath
        if ($place -and [IO.File]::Exists("$place\cmd\git.exe")) { return "$place\cmd\git.exe" }
    }
}
# The folder that goes to GitHub: the one around the pack if it was made for that, else the pack.
function Project {
    $pack = Setting 'pack'
    $around = if ($pack) { [IO.Path]::GetDirectoryName($pack) }
    if ($around -and ([IO.Path]::GetFileName($pack) -eq 'Mod') -and ((Test-Path "$around\.git") -or (Test-Path "$around\.github"))) { $around } else { $pack }
}
# Starts Git in the project. The output goes to a file, because a sign-in can take minutes.
function Start-Git([string[]]$words, [string]$log) {
    [void][IO.Directory]::CreateDirectory($settings)
    $line = ($words | ForEach-Object { '"' + ($_ -replace '"', "'") + '"' }) -join ' '
    $start = New-Object Diagnostics.ProcessStartInfo $env:ComSpec, "/d /s /c `"`"$(Find-Git)`" -C `"$(Project)`" $line > `"$log`" 2>&1`""
    $start.UseShellExecute = $false
    $start.CreateNoWindow = $true
    $start.EnvironmentVariables['GIT_TERMINAL_PROMPT'] = '0'
    [Diagnostics.Process]::Start($start)
}
function Git([string[]]$words, [switch]$Try) {
    $log = Join-Path $settings 'git.log'
    $run = Start-Git $words $log
    $run.WaitForExit()
    $said = [IO.File]::ReadAllText($log).Trim()
    if ($run.ExitCode -and -not $Try) { throw "Git: $said" }
    if (-not $run.ExitCode) { $said }
}

$push = $null
$pushLog = Join-Path $settings 'push.log'
function GitHub-State {
    $state = @{ git = [bool](Find-Git); account = Setting 'account'; pack = [string](Setting 'pack'); remote = ''; changes = 0; pushed = $false; checks = $false; busy = $false; problem = '' }
    if ($push) {
        if (-not $push.HasExited) { $state.busy = $true; return $state }
        if ($push.ExitCode) { $state.problem = [IO.File]::ReadAllText($pushLog).Trim() }
    }
    $project = Project
    $state.checks = [bool]($project -and (Test-Path "$project\.github\workflows"))
    if ($state.git -and $project -and (Test-Path "$project\.git")) {
        $state.remote = "$(Git 'config', 'remote.origin.url' -Try)"
        $state.changes = @((Git 'status', '--porcelain' -Try) -split "`n" | Where-Object { $_ }).Count
        $state.pushed = [bool](Git 'rev-parse', '--verify', '-q', '@{upstream}' -Try)
        if ($state.pushed) { $state.changes += [int](Git 'rev-list', '--count', '@{upstream}..HEAD' -Try) }
    }
    $state
}
function GitHub-Do($wanted) {
    switch ($wanted.do) {
        # A window of Windows shows the progress and asks for the permission.
        'install' {
            if (Get-Command winget -ErrorAction SilentlyContinue) { Start-Process $env:ComSpec '/c winget install --id Git.Git --exact --source winget || pause' }
            else { Start-Process 'https://git-scm.com/downloads/win' }
        }
        'account' { if ($wanted.account -notmatch '^[A-Za-z0-9-]{0,39}$') { throw 'This is not a name of a GitHub account.' }; Remember 'account' $wanted.account }
        # Public repositories answer without a sign-in.
        'exists' { return @{ exists = $null -ne (Git '-c', 'credential.helper=', 'ls-remote', (Address $wanted.repository) -Try) } }
        'publish' {
            $project = Project
            if (-not (Test-Path "$project\.git")) {
                [void](Git 'init')
                [void](Git 'symbolic-ref', 'HEAD', 'refs/heads/main')
                # The address of GitHub that hides the real one. It is only for this pack.
                [void](Git 'config', 'user.name', (Setting 'account'))
                [void](Git 'config', 'user.email', "$([long]$wanted.id)+$(Setting 'account')@users.noreply.github.com")
            }
            if (-not (Git 'config', 'remote.origin.url' -Try)) { [void](Git 'remote', 'add', 'origin', (Address $wanted.repository)) }
            [void](Git 'add', '--all')
            if (Git 'status', '--porcelain') { [void](Git 'commit', '-m', $wanted.message) }
            $script:push = Start-Git ('push', '--set-upstream', 'origin', 'HEAD') $pushLog
        }
    }
    GitHub-State
}
function Address([string]$repository) {
    if ($repository -notmatch '^[\w.-]{1,100}$') { throw 'This is not a name of a repository.' }
    "https://github.com/$(Setting 'account')/$repository.git"
}
