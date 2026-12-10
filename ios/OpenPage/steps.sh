#!/bin/bash
# Launches the app in test mode (it walks through its features by itself) and takes a screenshot of each.
cd "$(dirname "$0")"
export DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer
mkdir -p steps
echo running > steps/status.txt
shot() { xcrun simctl io booted screenshot --type=jpeg "steps/$1.jpg" >/dev/null 2>&1; }
xcrun simctl launch --terminate-running-process booted com.openpage.browser.ios -uitest -AppleLanguages "(${TEST_LANG:-es})" -AppleLocale "${TEST_LANG:-es}" > /dev/null
T0=$(date +%s)
at() { while [ $(( $(date +%s) - T0 )) -lt $1 ]; do sleep 0.5; done; shot "$2"; }
at 14 1-shield; at 24 2-spanish; at 34 3-translated; at 40 4-private; at 44 5-tabs; at 49 6-settings
xcrun simctl spawn booted log show --last 3m --style compact --predicate 'subsystem == "com.openpage.browser.ios"' > steps/log.txt 2>&1
echo done > steps/status.txt
