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

$DistroName = "Ubuntu-26.04"

$ColorInfo = "Cyan"
$ColorSuccess = "Green"
$ColorWarning = "Yellow"
$ColorError = "Red"

$ErrorActionPreference = "Stop"

# Force UTF-8 output from wsl.exe instead of UTF-16LE
$env:WSL_UTF8 = "1"

$script:WslRebootRequired = $false

function Install-WslDistro {
    param(
        [Parameter(Mandatory = $true)]
        [string]$Name
    )

    wsl --install -d $Name --web-download
    if ($LASTEXITCODE -eq 3010) {
        $script:WslRebootRequired = $true
        return
    }
    if ($LASTEXITCODE -ne 0) {
        Write-Host "Direct web download failed (exit code $LASTEXITCODE), falling back to default wsl --install..." -ForegroundColor $ColorWarning
        wsl --install -d $Name
        if ($LASTEXITCODE -eq 3010) {
            $script:WslRebootRequired = $true
            return
        }
        if ($LASTEXITCODE -ne 0) {
            Write-Host "Error: Installation of $Name failed (exit code $LASTEXITCODE)." -ForegroundColor $ColorError
            exit 1
        }
    }
}

# Ensure execution on Windows with Administrator privileges
if ($env:OS -ne "Windows_NT") {
    Write-Host "Error: This script is intended for Windows hosts only. Run ./scripts/setup.sh on macOS or Linux." -ForegroundColor $ColorError
    exit 1
}

$currentPrincipal = New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
if (-not $currentPrincipal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    Write-Host "Error: Please run this script in PowerShell as Administrator." -ForegroundColor $ColorError
    exit 1
}

Write-Host "Starting Windows host setup for Pharos (WSL2 + $DistroName)...`n" -ForegroundColor $ColorInfo

# Warn if Docker Desktop is running (not needed with native Docker Engine in WSL2)
if (Get-Process "Docker Desktop" -ErrorAction SilentlyContinue) {
    Write-Host "Warning: Docker Desktop is running. Pharos uses native Docker Engine inside WSL2; you can close/uninstall Docker Desktop to save 1.5-2.5 GB of RAM.`n" -ForegroundColor $ColorWarning
}

# 1. Configure global WSL2 resource limits (.wslconfig)
$totalRamGB = [math]::Round((Get-CimInstance Win32_ComputerSystem).TotalPhysicalMemory / 1GB)
$wslConfigPath = Join-Path $env:USERPROFILE ".wslconfig"
if (-not (Test-Path $wslConfigPath)) {
    # Scale RAM cap sensibly (WSL2 allocates dynamically): keep 4GB minimum to avoid OOM with Supabase + Playwright
    $memCap = if ($totalRamGB -le 8) {
        "4GB"
    } elseif ($totalRamGB -le 16) {
        "6GB"
    } else {
        "8GB"
    }
    $cpuCap = if ($totalRamGB -le 8) { "2" } else { "4" }

    Write-Host "Creating $wslConfigPath (memory=$memCap, processors=$cpuCap)..." -ForegroundColor $ColorInfo
    $wslConfigContent = @"
[wsl2]
# Hard cap on RAM and CPU cores allocated to the Linux VM
memory=$memCap
processors=$cpuCap
swap=2GB
localhostForwarding=true
"@
    Set-Content -Path $wslConfigPath -Value $wslConfigContent -Encoding ASCII
    Write-Host "[OK] .wslconfig created.`n" -ForegroundColor $ColorSuccess
    if ($totalRamGB -le 8) {
        Write-Host "Tip (8GB host): Use 'supabase start --exclude studio,logflare,vector' to keep RAM usage low.`n" -ForegroundColor $ColorWarning
    }
} else {
    Write-Host "[OK] $wslConfigPath already exists (left unchanged).`n" -ForegroundColor $ColorSuccess
}

# 2. Install VS Code WSL extension if VS Code is available
if (Get-Command code -ErrorAction SilentlyContinue) {
    Write-Host "Installing VS Code WSL extension..." -ForegroundColor $ColorInfo
    code --install-extension ms-vscode-remote.remote-wsl --force | Out-Null
    if ($LASTEXITCODE -eq 0) {
        Write-Host "[OK] VS Code WSL extension installed.`n" -ForegroundColor $ColorSuccess
    } else {
        Write-Host "Warning: Failed to install VS Code WSL extension (exit code $LASTEXITCODE). You can install 'ms-vscode-remote.remote-wsl' manually later.`n" -ForegroundColor $ColorWarning
    }
}

# 3. Check WSL2 kernel status and whether the target Ubuntu LTS distro is installed
$wslInstalled = $false
$distroInstalled = $false

try {
    $null = wsl --status 2>$null
    if ($LASTEXITCODE -eq 0) {
        $wslInstalled = $true
    }
} catch {
    $wslInstalled = $false
}

if ($wslInstalled) {
    try {
        $rawList = wsl --list --quiet 2>$null
        if ($LASTEXITCODE -eq 0 -and $rawList) {
            $listText = (($rawList -join "`n") -replace "`0", "")
            $distros = $listText -split "`r?`n" | ForEach-Object { $_.Trim() } | Where-Object { $_ -ne "" }
            if ($distros -contains $DistroName) {
                $distroInstalled = $true
            }
        }
    } catch {
        $distroInstalled = $false
    }
}

# 4. Enable WSL2 (if needed) and install the specific Ubuntu LTS distro
if (-not $wslInstalled) {
    Write-Host "WSL2 is not enabled yet. Enabling WSL2 and installing $DistroName..." -ForegroundColor $ColorWarning
    Install-WslDistro -Name $DistroName
    Write-Host "`n========================================================" -ForegroundColor $ColorWarning
    Write-Host "WSL2 features enabled." -ForegroundColor $ColorWarning
    Write-Host "1. REBOOT Windows now (required to activate WSL2 virtualization)." -ForegroundColor White
    Write-Host "2. After reboot, re-run .\scripts\setup.ps1 to install $DistroName and configure the environment." -ForegroundColor White
    Write-Host "========================================================" -ForegroundColor $ColorWarning
    exit 0
}

if (-not $distroInstalled) {
    Write-Host "Updating WSL to refresh kernel and online distribution catalog..." -ForegroundColor $ColorInfo
    wsl --update
    if ($LASTEXITCODE -ne 0) {
        Write-Host "Warning: 'wsl --update' returned exit code $LASTEXITCODE. Continuing with current WSL version..." -ForegroundColor $ColorWarning
    }

    # Ensure new distros install directly as WSL2 to avoid a slow WSL1 -> WSL2 conversion
    wsl --set-default-version 2 2>$null

    # Verify target distro exists in the online WSL catalog before attempting installation
    $rawOnline = wsl --list --online 2>$null
    if ($LASTEXITCODE -eq 0 -and $rawOnline) {
        $onlineText = (($rawOnline -join "`n") -replace "`0", "")
        $onlineLines = $onlineText -split "`r?`n"
        $pattern = "^\s*" + [regex]::Escape($DistroName) + "(\s|$)"
        $distroAvailable = $onlineLines | Where-Object { $_ -match $pattern }
        if (-not $distroAvailable) {
            Write-Host "Error: Distribution '$DistroName' was not found in 'wsl --list --online'. Update Windows/WSL or verify the distro name in setup.ps1." -ForegroundColor $ColorError
            exit 1
        }
    }

    Write-Host "WSL2 is active, but $DistroName is not installed. Installing $DistroName..." -ForegroundColor $ColorWarning
    Install-WslDistro -Name $DistroName

    if ($script:WslRebootRequired) {
        Write-Host "`n========================================================" -ForegroundColor $ColorWarning
        Write-Host "A Windows reboot is required to complete $DistroName installation." -ForegroundColor $ColorWarning
        Write-Host "1. REBOOT Windows now." -ForegroundColor White
        Write-Host "2. After reboot, re-run .\scripts\setup.ps1 to complete the setup." -ForegroundColor White
        Write-Host "========================================================" -ForegroundColor $ColorWarning
        exit 0
    }

    wsl --set-default $DistroName 2>$null
    wsl --set-version $DistroName 2 2>$null
}

Write-Host "[OK] WSL2 with $DistroName detected." -ForegroundColor $ColorSuccess

# 5. Verify the Ubuntu LTS distro has a non-root default user
$wslUser = ""
try {
    $whoamiOut = wsl -d $DistroName -- whoami 2>$null
    if ($LASTEXITCODE -eq 0 -and $whoamiOut) {
        $lastLine = ($whoamiOut | Where-Object { -not [string]::IsNullOrWhiteSpace($_) } | Select-Object -Last 1)
        if ($lastLine) {
            $wslUser = ($lastLine -replace "`0", "").Trim()
        }
    }
} catch {
    $wslUser = ""
}

if ([string]::IsNullOrWhiteSpace($wslUser) -or $wslUser -eq "root") {
    Write-Host "`n========================================================" -ForegroundColor $ColorWarning
    Write-Host "$DistroName is installed, but first-time Linux user setup is not complete yet." -ForegroundColor $ColorWarning
    Write-Host "1. Open '$DistroName' from the Start menu and create your Linux username/password." -ForegroundColor White
    Write-Host "2. Then re-run .\scripts\setup.ps1 to automatically configure Docker Engine and the Pharos toolchain." -ForegroundColor White
    Write-Host "========================================================" -ForegroundColor $ColorWarning
    exit 0
}

# 6. Automatically run setup.sh inside the Ubuntu LTS distro
$setupShWindows = Join-Path $PSScriptRoot "setup.sh"
if (-not (Test-Path $setupShWindows)) {
    Write-Host "Error: Could not find $setupShWindows." -ForegroundColor $ColorError
    exit 1
}

Write-Host "Launching Pharos environment setup inside WSL2 ($DistroName, user: $wslUser)...`n" -ForegroundColor $ColorInfo

$setupShWslRaw = wsl -d $DistroName -- wslpath -a ($setupShWindows -replace "\\", "/")
if ($LASTEXITCODE -ne 0 -or -not $setupShWslRaw) {
    Write-Host "Error: Could not convert '$setupShWindows' to a WSL path." -ForegroundColor $ColorError
    exit 1
}
$setupShWsl = (($setupShWslRaw -join "`n") -replace "`0", "").Trim()

$tmpScriptRaw = wsl -d $DistroName -- mktemp /tmp/pharos_setup.XXXXXX.sh
if ($LASTEXITCODE -ne 0 -or -not $tmpScriptRaw) {
    Write-Host "Error: Could not create temporary script inside $DistroName." -ForegroundColor $ColorError
    exit 1
}
$tmpScript = (($tmpScriptRaw -join "`n") -replace "`0", "").Trim()

$setupExitCode = 1
try {
    wsl -d $DistroName -- cp -- $setupShWsl $tmpScript
    if ($LASTEXITCODE -ne 0) {
        throw "Failed to copy setup.sh into $DistroName (exit code $LASTEXITCODE)."
    }

    wsl -d $DistroName -- sed -i 's/\r$//' $tmpScript
    if ($LASTEXITCODE -ne 0) {
        throw "Failed to normalize line endings on $tmpScript (exit code $LASTEXITCODE)."
    }

    wsl -d $DistroName -- chmod +x $tmpScript
    if ($LASTEXITCODE -ne 0) {
        throw "Failed to mark $tmpScript executable (exit code $LASTEXITCODE)."
    }

    wsl -d $DistroName -- bash $tmpScript --env-only
    $setupExitCode = $LASTEXITCODE
} catch {
    Write-Host "`nError: $($_.Exception.Message)" -ForegroundColor $ColorError
    exit 1
} finally {
    wsl -d $DistroName -- rm -f $tmpScript 2>$null
}

if ($setupExitCode -ne 0) {
    Write-Host "`nWSL2 environment setup exited with code $setupExitCode." -ForegroundColor $ColorError
    exit $setupExitCode
}

Write-Host "`n========================================================" -ForegroundColor $ColorSuccess
Write-Host "WSL2 $DistroName environment is configured!" -ForegroundColor $ColorSuccess
Write-Host "Next steps inside ${DistroName}:" -ForegroundColor White
Write-Host "  1. Run in PowerShell to activate systemd:  wsl --shutdown" -ForegroundColor $ColorWarning
Write-Host "  2. Open $DistroName and clone the repository in your Linux home (NOT /mnt/c):" -ForegroundColor White
Write-Host "       mkdir -p ~/projects && cd ~/projects && git clone --recurse-submodules https://github.com/pharos-oss/pharos.git" -ForegroundColor $ColorInfo
Write-Host "  3. Inside the cloned repo, run ./scripts/setup.sh to install Git hooks, frontend dependencies, and Playwright (Chromium)." -ForegroundColor White
if ($totalRamGB -le 8) {
    Write-Host "  4. On 8GB hosts, prefer lightweight Supabase startup: supabase start --exclude studio,logflare,vector" -ForegroundColor $ColorWarning
}
Write-Host "========================================================" -ForegroundColor $ColorSuccess