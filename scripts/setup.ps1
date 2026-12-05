<#
=====================================
scripts/setup.ps1
Made By: Gianmarco Raimondi
Windows Host Bootstrap for Pharos (Headless WSL2 + Specific Ubuntu LTS, no Docker Desktop)
- Runs on Windows only.
- Enables WSL2 and installs a pinned Ubuntu LTS release via direct web download.
- Configures .wslconfig RAM/CPU caps.
- Automatically runs scripts/setup.sh inside the Ubuntu LTS distro once initialized.
Run in PowerShell as Administrator.
=====================================
#>

$ErrorActionPreference = "Stop"

# Force UTF-8 output from wsl.exe instead of UTF-16LE
$env:WSL_UTF8 = "1"

$script:DistroName = "Ubuntu-26.04"
$script:ColorInfo = "Cyan"
$script:ColorSuccess = "Green"
$script:ColorWarning = "Yellow"
$script:ColorError = "Red"
$script:WslRebootRequired = $false

function ConvertFrom-WslOutput {
    param([object[]]$RawOutput)

    if (-not $RawOutput) { return "" }
    return (($RawOutput -join "`n") -replace "`0", "").Trim()
}

function Write-RebootNotice {
    param(
        [Parameter(Mandatory = $true)][string]$Header,
        [Parameter(Mandatory = $true)][string]$Step1,
        [Parameter(Mandatory = $true)][string]$Step2
    )

    Write-Host "`n========================================================" -ForegroundColor $script:ColorWarning
    Write-Host $Header -ForegroundColor $script:ColorWarning
    Write-Host "1. $Step1" -ForegroundColor White
    Write-Host "2. $Step2" -ForegroundColor White
    Write-Host "========================================================" -ForegroundColor $script:ColorWarning
}

function Confirm-WindowsAdministrator {
    if ($env:OS -ne "Windows_NT") {
        Write-Host "Error: This script is intended for Windows hosts only. Run ./scripts/setup.sh on macOS or Linux." -ForegroundColor $script:ColorError
        exit 1
    }

    $currentPrincipal = New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
    if (-not $currentPrincipal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
        Write-Host "Error: Please run this script in PowerShell as Administrator." -ForegroundColor $script:ColorError
        exit 1
    }
}

function Write-DockerDesktopWarning {
    if (Get-Process "Docker Desktop" -ErrorAction SilentlyContinue) {
        Write-Host "Warning: Docker Desktop is running. Pharos uses native Docker Engine inside WSL2; you can close/uninstall Docker Desktop to save 1.5-2.5 GB of RAM.`n" -ForegroundColor $script:ColorWarning
    }
}

function Get-HostTotalRamGB {
    return [int][math]::Round((Get-CimInstance Win32_ComputerSystem).TotalPhysicalMemory / 1GB)
}

function Get-WslResourceLimits {
    param([Parameter(Mandatory = $true)][int]$TotalRamGB)

    # Scale RAM cap sensibly (WSL2 allocates dynamically): keep 4GB minimum to avoid OOM with Supabase + Playwright
    if ($TotalRamGB -le 8) {
        return @{ Memory = "4GB"; Processors = "2" }
    }
    if ($TotalRamGB -le 16) {
        return @{ Memory = "6GB"; Processors = "4" }
    }
    return @{ Memory = "8GB"; Processors = "4" }
}

function Initialize-WslConfig {
    param([Parameter(Mandatory = $true)][int]$TotalRamGB)

    $wslConfigPath = Join-Path $env:USERPROFILE ".wslconfig"
    if (Test-Path $wslConfigPath) {
        Write-Host "[OK] $wslConfigPath already exists (left unchanged).`n" -ForegroundColor $script:ColorSuccess
        return
    }

    $limits = Get-WslResourceLimits -TotalRamGB $TotalRamGB
    Write-Host "Creating $wslConfigPath (memory=$($limits.Memory), processors=$($limits.Processors))..." -ForegroundColor $script:ColorInfo

    $wslConfigContent = @"
[wsl2]
# Hard cap on RAM and CPU cores allocated to the Linux VM
memory=$($limits.Memory)
processors=$($limits.Processors)
swap=2GB
localhostForwarding=true
"@
    Set-Content -Path $wslConfigPath -Value $wslConfigContent -Encoding ASCII
    Write-Host "[OK] .wslconfig created.`n" -ForegroundColor $script:ColorSuccess

    if ($TotalRamGB -le 8) {
        Write-Host "Tip (8GB host): Use 'supabase start --exclude studio,logflare,vector' to keep RAM usage low.`n" -ForegroundColor $script:ColorWarning
    }
}

function Install-VsCodeWslExtension {
    if (-not (Get-Command code -ErrorAction SilentlyContinue)) { return }

    Write-Host "Installing VS Code WSL extension..." -ForegroundColor $script:ColorInfo
    code --install-extension ms-vscode-remote.remote-wsl --force | Out-Null
    if ($LASTEXITCODE -eq 0) {
        Write-Host "[OK] VS Code WSL extension installed.`n" -ForegroundColor $script:ColorSuccess
    } else {
        Write-Host "Warning: Failed to install VS Code WSL extension (exit code $LASTEXITCODE). You can install 'ms-vscode-remote.remote-wsl' manually later.`n" -ForegroundColor $script:ColorWarning
    }
}

function Invoke-WslInstallCommand {
    param(
        [Parameter(Mandatory = $true)][string]$Name,
        [switch]$WebDownload
    )

    if ($WebDownload) {
        wsl --install -d $Name --web-download
    } else {
        wsl --install -d $Name
    }

    if ($LASTEXITCODE -eq 3010) {
        $script:WslRebootRequired = $true
        return 0
    }
    return $LASTEXITCODE
}

function Install-WslDistro {
    param([Parameter(Mandatory = $true)][string]$Name)

    $exitCode = Invoke-WslInstallCommand -Name $Name -WebDownload
    if ($exitCode -eq 0) { return }

    Write-Host "Direct web download failed (exit code $exitCode), falling back to default wsl --install..." -ForegroundColor $script:ColorWarning
    $fallbackCode = Invoke-WslInstallCommand -Name $Name
    if ($fallbackCode -ne 0) {
        Write-Host "Error: Installation of $Name failed (exit code $fallbackCode)." -ForegroundColor $script:ColorError
        exit 1
    }
}

function Test-WslInstalled {
    try {
        $null = wsl --status 2>$null
        return ($LASTEXITCODE -eq 0)
    } catch {
        return $false
    }
}

function Test-WslDistroInstalled {
    param([Parameter(Mandatory = $true)][string]$Name)

    try {
        $rawList = wsl --list --quiet 2>$null
        if ($LASTEXITCODE -ne 0) { return $false }

        $listText = ConvertFrom-WslOutput -RawOutput $rawList
        if ([string]::IsNullOrWhiteSpace($listText)) { return $false }

        $distros = $listText -split "`r?`n" | ForEach-Object { $_.Trim() }
        return ($distros -contains $Name)
    } catch {
        return $false
    }
}

function Confirm-DistroAvailableOnline {
    param([Parameter(Mandatory = $true)][string]$Name)

    $rawOnline = wsl --list --online 2>$null
    if ($LASTEXITCODE -ne 0) { return }

    $onlineText = ConvertFrom-WslOutput -RawOutput $rawOnline
    if ([string]::IsNullOrWhiteSpace($onlineText)) { return }

    $pattern = "^\s*" + [regex]::Escape($Name) + "(\s|$)"
    $distroAvailable = ($onlineText -split "`r?`n") | Where-Object { $_ -match $pattern }
    if (-not $distroAvailable) {
        Write-Host "Error: Distribution '$Name' was not found in 'wsl --list --online'. Update Windows/WSL or verify the distro name in setup.ps1." -ForegroundColor $script:ColorError
        exit 1
    }
}

function Install-MissingWslDistro {
    param([Parameter(Mandatory = $true)][string]$Name)

    Write-Host "Updating WSL to refresh kernel and online distribution catalog..." -ForegroundColor $script:ColorInfo
    wsl --update
    if ($LASTEXITCODE -ne 0) {
        Write-Host "Warning: 'wsl --update' returned exit code $LASTEXITCODE. Continuing with current WSL version..." -ForegroundColor $script:ColorWarning
    }

    # Ensure new distros install directly as WSL2 to avoid a slow WSL1 -> WSL2 conversion
    wsl --set-default-version 2 2>$null
    Confirm-DistroAvailableOnline -Name $Name

    Write-Host "WSL2 is active, but $Name is not installed. Installing $Name..." -ForegroundColor $script:ColorWarning
    Install-WslDistro -Name $Name

    if ($script:WslRebootRequired) {
        Write-RebootNotice `
            -Header "A Windows reboot is required to complete $Name installation." `
            -Step1 "REBOOT Windows now." `
            -Step2 "After reboot, re-run .\scripts\setup.ps1 to complete the setup."
        exit 0
    }

    wsl --set-default $Name 2>$null
    wsl --set-version $Name 2 2>$null
}

function Initialize-WslEnvironment {
    param([Parameter(Mandatory = $true)][string]$Name)

    if (-not (Test-WslInstalled)) {
        Write-Host "WSL2 is not enabled yet. Enabling WSL2 and installing $Name..." -ForegroundColor $script:ColorWarning
        Install-WslDistro -Name $Name
        Write-RebootNotice `
            -Header "WSL2 features enabled." `
            -Step1 "REBOOT Windows now (required to activate WSL2 virtualization)." `
            -Step2 "After reboot, re-run .\scripts\setup.ps1 to install $Name and configure the environment."
        exit 0
    }

    if (-not (Test-WslDistroInstalled -Name $Name)) {
        Install-MissingWslDistro -Name $Name
    }

    Write-Host "[OK] WSL2 with $Name detected." -ForegroundColor $script:ColorSuccess
}

function Get-WslDefaultUser {
    param([Parameter(Mandatory = $true)][string]$Name)

    try {
        $whoamiOut = wsl -d $Name -- whoami 2>$null
        if ($LASTEXITCODE -ne 0) { return "" }

        $cleanText = ConvertFrom-WslOutput -RawOutput $whoamiOut
        $lastLine = ($cleanText -split "`r?`n" | Where-Object { -not [string]::IsNullOrWhiteSpace($_) } | Select-Object -Last 1)
        if ([string]::IsNullOrWhiteSpace($lastLine)) { return "" }
        return $lastLine.Trim()
    } catch {
        return ""
    }
}

function Confirm-WslDefaultUser {
    param([Parameter(Mandatory = $true)][string]$Name)

    $wslUser = Get-WslDefaultUser -Name $Name
    if ([string]::IsNullOrWhiteSpace($wslUser) -or $wslUser -eq "root") {
        Write-RebootNotice `
            -Header "$Name is installed, but first-time Linux user setup is not complete yet." `
            -Step1 "Open '$Name' from the Start menu and create your Linux username/password." `
            -Step2 "Then re-run .\scripts\setup.ps1 to automatically configure Docker Engine and the Pharos toolchain."
        exit 0
    }

    return $wslUser
}

function ConvertTo-WslPath {
    param(
        [Parameter(Mandatory = $true)][string]$Name,
        [Parameter(Mandatory = $true)][string]$WindowsPath
    )

    $raw = wsl -d $Name -- wslpath -a ($WindowsPath -replace "\\", "/")
    $exitCode = $LASTEXITCODE
    $wslPath = ConvertFrom-WslOutput -RawOutput $raw
    if ($exitCode -ne 0 -or [string]::IsNullOrWhiteSpace($wslPath)) {
        Write-Host "Error: Could not convert '$WindowsPath' to a WSL path." -ForegroundColor $script:ColorError
        exit 1
    }
    return $wslPath
}

function New-WslTempScript {
    param([Parameter(Mandatory = $true)][string]$Name)

    $raw = wsl -d $Name -- mktemp /tmp/pharos_setup.XXXXXX.sh
    $exitCode = $LASTEXITCODE
    $tmpScript = ConvertFrom-WslOutput -RawOutput $raw
    if ($exitCode -ne 0 -or [string]::IsNullOrWhiteSpace($tmpScript)) {
        Write-Host "Error: Could not create temporary script inside $Name." -ForegroundColor $script:ColorError
        exit 1
    }
    return $tmpScript
}

function Initialize-WslTempScript {
    param(
        [Parameter(Mandatory = $true)][string]$Name,
        [Parameter(Mandatory = $true)][string]$SourcePath,
        [Parameter(Mandatory = $true)][string]$TempPath
    )

    wsl -d $Name -- cp -- $SourcePath $TempPath
    if ($LASTEXITCODE -ne 0) {
        throw "Failed to copy setup.sh into $Name (exit code $LASTEXITCODE)."
    }

    wsl -d $Name -- sed -i 's/\r$//' $TempPath
    if ($LASTEXITCODE -ne 0) {
        throw "Failed to normalize line endings on $TempPath (exit code $LASTEXITCODE)."
    }

    wsl -d $Name -- chmod +x $TempPath
    if ($LASTEXITCODE -ne 0) {
        throw "Failed to mark $TempPath executable (exit code $LASTEXITCODE)."
    }
}

function Invoke-WslSetupScript {
    param(
        [Parameter(Mandatory = $true)][string]$Name,
        [Parameter(Mandatory = $true)][string]$WslUser
    )

    $setupShWindows = Join-Path $PSScriptRoot "setup.sh"
    if (-not (Test-Path $setupShWindows)) {
        Write-Host "Error: Could not find $setupShWindows." -ForegroundColor $script:ColorError
        exit 1
    }

    Write-Host "Launching Pharos environment setup inside WSL2 ($Name, user: $WslUser)...`n" -ForegroundColor $script:ColorInfo
    $setupShWsl = ConvertTo-WslPath -Name $Name -WindowsPath $setupShWindows
    $tmpScript = New-WslTempScript -Name $Name

    $setupExitCode = 1
    try {
        Initialize-WslTempScript -Name $Name -SourcePath $setupShWsl -TempPath $tmpScript
        wsl -d $Name -- bash $tmpScript --env-only
        $setupExitCode = $LASTEXITCODE
    } catch {
        Write-Host "`nError: $($_.Exception.Message)" -ForegroundColor $script:ColorError
        exit 1
    } finally {
        wsl -d $Name -- rm -f $tmpScript 2>$null
    }

    if ($setupExitCode -ne 0) {
        Write-Host "`nWSL2 environment setup exited with code $setupExitCode." -ForegroundColor $script:ColorError
        exit $setupExitCode
    }
}

function Write-CompletionSummary {
    param(
        [Parameter(Mandatory = $true)][string]$Name,
        [Parameter(Mandatory = $true)][int]$TotalRamGB
    )

    Write-Host "`n========================================================" -ForegroundColor $script:ColorSuccess
    Write-Host "WSL2 $Name environment is configured!" -ForegroundColor $script:ColorSuccess
    Write-Host "Next steps inside ${Name}:" -ForegroundColor White
    Write-Host "  1. Run in PowerShell to activate systemd:  wsl --shutdown" -ForegroundColor $script:ColorWarning
    Write-Host "  2. Open $Name and clone the repository in your Linux home (NOT /mnt/c):" -ForegroundColor White
    Write-Host "       mkdir -p ~/projects && cd ~/projects && git clone --recurse-submodules https://github.com/pharos-oss/pharos.git" -ForegroundColor $script:ColorInfo
    Write-Host "  3. Inside the cloned repo, run ./scripts/setup.sh to install Git hooks, frontend dependencies, and Playwright (Chromium)." -ForegroundColor White
    if ($TotalRamGB -le 8) {
        Write-Host "  4. On 8GB hosts, prefer lightweight Supabase startup: supabase start --exclude studio,logflare,vector" -ForegroundColor $script:ColorWarning
    }
    Write-Host "========================================================" -ForegroundColor $script:ColorSuccess
}

function Invoke-PharosSetup {
    Confirm-WindowsAdministrator
    Write-Host "Starting Windows host setup for Pharos (WSL2 + $script:DistroName)...`n" -ForegroundColor $script:ColorInfo
    Write-DockerDesktopWarning

    $totalRamGB = Get-HostTotalRamGB
    Initialize-WslConfig -TotalRamGB $totalRamGB
    Install-VsCodeWslExtension
    Initialize-WslEnvironment -Name $script:DistroName

    $wslUser = Confirm-WslDefaultUser -Name $script:DistroName
    Invoke-WslSetupScript -Name $script:DistroName -WslUser $wslUser
    Write-CompletionSummary -Name $script:DistroName -TotalRamGB $totalRamGB
}

Invoke-PharosSetup