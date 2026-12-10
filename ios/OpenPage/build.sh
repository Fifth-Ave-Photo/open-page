#!/bin/bash
# Builds Open Page for the iPhone Simulator, installs it and launches it. Writes build.log and status.txt.
cd "$(dirname "$0")"
export DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer
DEV="${DEVICE:-iPhone 17 Pro}"
echo "building" > status.txt
xcodebuild -project OpenPage.xcodeproj -scheme OpenPage -configuration Debug -sdk iphonesimulator \
  -destination "platform=iOS Simulator,name=$DEV" -derivedDataPath build CODE_SIGNING_ALLOWED=NO build > build.log 2>&1
code=$?
grep -E "error:|warning: .*(deprecated|unused)" build.log | sort -u > errors.txt
if [ $code -ne 0 ]; then echo "failed $code" > status.txt; exit 1; fi
APP=$(find build/Build/Products/Debug-iphonesimulator -maxdepth 1 -name "*.app" | head -1)
xcrun simctl boot "$DEV" 2>/dev/null
open -a Simulator
xcrun simctl bootstatus "$DEV" -b >/dev/null 2>&1
xcrun simctl terminate "$DEV" com.openpage.browser.ios >/dev/null 2>&1
xcrun simctl install "$DEV" "$APP" >> build.log 2>&1
xcrun simctl launch "$DEV" com.openpage.browser.ios >> build.log 2>&1
echo "ok" > status.txt
