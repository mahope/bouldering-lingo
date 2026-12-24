#!/usr/bin/env bash
# Installs Clang, curl and git in the first stage of the Dockerfile (Debian trixie, as root). The packages come from Debian's
# archive as it was on one date, so the same versions are there for every build, and each file must have the checksum in
# scripts/clang.sha256 before anything is installed.
#
# To upgrade: move the date, run `scripts/install-clang.sh --lock > scripts/clang.sha256` in the same image, commit both.
set -euo pipefail

SNAPSHOT=20261220T000000Z
PACKAGES=(clang lld curl ca-certificates git)

here=$(cd "$(dirname "$0")" && pwd)
rm -f /etc/apt/sources.list.d/* /etc/apt/sources.list
for suite in "debian trixie" "debian trixie-updates" "debian-security trixie-security"; do
  read -r archive name <<< "$suite"
  # http is enough: apt checks the signature of the list, and the list has the checksum of every package.
  echo "deb [check-valid-until=no signed-by=/usr/share/keyrings/debian-archive-keyring.gpg] http://snapshot.debian.org/archive/$archive/$SNAPSHOT $name main"
done > /etc/apt/sources.list
apt-get -o Acquire::Retries=5 update -qq >&2
apt-get -o Acquire::Retries=5 install -y -qq --no-install-recommends --download-only "${PACKAGES[@]}" >&2
cd /var/cache/apt/archives
if [ "${1:-}" = --lock ]; then
  sha256sum -- *.deb
  exit
fi
# Both ways: nothing with another checksum, and nothing that is not on the list.
sha256sum --check --quiet --strict "$here/clang.sha256"
diff <(ls -- *.deb) <(sed 's/^[0-9a-f]*  //' "$here/clang.sha256") || { echo "install-clang: the packages are not the ones in clang.sha256" >&2; exit 1; }
apt-get install -y -qq --no-install-recommends --no-download "${PACKAGES[@]}" >&2
rm -rf /var/cache/apt/archives/*.deb /var/lib/apt/lists/*
clang --version | head -n 1
