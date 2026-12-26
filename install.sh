#!/bin/sh
set -eu

fail() {
  printf 'Forma: %s\n' "$*" >&2
  exit 1
}

PORT=${PORT:-3197}
case "$PORT" in *[!0-9]*) fail "Invalid PORT" ;; esac
[ "$PORT" -gt 0 ] && [ "$PORT" -le 65535 ] || fail "Invalid PORT"
dest=${FORMA_DIR:-"$HOME/forma"}
case "$dest" in
  /*) ;;
  *) dest="$PWD/$dest" ;;
esac
[ ! -e "$dest" ] && [ ! -L "$dest" ] || fail "Destination already exists: $dest. Choose a new FORMA_DIR."
command -v git >/dev/null || fail "Install Git first."
export PATH="${BUN_INSTALL:-$HOME/.bun}/bin:$PATH"
if ! command -v bun >/dev/null; then
  for tool in curl bash unzip; do
    command -v "$tool" >/dev/null || fail "Install $tool or install Bun manually."
  done
  printf 'Installing Bun from bun.sh for the current user...\n'
  installer=$(curl -fsSL https://bun.sh/install) || fail "Could not download the Bun installer."
  bash -c "$installer"
fi
command -v bun >/dev/null || fail "Install Bun from https://bun.sh and try again."
git clone --single-branch --branch main https://github.com/patrickporto/forma.git "$dest"
cd "$dest"
bun install --frozen-lockfile
(umask 077 && sed "s|^PORT=.*|PORT=$PORT|" .env.example > .env)
bun run build
printf 'Installed in %s\nOpen http://127.0.0.1:%s and create the administrator account. Stop with Ctrl+C.\n' "$dest" "$PORT"
exec bun src/server.ts
