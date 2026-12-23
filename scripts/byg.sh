#!/usr/bin/env bash
# Builds the new site into dist/: type-checks and bundles klient/, then runs the Blood program in generator/.
# Usage: scripts/byg.sh [output directory]. Needs `npm ci --ignore-scripts` and Clang; see docs/nyt-site.md.
set -euo pipefail

root=$(cd "$(dirname "$0")/.." && pwd)
out=${1:-$root/dist}
PATH="$("$root/scripts/install-blood.sh"):$PATH"
cd "$root"

node_modules/.bin/tsc -p klient
rm -rf klient/build
node_modules/.bin/esbuild klient/side.ts klient/haller.ts klient/stil.css --bundle --minify --target=es2020,chrome111,firefox113,safari16.2 \
    --external:/billeder/* --external:/skrift/* --outdir=klient/build --log-level=warning

mkdir -p generator/build
(cd generator/program && blood build -o ../build/bl >&2)

# The site is written to a new directory and swapped in at the end, so a failed build leaves the old one alone and no
# page from an earlier build is left behind.
new=$(mktemp -d "$out.XXXXXX")
trap 'rm -rf "$new"' EXIT
generator/build/bl byg "$root" klient/build "$new"
chmod 755 "$new"
if [ -e "$out" ] && [ ! -f "$out/stil.css" ]; then
    echo "byg.sh: $out exists and is not a built site, so it is left alone" >&2
    exit 1
fi
rm -rf "$out"
mv "$new" "$out"
