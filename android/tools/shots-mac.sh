#!/bin/bash
# Runs Open Page in an Android emulator on this Mac and takes the Google Play screenshots.
set -e
HERE="$(cd "$(dirname "$0")" && pwd)"
T="$HOME/Library/OpenPageAndroid"
DEV="${1:-pixel_7}"; AVD="${2:-openpage}"; OUT="${3:-screens}"
STATUS="$HERE/shots-status.txt"; echo "running" > "$STATUS"
exec > >(tee "$HERE/shots-log.txt") 2>&1
trap 'echo "failed" > "$STATUS"' ERR
export JAVA_HOME="$T/jdk/Contents/Home"; export PATH="$JAVA_HOME/bin:$PATH"
export ANDROID_HOME="$T/sdk"; export ANDROID_SDK_ROOT="$ANDROID_HOME"
SDKM="$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager"
ADB="$ANDROID_HOME/platform-tools/adb"
IMG="system-images;android-36;google_apis;x86_64"
[ "$(uname -m)" = "arm64" ] && IMG="system-images;android-36;google_apis;arm64-v8a"
echo "== Installing the emulator (first time only)"
"$SDKM" "emulator" "$IMG" > /dev/null
if ! "$ANDROID_HOME/cmdline-tools/latest/bin/avdmanager" list avd | grep -q "Name: $AVD\$"; then
  echo no | "$ANDROID_HOME/cmdline-tools/latest/bin/avdmanager" create avd -n "$AVD" -k "$IMG" -d "$DEV"
fi
echo "== Building the test version"
cd "$HERE/OpenPage"
"$T/gradle-8.14.3/bin/gradle" --no-daemon -q :app:assembleDebug
APK="$HERE/OpenPage/app/build/outputs/apk/debug/app-debug.apk"
echo "== Starting the emulator"
"$ANDROID_HOME/emulator/emulator" -avd "$AVD" -no-window -no-audio -no-boot-anim -no-snapshot -gpu swiftshader_indirect > "$HERE/emulator-log.txt" 2>&1 &
"$ADB" wait-for-device
until [ "$("$ADB" shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = "1" ]; do sleep 3; done
"$ADB" shell settings put global hide_error_dialogs 1
"$ADB" shell settings put global window_animation_scale 0; "$ADB" shell settings put global transition_animation_scale 0; "$ADB" shell settings put global animator_duration_scale 0
sleep 45
"$ADB" shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS > /dev/null || true
"$ADB" uninstall com.openpage.browser > /dev/null 2>&1 || true
"$ADB" install -r "$APK"
"$ADB" shell settings put global sysui_demo_allowed 1
D() { "$ADB" shell am broadcast -a com.android.systemui.demo -e command "$@" > /dev/null; }
D enter; D clock -e hhmm 0941; D battery -e level 100 -e plugged false; D network -e wifi show -e level 4 -e fully true -e mobile hide; D notifications -e visible false
mkdir -p "$HERE/$OUT"
"$ADB" logcat -c
shot() { sleep 2; "$ADB" shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS > /dev/null 2>&1 || true; sleep 1; "$ADB" exec-out screencap -p > "$HERE/$OUT/$1.png"; echo "shot $1"; }
open_url() { "$ADB" shell am start -a android.intent.action.VIEW -d "$1" com.openpage.browser > /dev/null; }
hook() { open_url "openpage://test/$1"; }
"$ADB" shell am start -n com.openpage.browser/.MainActivity > /dev/null; sleep 8
shot 1-start
open_url https://en.wikipedia.org/wiki/Lighthouse; sleep 12; hook hidebanners; sleep 2
shot 2-browse
hook closeblank; sleep 2
for u in https://en.wikipedia.org/wiki/Coffee https://en.wikipedia.org/wiki/Aurora https://www.openstreetmap.org/; do open_url "$u"; sleep 10; hook hidebanners; done
hook first; sleep 4; hook tabs; sleep 4
shot 3-tabs
hook "tabsearch?q=aur"; sleep 3
shot 4-search
hook close; sleep 2
open_url https://es.wikipedia.org/wiki/Aurora_polar; sleep 12; hook hidebanners; sleep 1
hook "translate?to=en"; sleep 10
shot 5-translate
hook private; sleep 4
shot 6-private
hook public; sleep 2; hook settings; sleep 3
shot 7-settings
"$ADB" logcat -d -b crash > "$HERE/crash-log.txt" || true
"$ADB" logcat -d -s OpenPage chromium AndroidRuntime > "$HERE/app-log.txt" || true
"$ADB" emu kill || true
echo "done" > "$STATUS"
echo "== Screenshots are in $OUT/"
