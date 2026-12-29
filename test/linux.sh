#!/bin/bash
cd "$(dirname "$0")/.."; . test/common.sh; APP="$1"
export XDG_SESSION_TYPE=x11; unset WAYLAND_DISPLAY
openbox & sleep 1; xsetroot -solid '#7799bb' 2>/dev/null; picom --backend xrender & sleep 1
xterm -geometry 60x20+700+80 -e sleep 900 & sleep 1
shot() { import -window root "out/$1.png"; }
mark; "$APP" > out/app.txt 2>&1 & PID=$!
did "^started, hotkey True" "starts, and Ctrl+Alt+M is its own" 100; sleep 4
WIN=$(xdotool search --name '^Purrr-sor$' | tail -1); ok $([ -n "$WIN" ]; echo $?) "its window is open"; shot 1-window
xdotool windowmove "$WIN" 0 60; sleep 1
mark; for x in $(seq 200 25 1100); do xdotool mousemove $x 520; sleep 0.02; done; did "Walk White" "walks after the mouse"; shot 2-walk; sleep 2; shot 3-sits
PET=$(xdotool search --name '^Purrr-sor pet$' | tail -1); eval $(xdotool getwindowgeometry --shell "$PET"); echo "      pet window $X,$Y ${WIDTH}x$HEIGHT, mouse at 1100,520"
xdotool mousemove $((X+WIDTH/2)) $((Y+HEIGHT*2/3)); eval $(xdotool getmouselocation --shell); ok $([ "$WINDOW" != "$PET" ]; echo $?) "the mouse reaches what is behind the pet"
xdotool mousemove 1100 350; sleep 2
mark; xdotool click 1; did "Swat" "swats at a click"; sleep 0.1; shot 4-click; sleep 1
mark; for i in 1 2 3 4 5 6; do xdotool click 5; sleep 0.05; done; did "Roll" "rolls at the wheel"; shot 5-roll; sleep 3
mark; xdotool mousedown 1; for i in $(seq 1 40); do xdotool mousemove $((1100-i*6)) 350; sleep 0.02; done; did "Hold" "holds on to a drag"; shot 6-drag; xdotool mouseup 1; sleep 2
mark; for i in $(seq 1 14); do xdotool mousemove $((800+(i%2)*300)) 350; sleep 0.05; done; did "Dizzy" "falls over when shaken" 30; sleep 1; shot 7-dizzy; sleep 5
mark; xdotool key XF86AudioRaiseVolume; did "Mew" "speaks at the volume keys"; sleep 0.5; shot 8-mew; sleep 2
mark; xdotool mousemove 1000 500; did "Trick" "shows its trick" 80; sleep 1; shot 9-trick
mark; xdotool key ctrl+alt+m; did "^off" "Ctrl+Alt+M pauses it"; sleep 1; ok $([ -z "$(xdotool search --onlyvisible --name '^Purrr-sor pet$')" ]; echo $?) "paused: nothing on the desktop"
mark; xdotool key ctrl+alt+m; did "^on" "and again brings it back"
xdotool windowclose "$WIN"; sleep 1; "$APP"; sleep 2; WIN=$(xdotool search --onlyvisible --name '^Purrr-sor$' | tail -1); ok $([ -n "$WIN" ]; echo $?) "opening it again shows the window of the first copy"; ok $([ $(pgrep -c Purrr-sor) = 1 ]; echo $?) "one copy only"
xdotool windowmove "$WIN" 0 60 mousemove 420 640; sleep 1; shot 10-window
# Every page of the window, the second row of animals and the pet over the window
for t in 480:a-animals 665:b-moves 850:c-settings; do xdotool mousemove ${t%%:*} 192 click 1; sleep 1; shot 11-${t##*:}; done
xdotool mousemove 480 192 click 1; sleep 1; xdotool mousemove 620 670 click 1; sleep 3; shot 12-chosen
xdotool mousemove 90 690; sleep 2; shot 13-hover
top -b -n 3 -d 3 -p $PID | tail -1 | awk '{print "      processor "$9" %, memory "$6}'
xdotool windowclose "$WIN"; xdotool mousemove 1000 400; sleep 14; top -b -n 3 -d 3 -p $PID | tail -1 | awk '{print "      window closed, asleep: processor "$9" %, memory "$6}'
cat ~/.config/autostart/purrr-sor.desktop | tr '\n' ' '; echo; grep -q -- "--tray" ~/.config/autostart/purrr-sor.desktop; ok $? "starts at login"
pkill picom; sleep 1; for x in 1000 950 900 850; do xdotool mousemove $x 300; sleep 0.1; done; sleep 2; shot 14-no-compositor
kill $PID; sleep 3; ok $(! kill -0 $PID 2>/dev/null; echo $?) "ends when asked"
mark; XDG_SESSION_TYPE=wayland "$APP" > out/app2.txt 2>&1 & did "Wayland" "says so on Wayland" 60; sleep 4; shot 15-wayland; kill %% 2>/dev/null
[ -s out/app.txt ] && { echo "      the app printed:"; head -20 out/app.txt; }
tail -40 out/pet.log; echo; [ $bad = 0 ] && echo "all passed" || { echo "$bad failed"; exit 1; }
