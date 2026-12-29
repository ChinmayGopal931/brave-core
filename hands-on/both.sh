#!/bin/bash
# both.sh <fixed browser>: does each report's steps in the official Nightly first and then in the browser with the fixes.
cd "$(dirname "$0")"; export GH_TOKEN=; V=${NIGHTLY:-1.104.36}; N=/work/nightly
command -v openbox > /dev/null && python3 -c 'import websocket' 2>/dev/null || sudo apt-get install -y -qq xvfb openbox imagemagick python3-websocket > /dev/null
if [ ! -x $N/opt/brave.com/brave-nightly/brave ]; then mkdir -p $N; curl -fsSL -o /work/nightly.deb "https://github.com/brave/brave-browser/releases/download/v$V/brave-browser-nightly_${V}_amd64.deb" && dpkg -x /work/nightly.deb $N && rm /work/nightly.deb; fi
for s in refused added; do
  for w in "nightly $N/opt/brave.com/brave-nightly/brave" "fixed $1"; do set -- $w "$1"; echo; echo "############ $s in $1"; ./run.sh $s "$2" "$1" 2>&1; set -- "$3"; sleep 3; done
done
echo; echo "############ summary"; grep -H "RESULT" /work/logs/result-*.txt | sed 's#.*/result-##'
rm -rf /work/logs/shots; cp -r /work/shots /work/logs/shots
