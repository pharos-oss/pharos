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

function Assert-WindowsAdmin {
    if ($env:OS -ne "Windows_NT") {
        Write-Error "This script is intended for Windows hosts only. Run ./scripts/setup.sh on macOS or Linux."
        exit 1
    }

    $currentPrincipal = New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
    if (-not $currentPrincipal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
        Write-Error "Please run this script in PowerShell as Administrator."
        exit 1
    }
}

function Test-DockerDesktopWarning {
    if (Get-Process "Docker Desktop" -ErrorAction SilentlyContinue) {
        Write-Host "Warning: Docker Desktop is running. Pharos uses native Docker Engine inside WSL2; you can close/uninstall Docker Desktop to save 1.5-2.5 GB of RAM.`n" -ForegroundColor $ColorWarning
    }
}

function Initialize-WslConfig {
    param(
        [Parameter(Mandatory = $true)]
        [int]$TotalRamGB
    )

    $wslConfigPath = Join-Path $env:USERPROFILE ".wslconfig"
    if (Test-Path $wslConfigPath) {
        Write-Host "[OK] $wslConfigPath already exists (left unchanged).`n" -ForegroundColor $ColorSuccess
        return
    }

    # Keep 4GB cap even on 8GB hosts (WSL2 allocates memory dynamically) to avoid OOM with Supabase + Playwright
    $memCap = "4GB"
    $cpuCap = if ($TotalRamGB -le 8) { "2" } else { "4" }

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

    if ($TotalRamGB -le 8) {
        Write-Host "Tip (8GB host): Use 'supabase start --exclude studio,logflare,vector' to keep RAM usage low.`n" -ForegroundColor $ColorWarning
    }
}

function Install-VsCodeWslExtension {
    if (Get-Command code -ErrorAction SilentlyContinue) {
        Write-Host "Installing VS Code WSL extension..." -ForegroundColor $ColorInfo
        code --install-extension ms-vscode-remote.remote-wsl --force | Out-Null
        Write-Host "[OK] VS Code WSL extension installed.`n" -ForegroundColor $ColorSuccess
    }
}

function Install-WslDistro {
    param(
        [Parameter(Mandatory = $true)]
        [string]$Name
    )

    wsl --install -d $Name --web-download
    if ($LASTEXITCODE -ne 0 -and $LASTEXITCODE -ne 3010) {
        Write-Host "Direct web download failed (exit code $LASTEXITCODE), falling back to default wsl --install..." -ForegroundColor $ColorWarning
        wsl --install -d $Name
        if ($LASTEXITCODE -ne 0 -and $LASTEXITCODE -ne 3010) {
            Write-Error "Installation of $Name failed (exit code $LASTEXITCODE)."
            exit 1
        }
    }
}

function Test-WslEnabled {
    try {
        $null = wsl --status 2>$null
        return ($LASTEXITCODE -eq 0)
    } catch {
        return $false
    }
}

function Test-WslDistroInstalled {
    param(
        [Parameter(Mandatory = $true)]
        [string]$Name
    )

    try {
        $rawList = wsl --list --quiet 2>$null
        if ($LASTEXITCODE -eq 0 -and -not [string]::IsNullOrWhiteSpace($rawList)) {
            $distros = ($rawList -replace "`0", "") -split "`r?`n" | ForEach-Object { $_.Trim() } | Where-Object { $_ -ne "" }
            return ($distros -contains $Name)
        }
    } catch {
        return $false
    }

    return $false
}

function Assert-OnlineDistroAvailable {
    param(
        [Parameter(Mandatory = $true)]
        [string]$Name
    )

    $rawOnline = wsl --list --online 2>$null
    if ($LASTEXITCODE -ne 0 -or [string]::IsNullOrWhiteSpace($rawOnline)) {
        return
    }

    $onlineLines = ($rawOnline -replace "`0", "") -split "`r?`n"
    $pattern = "^\s*" + [regex]::Escape($Name) + "(\s|$)"
    $distroAvailable = $onlineLines | Where-Object { $_ -match $pattern }
    if (-not $distroAvailable) {
        Write-Error "Distribution '$Name' was not found in 'wsl --list --online'. Update Windows/WSL or verify the distro name in setup.ps1."
        exit 1
    }
}

function Enable-WslFirstStage {
    param(
        [Parameter(Mandatory = $true)]
        [string]$Name
    )

    if (Test-WslEnabled) {
        return
    }

    Write-Host "WSL2 is not enabled yet. Enabling WSL2 and installing $Name..." -ForegroundColor $ColorWarning
    Install-WslDistro -Name $Name
    Write-Host "`n========================================================" -ForegroundColor $ColorWarning
    Write-Host "WSL2 features enabled." -ForegroundColor $ColorWarning
    Write-Host "1. REBOOT Windows now (required to activate WSL2 virtualization)." -ForegroundColor White
    Write-Host "2. After reboot, re-run .\scripts\setup.ps1 to install $Name and configure the environment." -ForegroundColor White
    Write-Host "========================================================" -ForegroundColor $ColorWarning
    exit 0
}

function Install-MissingWslDistro {
    param(
        [Parameter(Mandatory = $true)]
        [string]$Name
    )

    if (Test-WslDistroInstalled -Name $Name) {
        return
    }

    Write-Host "Updating WSL to refresh kernel and online distribution catalog..." -ForegroundColor $ColorInfo
    wsl --update
    if ($LASTEXITCODE -ne 0) {
        Write-Host "Warning: 'wsl --update' returned exit code $LASTEXITCODE. Continuing with current WSL version..." -ForegroundColor $ColorWarning
    }

    Assert-OnlineDistroAvailable -Name $Name

    Write-Host "WSL2 is active, but $Name is not installed. Installing $Name..." -ForegroundColor $ColorWarning
    Install-WslDistro -Name $Name

    wsl --set-default $Name 2>$null
    wsl --set-version $Name 2 2>$null

    Write-Host "`n========================================================" -ForegroundColor $ColorWarning
    Write-Host "$Name installation completed." -ForegroundColor $ColorWarning
    Write-Host "1. If the terminal did not open automatically, launch '$Name' from the Start menu and create your Linux username/password." -ForegroundColor White
    Write-Host "2. Then re-run .\scripts\setup.ps1 to automatically configure Docker Engine and the Pharos toolchain." -ForegroundColor White
    Write-Host "========================================================" -ForegroundColor $ColorWarning
    exit 0
}

function Get-WslReadyUser {
    param(
        [Parameter(Mandatory = $true)]
        [string]$Name
    )

    $wslUser = ""
    try {
        $wslUser = (wsl -d $Name -- whoami 2>$null).Trim()
    } catch {
        $wslUser = ""
    }

    if ([string]::IsNullOrWhiteSpace($wslUser) -or $wslUser -eq "root") {
        Write-Host "`n$Name is installed, but first-time Linux user setup is not complete yet." -ForegroundColor $ColorWarning
        Write-Host "Open '$Name' from the Start menu, create your Linux user, then re-run .\scripts\setup.ps1." -ForegroundColor White
        exit 0
    }

    return $wslUser
}

function Invoke-WslSetupScript {
    param(
        [Parameter(Mandatory = $true)]
        [string]$Name,
        [Parameter(Mandatory = $true)]
        [string]$WslUser
    )

    $setupShWindows = Join-Path $PSScriptRoot "setup.sh"
    if (-not (Test-Path $setupShWindows)) {
        Write-Host "Error: Could not find $setupShWindows." -ForegroundColor $ColorError
        exit 1
    }

    Write-Host "Launching Pharos environment setup inside WSL2 ($Name, user: $WslUser)...`n" -ForegroundColor $ColorInfo

    $setupShWsl = (wsl -d $Name -- wslpath -a ($setupShWindows -replace "\\", "/")).Trim()
    wsl -d $Name -- bash -c "tr -d '\r' < '$setupShWsl' > /tmp/pharos_setup.sh && chmod +x /tmp/pharos_setup.sh"
    wsl -d $Name -- bash /tmp/pharos_setup.sh --env-only
    $setupExitCode = $LASTEXITCODE
    wsl -d $Name -- rm -f /tmp/pharos_setup.sh

    if ($setupExitCode -ne 0) {
        Write-Host "`nWSL2 environment setup exited with code $setupExitCode." -ForegroundColor $ColorError
        exit $setupExitCode
    }
}

function Write-CompletionSummary {
    param(
        [Parameter(Mandatory = $true)]
        [string]$Name,
        [Parameter(Mandatory = $true)]
        [int]$TotalRamGB
    )

    Write-Host "`n========================================================" -ForegroundColor $ColorSuccess
    Write-Host "WSL2 $Name environment is configured!" -ForegroundColor $ColorSuccess
    Write-Host "Next steps inside ${Name}:" -ForegroundColor White
    Write-Host "  1. Run in PowerShell to activate systemd:  wsl --shutdown" -ForegroundColor $ColorWarning
    Write-Host "  2. Open $Name and clone the repository in your Linux home (NOT /mnt/c):" -ForegroundColor White
    Write-Host "       mkdir -p ~/projects && cd ~/projects && git clone --recurse-submodules https://github.com/pharos-oss/pharos.git" -ForegroundColor $ColorInfo
    Write-Host "  3. Inside the cloned repo, run ./scripts/setup.sh to install Git hooks, npm packages, and Playwright." -ForegroundColor White
    if ($TotalRamGB -le 8) {
        Write-Host "  4. On 8GB hosts, prefer lightweight Supabase startup: supabase start --exclude studio,logflare,vector" -ForegroundColor $ColorWarning
    }
    Write-Host "========================================================" -ForegroundColor $ColorSuccess
}

function Invoke-PharosBootstrap {
    Assert-WindowsAdmin
    Write-Host "Starting Windows host setup for Pharos (WSL2 + $DistroName)...`n" -ForegroundColor $ColorInfo
    Test-DockerDesktopWarning

    # 1. Configure global WSL2 resource limits (.wslconfig)
    $totalRamGB = [math]::Round((Get-CimInstance Win32_ComputerSystem).TotalPhysicalMemory / 1GB)
    Initialize-WslConfig -TotalRamGB $totalRamGB

    # 2. Install VS Code WSL extension if VS Code is available
    Install-VsCodeWslExtension

    # 3-4. Enable WSL2 (if needed) and install the specific Ubuntu LTS distro
    Enable-WslFirstStage -Name $DistroName
    Install-MissingWslDistro -Name $DistroName
    Write-Host "[OK] WSL2 with $DistroName detected." -ForegroundColor $ColorSuccess

    # 5. Verify the Ubuntu LTS distro has a non-root default user
    $wslUser = Get-WslReadyUser -Name $DistroName

    # 6. Automatically run setup.sh inside the Ubuntu LTS distro
    Invoke-WslSetupScript -Name $DistroName -WslUser $wslUser
    Write-CompletionSummary -Name $DistroName -TotalRamGB $totalRamGB
}

Invoke-PharosBootstrap