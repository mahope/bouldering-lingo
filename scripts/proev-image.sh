#!/usr/bin/env bash
# Builds the image and tests the very files it serves: every address against the old site, headers, compression and
# caching, and the browser tests in Chromium. CI runs this, and so can you.
#
#   scripts/proev-image.sh [image]     default: bouldering-lingo
#
# Everything talks over a Docker network of its own, so no port is taken on the machine. The image is kept, the rest removed.
set -euo pipefail

cd "$(dirname "$0")/.."
image=${1:-bouldering-lingo}
id="bouldering-lingo-proeve-$$"
logs=$(mktemp -d)
cleanup() {
  docker ps -aq --filter "label=proeve=$id" | xargs -r docker rm -f -v >/dev/null 2>&1 || true
  docker network rm "$id" >/dev/null 2>&1 || true
  docker rmi "$id-byg" "$id" >/dev/null 2>&1 || true
  rm -rf "$logs"
}
trap cleanup EXIT

docker build -t "$image" .
docker build -q --target byg -t "$id-byg" . >/dev/null
docker build -f tests/Dockerfile --build-arg "BYG=$id-byg" -t "$id" .

docker network create "$id" >/dev/null
docker run -d --label "proeve=$id" --network "$id" --network-alias ny "$image" >/dev/null
# The old site, served as it was: the same nginx with its files and its configuration.
nginx=$(sed -n 's/^FROM \(nginx:[^ ]*\).*/\1/p' Dockerfile)
old=$(docker create --label "proeve=$id" --network "$id" --network-alias gammel "$nginx")
site=$logs/gammel
mkdir "$site"
docker run --rm --label "proeve=$id" "$id" sh -c 'tar -c -C dist.facit-*/site .' | tar -x -C "$site"
docker cp "$site/nginx.conf" "$old:/etc/nginx/conf.d/default.conf"
rm "$site/nginx.conf" "$site/CNAME"
docker cp "$site/." "$old:/usr/share/nginx/html/"
docker start "$old" >/dev/null

failed=0
names=()
pids=()
check() {
  local name=$1
  shift
  docker run --rm --init --label "proeve=$id" --network "$id" --shm-size=1g "$id" "$@" > "$logs/$name.log" 2>&1 &
  names+=("$name")
  pids+=($!)
}
wait_all() {
  for i in "${!pids[@]}"; do
    if wait "${pids[$i]}"; then echo "== ${names[$i]}: ok"; else echo "== ${names[$i]}: FEJL"; failed=1; fi
    cat "$logs/${names[$i]}.log"
  done
  names=()
  pids=()
}
# The servers first: with a server that does not answer, the rest means nothing.
check nginx node tests/drift/nginx.mjs --address http://ny
check adresser node tests/drift/adresser.mjs --gammel http://gammel --ny http://ny
check sammenlign node scripts/sammenlign.mjs
wait_all
# Two at a time, so a small runner has memory for the browsers.
check sider-1 node tests/browser/nyt.mjs chromium part=1/2
check sider-2 node tests/browser/nyt.mjs chromium part=2/2
wait_all
check oevelser-1 node tests/browser/oevelser.mjs chromium part=1/2
check oevelser-2 node tests/browser/oevelser.mjs chromium part=2/2
wait_all
exit "$failed"
