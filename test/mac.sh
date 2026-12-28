#!/bin/bash
# mac.sh <Purrr-sor-mac.zip>
cd "$(dirname "$0")/.."; . test/common.sh
swiftc -O test/hand.swift -o hand 2>&1 | grep error; rm -rf try; mkdir try; ditto -x -k "$1" try
shot() { screencapture -x "out/$1.png"; }
echo "      macOS $(sw_vers -productVersion)"; system_profiler SPDisplaysDataType | grep -i resolution
spctl -a -vv try/Purrr-sor.app 2>&1 | head -3
# Pictures leave the pet out unless this is on.
mkdir -p "$HOME/Library/Application Support/Purrr-sor"; echo '{"AutoStart":true,"Breed":27,"Dizzy":true,"Hold":true,"InScreenshots":true,"Marker":0,"MarkerColour":0,"MarkerSize":14,"Mew":true,"Outside":true,"Roll":true,"Size":75,"Sleep":true,"Sounds":true,"Swat":true,"Trick":true,"Volume":40}' > "$HOME/Library/Application Support/Purrr-sor/settings.json"
mark; open --env PURRR_SOR_LOG="$PURRR_SOR_LOG" --stdout out/app.txt --stderr out/app.txt try/Purrr-sor.app
did "^started, hotkey True" "starts, and Control+Option+M is its own" 150; PID=$(pgrep -x Purrr-sor)
for i in $(seq 1 90); do [ -n "$(./hand windows | grep '^0 ')" ] && break; sleep 0.5; done; echo "      window after $((i/2)) s more"; sleep 3; shot 1-window; ./hand windows
read -r L WX WY WW WH <<< "$(./hand windows | grep '^0 ' | head -1)"; ok $([ -n "$WW" ]; echo $?) "its window is open"
./hand path 1 1 60 700; sleep 4; mark; ./hand path 40 15 700 700; did "Walk White" "walks after the mouse"; shot 2-walk; sleep 2; shot 3-sits
mark; ./hand click 700 700; did "Swat" "swats at a click"; shot 4-click; sleep 2
mark; ./hand scroll -3; did "Roll" "rolls at the wheel"; shot 5-roll; sleep 3
mark; ./hand down; ./hand path 40 15 400 700 held; did "Hold" "holds on to a drag"; shot 6-drag; ./hand up; sleep 2
mark; for i in 1 2 3 4 5 6 7; do ./hand path 3 12 700 700; ./hand path 3 12 400 700; done; did "Dizzy" "falls over when shaken" 30; sleep 1; shot 7-dizzy; sleep 5
osascript -e 'set volume output volume 30'; sleep 1; mark; osascript -e 'set volume output volume 60'; did "Mew" "speaks when the volume changes"; sleep 0.5; shot 8-mew; sleep 2
mark; ./hand path 20 15 300 600; did "Trick" "shows its trick" 80; sleep 1; shot 9-trick
mark; ./hand key 46 x; did "^off" "Control+Option+M pauses it"; sleep 1; shot 9b-paused; mark; ./hand key 46 x; did "^on" "and again brings it back"
if [ -n "$WW" ]; then
  R=$((WX+350))
  for t in "110 a-animals" "315 b-moves" "520 c-settings"; do set -- $t; ./hand click $((R+$1)) $((WY+130)); sleep 1; shot 10-$2; done
  ./hand click $((R+110)) $((WY+130)); sleep 1; ./hand click $((R+90)) $((WY+520)); sleep 3; shot 11-chosen; ./hand path 5 10 $((WX+60)) $((WY+WH-50)); sleep 2; shot 12-hover
fi
ps -o pcpu,rss -p $PID | tail -1 | awk '{print "      processor "$1" % since the start, memory "int($2/1024)" MB"}'
top -l 3 -s 3 -pid $PID -stats cpu,mem | tail -1 | sed 's/^/      window open: /'
[ -n "$WW" ] && { ./hand click $((WX+14)) $((WY+14)); sleep 2; ok $([ -z "$(./hand windows | grep '^0 ')" ]; echo $?) "the window closes, the pet stays"; }
./hand path 10 15 600 500; sleep 14; top -l 3 -s 3 -pid $PID -stats cpu,mem | tail -1 | sed 's/^/      window closed, asleep: /'; shot 13-asleep
open try/Purrr-sor.app; sleep 3; ok $([ -n "$(./hand windows | grep '^0 ')" ]; echo $?) "opening it again shows the window"; ok $([ "$(pgrep -x Purrr-sor | wc -l | tr -d ' ')" = 1 ]; echo $?) "one copy only"
plutil -lint "$HOME/Library/LaunchAgents/com.purrr-sor.app.plist"; ok $? "starts at login"
kill $PID; sleep 3; ok $(! kill -0 $PID 2>/dev/null; echo $?) "ends when asked"
[ -s out/app.txt ] && { echo "      the app printed:"; head -20 out/app.txt; }
ls ~/Library/Logs/DiagnosticReports 2>/dev/null | grep -i purrr && cp ~/Library/Logs/DiagnosticReports/*urrr* out/
tail -40 out/pet.log; echo; [ $bad = 0 ] && echo "all passed" || { echo "$bad failed"; exit 1; }
