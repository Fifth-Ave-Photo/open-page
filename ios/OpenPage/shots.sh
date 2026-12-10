#!/bin/bash
# App Store screenshots: fresh install on the iPhone 17 Pro Max simulator, clean status bar,
# then the app walks through its screens (-shots) while this script captures them.
cd "$(dirname "$0")"
export DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer
DEV="iPhone 17 Pro Max"
LANGC="${SHOT_LANG:-en}"
OUT="shots/$LANGC"; mkdir -p "$OUT"
echo running > shots/status.txt
xcodebuild -project OpenPage.xcodeproj -scheme OpenPage -configuration Debug -sdk iphonesimulator \
  -destination "platform=iOS Simulator,name=$DEV" -derivedDataPath build CODE_SIGNING_ALLOWED=NO build > shots/build.log 2>&1 || { echo "build failed" > shots/status.txt; exit 1; }
APP=$(find build/Build/Products/Debug-iphonesimulator -maxdepth 1 -name "*.app" | head -1)
xcrun simctl boot "$DEV" 2>/dev/null; open -a Simulator; xcrun simctl bootstatus "$DEV" -b >/dev/null 2>&1
xcrun simctl status_bar "$DEV" override --time "9:41" --batteryState charged --batteryLevel 100 --cellularMode active --cellularBars 4 --wifiBars 3 --operatorName ""
xcrun simctl ui "$DEV" appearance "${SHOT_APPEARANCE:-light}"
xcrun simctl terminate "$DEV" com.openpage.browser.ios >/dev/null 2>&1
xcrun simctl uninstall "$DEV" com.openpage.browser.ios >/dev/null 2>&1
xcrun simctl install "$DEV" "$APP"
xcrun simctl launch "$DEV" com.openpage.browser.ios -shots -AppleLanguages "($LANGC)" -AppleLocale "$LANGC" >/dev/null
DATA=$(xcrun simctl get_app_container "$DEV" com.openpage.browser.ios data)/Documents
last=""
for i in $(seq 1 600); do
  r=$(cat "$DATA/shot-request.txt" 2>/dev/null)
  if [ "$r" = "finished" ]; then break; fi
  if [ -n "$r" ] && [ "$r" != "$last" ]; then
    xcrun simctl io "$DEV" screenshot --type=png "$OUT/$r.png" >/dev/null 2>&1
    printf "%s" "$r" > "$DATA/shot-done.txt"; last="$r"
  fi
  sleep 0.3
done
echo done > shots/status.txt
