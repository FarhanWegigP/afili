#!/bin/zsh
# shot.sh <folder> <nama> [cmd ...] — kirim perintah dev ke app, tunggu, screenshot simulator
dir=$1; nama=$2; shift 2
mkdir -p "$dir"
for u in "$@"; do
  curl -s "http://localhost:8099/push?$(python3 -c 'import sys,urllib.parse;print(urllib.parse.quote(sys.argv[1],safe="/?=&%"))' "$u")" >/dev/null
  sleep ${JEDA:-1.5}
done
sleep 0.6
xcrun simctl io booted screenshot --type=png "$dir/$nama.png" >/dev/null 2>&1 && echo "$dir/$nama.png"
