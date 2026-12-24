#!/bin/bash
# Installs the debug build on the running emulator and screenshots the start page with each new feature.
set -x
mkdir -p android-shots
APK=android/app/build/outputs/apk/debug/app-debug.apk
adb install -r "$APK" || exit 1
shot() { sleep "${2:-4}"; adb exec-out screencap -p > "android-shots/$1.png"; }
open() { adb shell am start -a android.intent.action.VIEW -d "$1" com.openpage.browser >/dev/null; }
adb shell am start -n com.openpage.browser/.MainActivity; shot 0-start 8
open "openpage://test/widgets"; shot 1-widgets
adb shell input swipe 540 1800 540 600 300; shot 2-widgets-scrolled 2
open "openpage://test/skin?s=SLICK"; shot 3-slick
open "openpage://test/skin?s=SLICK_NIGHT"; shot 4-slick-night
open "openpage://test/skin?s=SLICK_ROSE"; shot 5-slick-rose
open "openpage://test/ai"; shot 6-ai
open "openpage://test/close"; open "openpage://test/settings"; shot 7-settings
adb shell input swipe 540 1800 540 400 300; shot 8-settings-2 2
adb shell input swipe 540 1800 540 400 300; shot 9-settings-3 2
adb logcat -d -t 300 '*:E' > android-shots/errors.txt || true
