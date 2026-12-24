#!/usr/bin/env bash
# Builds the new site into dist/: type-checks and bundles klient/, then runs the Blood program in generator/.
# Usage: scripts/byg.sh [output directory]. Needs `npm ci --ignore-scripts` and Clang; see docs/nyt-site.md.
set -euo pipefail

root=$(cd "$(dirname "$0")/.." && pwd)
out=$(realpath -m "${1:-$root/dist}")
PATH="$("$root/scripts/install-blood.sh"):$PATH"
cd "$root"

node_modules/.bin/tsc -p klient
node_modules/.bin/tsc -p klient/sw
rm -rf klient/build
bundle=(node_modules/.bin/esbuild --bundle --minify --target=es2020,chrome111,firefox113,safari16.2 --log-level=warning)
# The files the site serves as they are. Those with a name in front would otherwise get an address the old site used for
# another file, and during an exchange a browser could keep the wrong one.
"${bundle[@]}" klient/side.ts klient/haller.ts klient/grader.ts ape=klient/ape-index.ts klient/del.ts klient/oev.ts quizzen=klient/quiz.ts klient/stil.css klient/oev.css klient/print.css \
    --external:/billeder/* --external:/skrift/* --outdir=klient/build/filer
# The generator completes this one: it knows what to keep offline.
"${bundle[@]}" klient/sw/sw.ts --outdir=klient/build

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
