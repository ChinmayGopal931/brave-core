#!/bin/bash
# Gets Brave's code and build tools onto a clean GitHub machine, always at /work/src.
set -exo pipefail
cd "$(dirname "$0")"; . ./env.sh
nproc; free -g; lscpu | grep -i 'model name' || true; df -h
sudo rm -rf /usr/share/dotnet /usr/local/lib/android /opt/ghc /usr/local/.ghcup /usr/share/swift /opt/hostedtoolcache/CodeQL || true
sudo docker image prune -af >/dev/null 2>&1 || true
big=$(df --output=avail,target -B1G / /mnt 2>/dev/null | tail -n +2 | sort -rn | awk 'NR==1{print $2}')
base=/mnt/w; [ "$big" = / ] && base=/home/runner/w
sudo mkdir -p "$base" /work; sudo mount --bind "$base" /work; sudo chown "$USER" /work
mkdir -p /work/logs /work/ccache /work/bin /work/src/brave; df -h /work
gcc -O2 -Wall -o /work/bin/redirect redirect.c
sudo apt-get update -qq; sudo apt-get install -y -qq ccache ninja-build python3-setuptools >/dev/null
ccache --version | sed -n 1p; node --version; npm install -g pnpm@11 >/dev/null; pnpm --version
cd /work/src/brave
git init -q .; git config user.name ci; git config user.email ci@example.invalid
git remote add origin https://github.com/brave/brave-core.git
git fetch -q --depth=1 origin "$W_BASE"; git update-ref refs/remotes/origin/master "$W_BASE"
git fetch -q --depth=2 https://github.com/ChinmayGopal931/brave-core.git "$W_HEAD"
git checkout -q -b fix "$W_HEAD"; git log --oneline -2
time pnpm run init --no-history > /work/logs/init.log 2>&1 || { tail -60 /work/logs/init.log; exit 1; }
tail -5 /work/logs/init.log; df -h /work
cd /work/src; time sudo ./build/install-build-deps.sh --no-prompt --no-arm --no-chromeos-fonts > /work/logs/deps.log 2>&1 || { tail -40 /work/logs/deps.log; exit 1; }
