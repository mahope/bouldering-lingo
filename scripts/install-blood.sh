#!/usr/bin/env bash
# Installs the pinned Blood compiler into the user's cache and prints its directory on stdout:
#   export PATH="$(scripts/install-blood.sh):$PATH"
# Never touches ~/.blood or shell startup files. Safe to run twice, also at the same time.
# With BLOOD_ARCHIVE_DIR set, the downloaded archive is kept there and reused, but only when its checksum still matches.
set -euo pipefail

# Upgrading Blood: change these two lines, nothing else (see docs/nyt-site.md).
BLOOD_VERSION=0.0.19
BLOOD_SHA256=1ed9c1a22f26a5de04901a0cd2ac4e5dc86fc74dc1151231d30cc01f88a1b9c8

BLOOD_URL="https://github.com/anomalyco/blood/releases/download/v$BLOOD_VERSION/blood-$BLOOD_VERSION-linux-x86_64.tar.gz"
MIN_CLANG=16

say() { printf 'install-blood: %s\n' "$*" >&2; }
die() { say "error: $*"; exit 1; }

check_host() {
  [ "$(uname -sm)" = "Linux x86_64" ] || die "only Linux x86_64 is supported here, this is $(uname -sm)"

  local flags flag missing="" cc major
  flags=" $(sed -n 's/^flags[[:space:]]*: //p;/^flags/q' /proc/cpuinfo) "
  for flag in avx avx2 bmi1 bmi2 f16c fma abm movbe xsave; do
    case "$flags" in *" $flag "*) ;; *) missing="$missing $flag" ;; esac
  done
  [ -z "$missing" ] || die "Blood needs an x86-64-v3 CPU (Intel Haswell / AMD Zen or newer); missing:$missing"

  cc=${BLOOD_CC:-clang}
  command -v "$cc" >/dev/null || die "Blood needs Clang $MIN_CLANG or newer, but '$cc' was not found. On Debian/Ubuntu: apt install clang lld (or point BLOOD_CC at it)"
  major=$(echo __clang_major__ | "$cc" -E -P -x c - 2>/dev/null | tail -n 1) || true
  case "$major" in ''|*[!0-9]*) die "'$cc' is not Clang; Blood needs Clang $MIN_CLANG or newer" ;; esac
  [ "$major" -ge "$MIN_CLANG" ] || die "Blood needs Clang $MIN_CLANG or newer, '$cc' is version $major"

  # Blood 0.0.19 writes LLVM IR for wasm32 that Clang 18 rejects ("getelementptr nuw"); 19 works.
  [ "$major" -ge 19 ] || say "warning: '$cc' is version $major; building wasm/ needs Clang 19 or newer"
  command -v "${BLOOD_WASM_LD:-wasm-ld}" >/dev/null || say "warning: wasm-ld not found; building wasm/ needs it (Debian/Ubuntu: apt install lld, or set BLOOD_WASM_LD)"
}

# The marker is written before the directory gets its final name, so it only exists on complete installs.
sha256() { sha256sum "$1" | cut -d' ' -f1; }

is_installed() {
  [ -x "$dest/blood" ] && [ -d "$dest/std-store" ] && [ "$(cat "$dest/.archive-sha256" 2>/dev/null)" = "$BLOOD_SHA256" ]
}

# Rejects anything but plain files and directories with relative paths that stay inside the archive.
check_archive() {
  local bad
  bad=$(tar -tvzf "$1" | grep -v '^[-d]' | head -n 3) || true
  [ -z "$bad" ] || die "archive contains links or special files: $bad"
  bad=$(tar -tPzf "$1" | grep -E '^/|(^|/)\.\.(/|$)' | head -n 3) || true
  [ -z "$bad" ] || die "archive contains unsafe paths: $bad"
}

cleanup() {
  [ -n "${tmp:-}" ] && [ -d "$tmp" ] || return 0
  chmod -R u+w "$tmp"
  rm -rf "$tmp"
}

check_host
cache=${XDG_CACHE_HOME:-$HOME/.cache}
dest="$cache/blood-$BLOOD_VERSION"

if is_installed; then
  echo "$dest"
  exit 0
fi
[ ! -e "$dest" ] || die "$dest exists, but is not the pinned release. Look at it, remove it, and run this again"

mkdir -p "$cache"
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
tmp=$(mktemp -d "$cache/.blood-$BLOOD_VERSION.XXXXXX")

kept=${BLOOD_ARCHIVE_DIR:+$BLOOD_ARCHIVE_DIR/blood-$BLOOD_VERSION.tar.gz}
archive=$tmp/blood.tar.gz
if [ -n "$kept" ] && [ -f "$kept" ] && [ "$(sha256 "$kept")" = "$BLOOD_SHA256" ]; then
  say "using the archive in $BLOOD_ARCHIVE_DIR, its checksum matches"
  archive=$kept
else
  [ -z "$kept" ] || [ ! -f "$kept" ] || say "the archive in $BLOOD_ARCHIVE_DIR has the wrong checksum and is not used"
  say "downloading Blood $BLOOD_VERSION (about 125 MB)"
  curl -fsSL --retry 3 -o "$archive" "$BLOOD_URL" || die "download failed: $BLOOD_URL"
  actual=$(sha256 "$archive")
  [ "$actual" = "$BLOOD_SHA256" ] || die "checksum mismatch: expected $BLOOD_SHA256, got $actual"
  if [ -n "$kept" ]; then
    mkdir -p "$BLOOD_ARCHIVE_DIR"
    cp "$archive" "$kept.$$" && mv "$kept.$$" "$kept"
  fi
fi

check_archive "$archive"
mkdir "$tmp/install"
tar -xzf "$archive" -C "$tmp/install" --no-same-owner
[ -x "$tmp/install/blood" ] && [ -d "$tmp/install/std-store" ] || die "expected blood and std-store/ at the archive root"
echo "$BLOOD_SHA256" > "$tmp/install/.archive-sha256"

# rename(2) refuses to replace a non-empty directory, so a parallel run that finished first wins.
if ! mv -T "$tmp/install" "$dest" 2>/dev/null; then
  is_installed || die "could not move the installation to $dest"
fi
say "installed $("$dest/blood" --version) in $dest"
echo "$dest"
