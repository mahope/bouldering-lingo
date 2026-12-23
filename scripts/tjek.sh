#!/usr/bin/env bash
# Checks everything in indhold/ and data/haller/ with the Blood program in generator/ and prints every problem at once.
# Installs the pinned Blood first if it is missing. Needs Clang; see docs/nyt-site.md.
set -euo pipefail

root=$(cd "$(dirname "$0")/.." && pwd)
PATH="$("$root/scripts/install-blood.sh"):$PATH"
mkdir -p "$root/generator/build"
cd "$root/generator/program"
blood build -o ../build/bl >&2
exec ../build/bl tjek "$root"
