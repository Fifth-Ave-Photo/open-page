#!/bin/bash
# CI: installs the simulator build (from the mobile-check workflow) and screenshots the new features.
set -x
cd "$(dirname "$0")"
OUT="$GITHUB_WORKSPACE/ios-shots"; mkdir -p "$OUT"
APP=$(find build/Build/Products/Debug-iphonesimulator -maxdepth 1 -name "*.app" | head -1)
[ -n "$APP" ] || exit 1
UDID=$(xcrun simctl list devices available -j | python3 -c "import json,sys;d=json.load(sys.stdin)['devices'];print(next(x['udid'] for k,v in d.items() if 'iOS' in k for x in v if x['name'].startswith('iPhone')))")
xcrun simctl boot "$UDID"; xcrun simctl bootstatus "$UDID" -b >/dev/null
xcrun simctl install "$UDID" "$APP"
xcrun simctl launch "$UDID" com.openpage.browser.ios; sleep 8
shot() { sleep "${2:-4}"; xcrun simctl io "$UDID" screenshot --type=png "$OUT/$1.png"; }
go() { xcrun simctl openurl "$UDID" "$1"; }
shot 0-start 2
go "openpage://test/widgets"; shot 1-widgets
go "openpage://test/style?clock=analog&notes=checklist&weather=forecast&calendar=week"; shot 2-styles
go "openpage://test/skin?s=slick"; shot 3-slick
go "openpage://test/skin?s=slickNight"; shot 4-slick-night
go "openpage://test/style?clock=flip&notes=sticky&weather=big&calendar=day"; go "openpage://test/skin?s=slickRose"; shot 5-rose-styles
go "openpage://test/ai"; shot 6-ai
go "openpage://test/close"; sleep 1; go "openpage://test/settings"; shot 7-settings
xcrun simctl spawn "$UDID" log show --last 3m --predicate 'process == "OpenPage"' --style compact 2>/dev/null | grep -iE "error|fault" | tail -50 > "$OUT/errors.txt" || true
