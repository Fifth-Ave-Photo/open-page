#!/bin/bash
# Builds a release of the Open Page iPhone app and uploads it to App Store Connect for TestFlight.
# Uses the Apple developer account that is signed in to Xcode. Writes upload.log and upload-status.txt.
cd "$(dirname "$0")"
export DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer
echo "archiving" > upload-status.txt
rm -rf build/OpenPage.xcarchive build/export 2>/dev/null
xcodebuild -project OpenPage.xcodeproj -scheme OpenPage -configuration Release -destination "generic/platform=iOS" \
  -archivePath build/OpenPage.xcarchive -allowProvisioningUpdates archive > upload.log 2>&1 || { echo "archive failed" > upload-status.txt; grep -E "error:" upload.log | sort -u > upload-errors.txt; exit 1; }
echo "uploading" > upload-status.txt
xcodebuild -exportArchive -archivePath build/OpenPage.xcarchive -exportOptionsPlist Config/ExportOptions.plist \
  -exportPath build/export -allowProvisioningUpdates >> upload.log 2>&1 || { echo "upload failed" > upload-status.txt; grep -E "error" upload.log | sort -u > upload-errors.txt; exit 1; }
echo "uploaded" > upload-status.txt
