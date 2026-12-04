#!/usr/bin/env bash

# =====================================
# scripts/setup.sh
# Made By: Gianmarco Raimondi
# Universal development environment setup for Pharos:
#   - macOS: installs toolchain + headless Docker Engine (Colima + Docker CLI/Compose plugin) via Homebrew.
#   - WSL2 (Ubuntu/Linux): configures systemd + native Docker Engine + full toolchain.
#   - Native Linux (universal): supports apt, dnf, pacman, zypper + native Docker Engine +
#     full toolchain + automatic PATH persistence for non-package-manager binaries.
#   - Cross-platform: Node.js (nvm) and Deno pinned uniformly across environments.
# =====================================

# Pinned tool versions (keep aligned across team environments)
TYPST_VERSION="0.15.1"
JUST_VERSION="1.59.0"
PREK_VERSION="0.5.11"
SUPABASE_VERSION="3.5.0"
DENO_VERSION="2.1.4"
NVM_VERSION="0.41.0"
NODE_VERSION="22"

# Default Playwright browser set for MVP + @axe-core/playwright (override via env var if needed)
PLAYWRIGHT_BROWSERS="${PLAYWRIGHT_BROWSERS:-chromium}"

GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m'

set -euo pipefail

if [[ "${EUID:-$(id -u)}" -eq 0 ]]; then
    echo -e "${RED}Error: Do not run setup.sh as root or with sudo.${NC}"
    echo -e "${YELLOW}Run it as your regular user; sudo will be invoked automatically when needed.${NC}"
    exit 1
fi

TMP_DIRS=()
cleanup_tmp_dirs() {
    local d
    if [[ ${#TMP_DIRS[@]} -gt 0 ]]; then
        for d in "${TMP_DIRS[@]}"; do
            [[ -n "$d" && -d "$d" ]] && rm -rf "$d"
        done
    fi
}
trap cleanup_tmp_dirs EXIT

# Expose previously installed user-local tool directories on re-runs before shell reload
for extra_dir in "$HOME/.local/bin" "$HOME/.deno/bin" "$HOME/.cargo/bin"; do
    if [[ -d "$extra_dir" ]]; then
        case ":$PATH:" in
            *":$extra_dir:"*) ;;
            *) export PATH="$extra_dir:$PATH" ;;
        esac
    fi
done

ENV_ONLY=false
for arg in "$@"; do
    case "$arg" in
        --env-only) ENV_ONLY=true ;;
    esac
done

OS_TYPE="$(uname -s)"
IS_WSL=false
if [[ "$OS_TYPE" == "Linux" ]] && grep -qiE "(microsoft|wsl)" /proc/version 2>/dev/null; then
    IS_WSL=true
fi

REPO_ROOT="$(git rev-parse --show-toplevel 2>/dev/null || pwd)"
if [[ "$ENV_ONLY" == false ]]; then
    cd "$REPO_ROOT"
    if [[ "$IS_WSL" == true && "$REPO_ROOT" == /mnt/* ]]; then
        echo -e "${RED}Error: Repository is located on a Windows mount ($REPO_ROOT).${NC}"
        echo -e "${YELLOW}Clone the repository inside your Linux home directory (e.g., ~/projects/pharos) and re-run ./scripts/setup.sh.${NC}"
        exit 1
    fi
fi

# Check whether a command exists natively (ignoring Windows binaries under /mnt/* in WSL)
has_native_cmd() {
    local bin_path
    bin_path="$(command -v "$1" 2>/dev/null || true)"
    [[ -n "$bin_path" && "$bin_path" != /mnt/* ]]
}

# Persist a shell line across active POSIX shell profiles
append_shell_profile_line() {
    local line="$1"
    local updated=false
    local rc

    for rc in "$HOME/.bashrc" "$HOME/.zshrc" "$HOME/.profile"; do
        if [[ -f "$rc" ]]; then
            if ! grep -Fqx "$line" "$rc"; then
                printf '\n%s\n' "$line" >> "$rc"
            fi
            updated=true
        fi
    done

    # Create a fallback profile matching the user's login shell if none existed yet
    if [[ "$updated" == false ]]; then
        case "${SHELL:-/bin/bash}" in
            */zsh)  rc="$HOME/.zshrc" ;;
            */bash) rc="$HOME/.bashrc" ;;
            *)      rc="$HOME/.profile" ;;
        esac
        printf '%s\n' "$line" >> "$rc"
    fi
}

# Export a directory into PATH immediately and persist it when installed outside a system package manager
register_path_dir() {
    local dir="$1"
    case ":$PATH:" in
        *":$dir:"*) ;;
        *) export PATH="$dir:$PATH" ;;
    esac

    append_shell_profile_line "export PATH=\"$dir:\$PATH\""

    # Also update Fish shell config if installed
    local fish_cfg="$HOME/.config/fish/config.fish"
    if command -v fish &> /dev/null || [[ -f "$fish_cfg" ]]; then
        mkdir -p "$(dirname "$fish_cfg")"
        local fish_line="fish_add_path $dir"
        if [[ ! -f "$fish_cfg" ]] || ! grep -Fqx "$fish_line" "$fish_cfg"; then
            printf '\n%s\n' "$fish_line" >> "$fish_cfg"
        fi
    fi
}

# Warn if an installed tool version differs from the pinned target
check_tool_version() {
    local name="$1"
    local installed="$2"
    local expected="$3"
    if [[ -n "$installed" && "$installed" != "$expected" ]]; then
        echo -e "${YELLOW}  [!] $name version drift: installed=${installed}, pinned=${expected}${NC}"
    fi
}

# Detect Linux system package manager
detect_linux_pkg_manager() {
    if command -v apt-get &> /dev/null; then echo "apt"
    elif command -v dnf &> /dev/null; then echo "dnf"
    elif command -v pacman &> /dev/null; then echo "pacman"
    elif command -v zypper &> /dev/null; then echo "zypper"
    else echo "unknown"
    fi
}

# Map uname architecture to standard release naming (Go/Docker style)
detect_arch() {
    case "$(uname -m)" in
        x86_64|amd64)  echo "amd64" ;;
        aarch64|arm64) echo "arm64" ;;
        *)
            echo -e "${RED}Unsupported CPU architecture: $(uname -m)${NC}" >&2
            exit 1
            ;;
    esac
}

# Map uname architecture to Rust target naming (for Typst static binaries)
detect_rust_arch() {
    case "$(uname -m)" in
        x86_64|amd64)  echo "x86_64" ;;
        aarch64|arm64) echo "aarch64" ;;
        *)
            echo -e "${RED}Unsupported CPU architecture: $(uname -m)${NC}" >&2
            exit 1
            ;;
    esac
}

echo -e "${BLUE}Starting Pharos setup (OS: $OS_TYPE, WSL: $IS_WSL, EnvOnly: $ENV_ONLY)...${NC}\n"

# =====================================
# macOS Setup (Homebrew + Headless Docker Engine via Colima)
# =====================================
if [[ "$OS_TYPE" == "Darwin" ]]; then
    if ! command -v brew &> /dev/null; then
        echo -e "${RED}Homebrew not found. Install it from https://brew.sh and re-run.${NC}"
        exit 1
    fi

    echo -e "${BLUE}[1/2] Installing toolchain, fonts, and headless Docker Engine via Homebrew...${NC}"
    # Formulae: Docker CLI + Compose + Colima (lightweight Linux VM running Docker Engine without Docker Desktop)
    # Note: Deno is installed cross-platform below with a pinned version to avoid Linux/macOS drift.
    for formula in docker docker-compose colima supabase/tap/supabase just prek git-lfs typst; do
        cmd_name="${formula##*/}"
        if ! brew list --formula "$formula" &> /dev/null; then
            echo -e "${YELLOW}Installing $formula via Homebrew...${NC}"
            brew install "$formula"
        fi
        echo -e "${GREEN}✓ $cmd_name is installed.${NC}"
    done

    # Register Homebrew docker-compose as a Docker CLI v2 plugin (`docker compose`)
    COMPOSE_BIN="$(brew --prefix)/opt/docker-compose/bin/docker-compose"
    if [[ -x "$COMPOSE_BIN" ]]; then
        mkdir -p "$HOME/.docker/cli-plugins"
        ln -sfn "$COMPOSE_BIN" "$HOME/.docker/cli-plugins/docker-compose"
        echo -e "${GREEN}✓ Docker Compose CLI plugin linked.${NC}"
    fi

    git lfs install > /dev/null
    echo -e "${GREEN}✓ Git LFS initialized.${NC}"

    if ! typst fonts 2>/dev/null | grep -qi "Liberation Sans"; then
        if ! brew list --cask font-liberation &> /dev/null; then
            echo -e "${YELLOW}Installing font-liberation via Homebrew...${NC}"
            brew install --cask font-liberation
        fi
    fi
    echo -e "${GREEN}✓ Liberation Sans font is installed.${NC}"

    # Start Colima Docker Engine daemon if no Docker daemon is currently responding
    echo -e "\n${BLUE}[2/2] Checking Docker Engine daemon (Colima)...${NC}"
    TOTAL_RAM_GB="$(( $(sysctl -n hw.memsize) / 1024 / 1024 / 1024 ))"
    if (( TOTAL_RAM_GB <= 8 )); then
        COLIMA_MEM=4
        COLIMA_CPU=2
    elif (( TOTAL_RAM_GB <= 16 )); then
        COLIMA_MEM=6
        COLIMA_CPU=4
    else
        COLIMA_MEM=8
        COLIMA_CPU=4
    fi

    if ! docker info &> /dev/null; then
        echo -e "${YELLOW}Starting Colima Docker Engine (cpu=${COLIMA_CPU}, memory=${COLIMA_MEM}GB, host RAM=${TOTAL_RAM_GB}GB)...${NC}"
        colima start --cpu "$COLIMA_CPU" --memory "$COLIMA_MEM"
        if (( TOTAL_RAM_GB <= 8 )); then
            echo -e "${YELLOW}Tip (8GB host): Use 'supabase start --exclude studio,logflare,vector' to keep RAM usage low.${NC}"
        fi
    fi

    # Expose Colima socket via DOCKER_HOST only when Docker Desktop is not installed
    COLIMA_SOCK="$HOME/.colima/default/docker.sock"
    if [[ -S "$COLIMA_SOCK" && ! -d /Applications/Docker.app && ! -S /var/run/docker.sock && ! -S "$HOME/.docker/run/docker.sock" ]]; then
        export DOCKER_HOST="unix://$COLIMA_SOCK"
        append_shell_profile_line 'export DOCKER_HOST="unix://$HOME/.colima/default/docker.sock"'
    elif [[ -S "$COLIMA_SOCK" && -d /Applications/Docker.app ]]; then
        echo -e "${YELLOW}Note: Docker Desktop detected at /Applications/Docker.app; skipping persistent DOCKER_HOST so Docker Desktop stays unaffected.${NC}"
    fi
    echo -e "${GREEN}✓ Docker Engine is active.${NC}\n"

# =====================================
# Linux Setup (WSL2 & Universal Native Linux)
# =====================================
elif [[ "$OS_TYPE" == "Linux" ]]; then
    PKG_MGR="$(detect_linux_pkg_manager)"
    ARCH="$(detect_arch)"
    RUST_ARCH="$(detect_rust_arch)"
    echo -e "${BLUE}Detected Linux package manager: $PKG_MGR (arch: $ARCH)${NC}\n"

    # Prepare user-local bin directory for tools installed outside the system package manager
    mkdir -p "$HOME/.local/bin"
    register_path_dir "$HOME/.local/bin"

    echo -e "${BLUE}[1/5] Installing base system dependencies, Git LFS, and Liberation fonts...${NC}"
    case "$PKG_MGR" in
        apt)
            sudo apt-get update -qq
            sudo apt-get install -y -qq ca-certificates curl gnupg git git-lfs unzip tar xz-utils build-essential fontconfig fonts-liberation
            ;;
        dnf)
            sudo dnf install -y -q ca-certificates curl gnupg2 git git-lfs unzip tar xz gcc gcc-c++ make fontconfig liberation-sans-fonts liberation-serif-fonts liberation-mono-fonts
            ;;
        pacman)
            sudo pacman -Syu --noconfirm --needed ca-certificates curl gnupg git git-lfs unzip tar xz base-devel fontconfig ttf-liberation
            ;;
        zypper)
            sudo zypper --non-interactive install ca-certificates curl gpg2 git git-lfs unzip tar xz gcc gcc-c++ make fontconfig liberation-fonts
            ;;
        *)
            echo -e "${YELLOW}Warning: Unrecognized package manager. Ensure curl, git, git-lfs, unzip, tar, xz, build tools, and Liberation fonts are installed.${NC}"
            ;;
    esac
    if has_native_cmd git-lfs; then
        git lfs install > /dev/null
    fi
    if command -v fc-cache &> /dev/null; then
        fc-cache -f
    fi
    echo -e "${GREEN}✓ Base dependencies, Git LFS, and Liberation fonts ready.${NC}\n"

    # WSL2-specific configuration
    if [[ "$IS_WSL" == true ]]; then
        git config --global core.autocrlf input
        if ! grep -qsE '^\s*systemd\s*=\s*true' /etc/wsl.conf; then
            echo -e "${YELLOW}Enabling systemd in /etc/wsl.conf for native Docker Engine...${NC}"
            if [[ -f /etc/wsl.conf ]] && grep -qsE '^\s*systemd\s*=\s*false' /etc/wsl.conf; then
                sudo sed -i -E 's/^\s*systemd\s*=\s*false/systemd=true/' /etc/wsl.conf
            elif [[ -f /etc/wsl.conf ]] && grep -qsE '^\s*\[boot\]' /etc/wsl.conf; then
                sudo sed -i '/^\s*\[boot\]/a systemd=true' /etc/wsl.conf
            else
                printf '\n[boot]\nsystemd=true\n' | sudo tee -a /etc/wsl.conf > /dev/null
            fi
        fi
    fi

    echo -e "${BLUE}[2/5] Checking Native Docker Engine...${NC}"
    if ! has_native_cmd dockerd; then
        echo -e "${YELLOW}Installing native Docker Engine...${NC}"
        case "$PKG_MGR" in
            pacman)
                sudo pacman -S --noconfirm --needed docker docker-compose docker-buildx
                ;;
            zypper)
                sudo zypper --non-interactive install docker docker-compose docker-buildx
                ;;
            apt|dnf)
                # Official Docker Engine installation script (configures official distro repo automatically)
                curl --proto '=https' --tlsv1.2 -fsSL https://get.docker.com | sudo sh
                ;;
            *)
                echo -e "${RED}Cannot auto-install Docker Engine on an unknown package manager. Install dockerd manually and re-run.${NC}"
                exit 1
                ;;
        esac
    fi

    if ! id -nG "$USER" | grep -qw docker; then
        sudo usermod -aG docker "$USER"
    fi

    SYSTEMD_ACTIVE=false
    if [[ "$(ps -p 1 -o comm= 2>/dev/null)" == "systemd" ]]; then
        SYSTEMD_ACTIVE=true
        sudo systemctl enable --now docker
    elif command -v systemctl &> /dev/null; then
        # Pre-enable Docker service for next boot (e.g. after wsl --shutdown)
        sudo systemctl enable docker 2>/dev/null || true
    fi
    echo -e "${GREEN}✓ Native Docker Engine configured.${NC}\n"

    echo -e "${BLUE}[3/5] Checking Supabase CLI v${SUPABASE_VERSION} (universal Linux binary)...${NC}"
    if ! has_native_cmd supabase; then
        TMP_DIR="$(mktemp -d)"
        TMP_DIRS+=("$TMP_DIR")
        DIRECT_URL="https://github.com/supabase/cli/releases/download/v${SUPABASE_VERSION}/supabase_linux_${ARCH}.tar.gz"
        if ! curl --proto '=https' --tlsv1.2 -fsSL "$DIRECT_URL" -o "$TMP_DIR/supabase.tar.gz"; then
            TAR_URL="$(curl --proto '=https' --tlsv1.2 -fsSL "https://api.github.com/repos/supabase/cli/releases/tags/v${SUPABASE_VERSION}" \
                | grep -oE '"browser_download_url": *"[^"]*linux_'"${ARCH}"'\.tar\.gz"' \
                | sed -n '1p' | cut -d '"' -f 4 || true)"
            if [[ -z "$TAR_URL" ]]; then
                echo -e "${RED}Failed to resolve Supabase CLI v${SUPABASE_VERSION} tarball for linux_${ARCH}.${NC}"
                exit 1
            fi
            curl --proto '=https' --tlsv1.2 -fsSL "$TAR_URL" -o "$TMP_DIR/supabase.tar.gz"
        fi
        tar -xzf "$TMP_DIR/supabase.tar.gz" -C "$TMP_DIR"
        install -m 0755 "$TMP_DIR/supabase" "$HOME/.local/bin/supabase"
    fi
    echo -e "${GREEN}✓ Supabase CLI $(supabase --version) installed.${NC}\n"

    echo -e "${BLUE}[4/5] Checking just v${JUST_VERSION} and prek v${PREK_VERSION}...${NC}"
    if ! has_native_cmd just; then
        curl --proto '=https' --tlsv1.2 -sSf https://just.systems/install.sh \
            | bash -s -- --tag "$JUST_VERSION" --to "$HOME/.local/bin"
    fi
    if [[ -x "$HOME/.cargo/bin/prek" ]]; then
        register_path_dir "$HOME/.cargo/bin"
    fi
    if ! has_native_cmd prek; then
        curl --proto '=https' --tlsv1.2 -LsSf "https://github.com/j178/prek/releases/download/v${PREK_VERSION}/prek-installer.sh" \
            | PREK_INSTALL_DIR="$HOME/.local/bin" PREK_NO_MODIFY_PATH=1 sh
        if [[ -x "$HOME/.cargo/bin/prek" && ! -x "$HOME/.local/bin/prek" ]]; then
            register_path_dir "$HOME/.cargo/bin"
        fi
    fi
    echo -e "${GREEN}✓ just and prek installed.${NC}\n"

    echo -e "${BLUE}[5/5] Checking Typst v${TYPST_VERSION} (official static Linux binary)...${NC}"
    if ! has_native_cmd typst; then
        TMP_DIR="$(mktemp -d)"
        TMP_DIRS+=("$TMP_DIR")
        TYPST_URL="https://github.com/typst/typst/releases/download/v${TYPST_VERSION}/typst-${RUST_ARCH}-unknown-linux-musl.tar.xz"
        curl --proto '=https' --tlsv1.2 -fsSL "$TYPST_URL" -o "$TMP_DIR/typst.tar.xz"
        tar -xJf "$TMP_DIR/typst.tar.xz" -C "$TMP_DIR"
        install -m 0755 "$TMP_DIR"/typst-*/typst "$HOME/.local/bin/typst"
    fi
    echo -e "${GREEN}✓ $(typst --version) installed.${NC}\n"
else
    echo -e "${RED}Unsupported OS: $OS_TYPE${NC}"
    exit 1
fi

# =====================================
# Cross-platform Deno Setup (pinned)
# =====================================
echo -e "${BLUE}Checking Deno v${DENO_VERSION}...${NC}"
export DENO_INSTALL="$HOME/.deno"
append_shell_profile_line 'export DENO_INSTALL="$HOME/.deno"'
register_path_dir "$HOME/.deno/bin"
if ! has_native_cmd deno; then
    curl --proto '=https' --tlsv1.2 -fsSL https://deno.land/install.sh \
        | sh -s -- -y --no-modify-path "v${DENO_VERSION}"
fi
echo -e "${GREEN}✓ $(deno --version | sed -n '1p') installed.${NC}\n"

# =====================================
# Cross-platform Node.js Setup (via nvm v0.41.0)
# =====================================
echo -e "${BLUE}Checking Node.js (via nvm v${NVM_VERSION})...${NC}"
export NVM_DIR="$HOME/.nvm"
if [[ ! -s "$NVM_DIR/nvm.sh" ]]; then
    curl --proto '=https' --tlsv1.2 -fsSL "https://raw.githubusercontent.com/nvm-sh/nvm/v${NVM_VERSION}/install.sh" | PROFILE=/dev/null bash
fi
append_shell_profile_line 'export NVM_DIR="$HOME/.nvm"'
append_shell_profile_line '[ -s "$NVM_DIR/nvm.sh" ] && \. "$NVM_DIR/nvm.sh"'

# nvm.sh is not safe under `set -u`
set +u
# shellcheck disable=SC1091
source "$NVM_DIR/nvm.sh"

if [[ -f "$REPO_ROOT/.nvmrc" ]]; then
    nvm install
    nvm use > /dev/null
else
    NEED_NODE=true
    if has_native_cmd node; then
        NODE_MAJOR="$(node -v | sed -E 's/^v([0-9]+).*/\1/')"
        if [[ "$NODE_MAJOR" -ge "$NODE_VERSION" ]]; then
            NEED_NODE=false
        fi
    fi
    if [[ "$NEED_NODE" == true ]]; then
        nvm install "$NODE_VERSION"
        nvm alias default "$NODE_VERSION"
        nvm use default > /dev/null
    fi
fi
set -u
echo -e "${GREEN}✓ Node.js $(node -v) installed.${NC}\n"

# =====================================
# Repository-level Setup (skipped in --env-only mode)
# =====================================
if [[ "$ENV_ONLY" == false ]]; then
    if [[ -e ".git" ]] && has_native_cmd git-lfs; then
        echo -e "${BLUE}Pulling Git LFS objects...${NC}"
        git lfs pull
        echo -e "${GREEN}✓ Git LFS objects synchronized.${NC}\n"
    fi

    echo -e "${BLUE}Initializing git hooks...${NC}"
    if [[ -f ".pre-commit-config.yaml" ]]; then
        prek install
        echo -e "${GREEN}✓ Git hooks successfully installed.${NC}\n"
    else
        echo -e "${YELLOW}Warning: .pre-commit-config.yaml not found. Skipping git hooks setup.${NC}\n"
    fi

    echo -e "${BLUE}Checking frontend dependencies and Playwright...${NC}"
    if [[ -d "$REPO_ROOT/frontend" ]]; then
        (
            cd "$REPO_ROOT/frontend"

            if [[ ! -f "package.json" ]]; then
                echo -e "${YELLOW}No 'frontend/package.json' found yet; skipping npm and Playwright setup.${NC}"
            elif [[ ! -f "package-lock.json" ]]; then
                echo -e "${YELLOW}Warning: 'frontend/package-lock.json' not found; skipping 'npm ci'. Run 'npm install' inside frontend/ once dependencies are initialized, then re-run ./scripts/setup.sh.${NC}"
            else
                npm ci --ignore-scripts
                # Rebuild native binaries that rely on post-install steps while --ignore-scripts is active.
                # Note: When initializing/updating Vue/Vite/Tailwind dependencies, verify on a clean machine
                # whether any additional native package requires an explicit `npm rebuild`.
                if [[ -d "node_modules/esbuild" ]]; then
                    npm rebuild esbuild
                fi
                echo -e "${GREEN}✓ Frontend npm dependencies installed.${NC}"
            fi

            if [[ -x "node_modules/.bin/playwright" ]]; then
                read -r -a PW_BROWSERS <<< "$PLAYWRIGHT_BROWSERS"
                echo -e "${BLUE}Installing Playwright browser(s): ${PW_BROWSERS[*]}...${NC}"
                if [[ "$OS_TYPE" == "Linux" && "${PKG_MGR:-}" == "apt" ]]; then
                    npx --no-install playwright install --with-deps "${PW_BROWSERS[@]}"
                else
                    npx --no-install playwright install "${PW_BROWSERS[@]}"
                    if [[ "$OS_TYPE" == "Linux" ]]; then
                        echo -e "${YELLOW}Note: On non-Debian/Ubuntu distros, ensure browser system libraries (NSS, GTK, libasound) are installed if Playwright reports missing libs.${NC}"
                    fi
                fi
                echo -e "${GREEN}✓ Playwright browser(s) installed.${NC}"
            else
                echo -e "${YELLOW}Playwright not found in frontend/node_modules; skipping browser download.${NC}"
            fi
        )
        echo ""
    else
        echo -e "${YELLOW}Directory 'frontend/' not found; skipping npm and Playwright setup.${NC}\n"
    fi
fi

# =====================================
# Summary & Version Alignment Check
# =====================================
echo -e "${GREEN}========================================================${NC}"
echo -e "${GREEN}Setup completed! Installed versions:${NC}"
echo "  git:      $(git --version)"
echo "  git-lfs:  $(git lfs version)"
echo "  docker:   $(docker --version)"
echo "  compose:  $(docker compose version 2>/dev/null || echo 'not available')"
echo "  node:     $(node -v)"
echo "  deno:     $(deno --version | sed -n '1p')"
echo "  supabase: $(supabase --version)"
echo "  just:     $(just --version)"
echo "  prek:     $(prek --version)"
echo "  typst:    $(typst --version)"
if typst fonts 2>/dev/null | grep -qi "Liberation Sans"; then
    echo "  font:     Liberation Sans (available)"
else
    echo "  font:     Liberation Sans (not detected by typst)"
fi

INSTALLED_DENO="$(deno --version 2>/dev/null | awk 'NR==1 {print $2}' || true)"
INSTALLED_SUPABASE="$(supabase --version 2>/dev/null | awk 'NR==1 {v=$1; sub(/^v/, "", v); sub(/[^0-9.].*$/, "", v); print v}' || true)"
INSTALLED_JUST="$(just --version 2>/dev/null | awk 'NR==1 {print $2}' || true)"
INSTALLED_PREK="$(prek --version 2>/dev/null | awk 'NR==1 {print $2}' || true)"
INSTALLED_TYPST="$(typst --version 2>/dev/null | awk 'NR==1 {print $2}' || true)"

check_tool_version "deno"     "$INSTALLED_DENO"     "$DENO_VERSION"
check_tool_version "supabase" "$INSTALLED_SUPABASE" "$SUPABASE_VERSION"
check_tool_version "just"     "$INSTALLED_JUST"     "$JUST_VERSION"
check_tool_version "prek"     "$INSTALLED_PREK"     "$PREK_VERSION"
check_tool_version "typst"    "$INSTALLED_TYPST"    "$TYPST_VERSION"

if [[ "$OS_TYPE" == "Linux" && "$IS_WSL" == true && "${SYSTEMD_ACTIVE:-false}" == false ]]; then
    echo -e "\n${YELLOW}ACTION REQUIRED (one-time WSL restart for systemd + docker group):${NC}"
    echo "  1. Open Windows PowerShell and run:  wsl --shutdown"
    echo "  2. Reopen Ubuntu and verify with:    docker ps"
elif [[ "$OS_TYPE" == "Linux" ]]; then
    echo -e "\n${YELLOW}Note: Open a new terminal (or run 'exec \$SHELL -l') to load updated PATH, nvm, and docker group permissions.${NC}"
elif [[ "$OS_TYPE" == "Darwin" ]]; then
    echo -e "\n${YELLOW}Note: Open a new terminal (or run 'exec \$SHELL -l') to load nvm, Deno, and Colima environment variables.${NC}"
fi
echo -e "${GREEN}========================================================${NC}"