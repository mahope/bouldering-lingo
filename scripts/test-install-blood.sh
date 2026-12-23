#!/usr/bin/env bash
# Tests install-blood.sh offline against tiny fake archives: only the pinned constants are swapped out.
set -euo pipefail
unset BLOOD_ARCHIVE_DIR # or the fake archives below would land in the real cache

here=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
passed=0

ok() { passed=$((passed + 1)); echo "ok   $1"; }
bad() { echo "FAIL $1" >&2; cat "$work/log" >&2; exit 1; }

# make_script ARCHIVE [SHA256]: a copy of the installer pinned to a local archive
make_script() {
  local sha=${2:-$(sha256sum "$1" | cut -d' ' -f1)}
  sed -e "s|^BLOOD_SHA256=.*|BLOOD_SHA256=$sha|" -e "s|^BLOOD_URL=.*|BLOOD_URL=file://$1|" \
    "$here/install-blood.sh" > "$work/install.sh"
}
run() { XDG_CACHE_HOME="$work/cache" bash "$work/install.sh" > "$work/out" 2> "$work/log"; }
fresh() { rm -rf "$work/cache" "$work/kept"; mkdir "$work/cache"; }
is_empty() { [ -z "$(ls -A "$work/cache")" ]; }

# expect_refusal NAME MESSAGE: the installer must fail with MESSAGE and leave nothing behind
expect_refusal() {
  fresh
  if run; then bad "$1: was accepted"; fi
  grep -q "$2" "$work/log" || bad "$1: wrong message"
  is_empty || bad "$1: left files behind"
  ok "$1"
}

mkdir -p "$work/src/std-store"
printf '#!/bin/sh\necho "blood fake"\n' > "$work/src/blood"
chmod +x "$work/src/blood"
echo x > "$work/src/std-store/x"
tar -czf "$work/good.tar.gz" -C "$work/src" blood std-store

make_script "$work/good.tar.gz" "$(printf '0%.0s' {1..64})"
expect_refusal "wrong checksum" "checksum mismatch"

ln -s /etc/passwd "$work/src/link"
tar -czf "$work/link.tar.gz" -C "$work/src" blood std-store link
make_script "$work/link.tar.gz"
expect_refusal "symlink in archive" "links or special files"

tar -czf "$work/hard.tar.gz" -C "$work/src" --transform 's,^copy$,blood2,' blood blood std-store
make_script "$work/hard.tar.gz"
expect_refusal "hard link in archive" "links or special files"

tar -czPf "$work/abs.tar.gz" -C "$work/src" --transform 's,^std-store/x$,/tmp/blood-escape,' blood std-store
make_script "$work/abs.tar.gz"
expect_refusal "absolute path in archive" "unsafe paths"

tar -czPf "$work/dots.tar.gz" -C "$work/src" --transform 's,^std-store/x$,std-store/../../escape,' blood std-store
make_script "$work/dots.tar.gz"
expect_refusal ".. in archive" "unsafe paths"

make_script "$work/good.tar.gz"
fresh
run || bad "clean install"
[ "$(cat "$work/out")" = "$(echo "$work"/cache/blood-*)" ] || bad "clean install: wrong path on stdout"
ok "clean install prints its directory"

mv "$work/good.tar.gz" "$work/gone.tar.gz"
run || bad "second run needed the archive"
ok "second run does nothing"
mv "$work/gone.tar.gz" "$work/good.tar.gz"

echo other > "$(cat "$work/out")/.archive-sha256"
if run; then bad "unknown directory was accepted"; fi
grep -q "not the pinned release" "$work/log" || bad "unknown directory: wrong message"
ok "refuses to overwrite an unknown directory"

fresh
pids=()
for i in 1 2 3 4 5 6; do
  XDG_CACHE_HOME="$work/cache" bash "$work/install.sh" > "$work/out$i" 2> "$work/log" &
  pids+=($!)
done
for pid in "${pids[@]}"; do wait "$pid" || bad "parallel installs"; done
[ "$(ls -A "$work/cache" | wc -l)" = 1 ] || bad "parallel installs left temporary directories"
ok "six parallel installs"

fresh
if BLOOD_CC=no-such-clang run; then bad "missing clang was accepted"; fi
grep -q "needs Clang 16 or newer" "$work/log" || bad "missing clang: wrong message"
ok "missing clang is explained"

# The archive is reused without the network, but never when its checksum is wrong.
export BLOOD_ARCHIVE_DIR="$work/kept"
fresh
run || bad "install that keeps the archive"
rm -rf "$work/cache"
mv "$work/good.tar.gz" "$work/gone.tar.gz"
run || bad "the kept archive was not used"
grep -q "its checksum matches" "$work/log" || bad "kept archive: wrong message"
ok "installs from the kept archive"

rm -rf "$work/cache"
echo tampered >> "$(echo "$work"/kept/blood-*.tar.gz)"
if run; then bad "a tampered archive was accepted"; fi
grep -q "wrong checksum and is not used" "$work/log" || bad "tampered archive: wrong message"
mv "$work/gone.tar.gz" "$work/good.tar.gz"
run || bad "a tampered archive stopped the download"
[ "$(sha256sum < "$work/good.tar.gz")" = "$(cat "$work"/kept/blood-*.tar.gz | sha256sum)" ] || bad "the tampered archive was not replaced"
ok "a tampered archive is refused and replaced"
unset BLOOD_ARCHIVE_DIR

echo "$passed passed"
