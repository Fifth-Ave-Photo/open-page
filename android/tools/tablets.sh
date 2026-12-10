#!/bin/bash
# Tablet screenshots for Google Play: a 7-inch and a 10-inch tablet emulator.
HERE="$(cd "$(dirname "$0")" && pwd)"
T="$HOME/Library/OpenPageAndroid"; AVDM="$T/sdk/cmdline-tools/latest/bin/avdmanager"
export JAVA_HOME="$T/jdk/Contents/Home"; export ANDROID_HOME="$T/sdk"
"$AVDM" list device -c > "$HERE/devices.txt" 2>/dev/null
SEVEN=$(grep -m1 -iE '^Nexus 7 2013$|^Nexus 7$' "$HERE/devices.txt"); [ -z "$SEVEN" ] && SEVEN="7in WSVGA (Tablet)"
TEN=$(grep -m1 -iE '^pixel_tablet$' "$HERE/devices.txt"); [ -z "$TEN" ] && TEN="10.1in WXGA (Tablet)"
bash "$HERE/shots-mac.sh" "$SEVEN" openpage7 screens-7in
bash "$HERE/shots-mac.sh" "$TEN" openpage10 screens-10in
echo "tablets-done" > "$HERE/shots-status.txt"
