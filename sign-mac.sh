#!/bin/bash
# Builds Open Page for Mac, signs it with your Developer ID and has Apple check (notarize) it.
# Run on a Mac:  bash sign-mac.sh      Nothing is uploaded or published, except the app to Apple for its check.
# OPENPAGE_TEST=1 builds without your certificate, to test this script.
cd "$(dirname "$0")" || exit 1
stop() { echo; echo "STOPPED: $1"; echo "Copy this message into the chat."; exit 1; }
step() { echo; echo "==> $1"; }
[ "$(uname)" = Darwin ] || stop "this has to run on a Mac."
VERSION=$(/usr/bin/sed -n 's/^  "version": "\(.*\)",$/\1/p' package.json | head -1)
LOG="$PWD/build-log.txt"; : > "$LOG"
quiet() { "$@" >> "$LOG" 2>&1 || { tail -25 "$LOG"; return 1; }; }
echo "Open Page $VERSION for Mac"

if [ -z "$OPENPAGE_TEST" ]; then
  step "1 of 5: Finding your Apple certificate"
  xcrun --find notarytool >/dev/null 2>&1 || { xcode-select --install 2>/dev/null; stop "Apple's developer tools are missing. Finish the install window that opened, then run this again."; }
  IDS=$(security find-identity -v -p codesigning | sed -n 's/.*"Developer ID Application: \(.*\)"$/\1/p' | sort -u)
  [ -n "$IDS" ] || stop "no working Developer ID Application certificate with its private key was found on this Mac."
  if [ "$(echo "$IDS" | wc -l | tr -d ' ')" -gt 1 ]; then
    echo "More than one certificate found:"; echo "$IDS" | nl
    read -r -p "Type the number for Fifth Avenue Photographic: " N
    case "$N" in ''|*[!0-9]*) stop "that was not a number.";; esac
    IDS=$(echo "$IDS" | sed -n "${N}p"); [ -n "$IDS" ] || stop "that number is not in the list."
  fi
  NAME="$IDS"
  export APPLE_TEAM_ID=$(echo "$NAME" | sed -n 's/.*(\([A-Z0-9]\{10\}\))$/\1/p')
  [ -n "$APPLE_TEAM_ID" ] || stop "could not read the Team ID from the certificate: $NAME"
  echo "Found: $NAME"
  if [ -d "/Applications/Open Page.app" ]; then
    OLD=$(codesign -dv --verbose=2 "/Applications/Open Page.app" 2>&1 | sed -n 's/^TeamIdentifier=//p')
    echo "Team of the Open Page you have installed: ${OLD:-none}"
    if [ -n "$OLD" ] && [ "$OLD" != "not set" ] && [ "$OLD" != "$APPLE_TEAM_ID" ]; then
      stop "your installed Open Page was signed by a different team ($OLD). Existing users could not update to this build."
    fi
  fi

  step "2 of 5: Signing in to Apple"
  echo "The password here is an app-specific password from account.apple.com (like xxxx-xxxx-xxxx-xxxx), not your normal one."
  read -r -p "Apple developer email: " APPLE_ID
  read -r -s -p "App-specific password (nothing shows while you paste): " APPLE_APP_SPECIFIC_PASSWORD; echo
  export APPLE_ID APPLE_APP_SPECIFIC_PASSWORD
  OUT=$(xcrun notarytool history --apple-id "$APPLE_ID" --team-id "$APPLE_TEAM_ID" --password "$APPLE_APP_SPECIFIC_PASSWORD" 2>&1) || { echo "$OUT" | tail -5; stop "Apple did not accept the sign-in."; }
  echo "Apple accepted the sign-in."
fi

step "3 of 5: Getting the build tools"
NODE_OK=$(node -p 'process.versions.node.split(".")[0] >= 22' 2>/dev/null)
if [ "$NODE_OK" != true ]; then
  case "$(uname -m)" in arm64) A=arm64;; *) A=x64;; esac
  URL=https://nodejs.org/dist/latest-v22.x
  SUMS=$(curl -fsSL "$URL/SHASUMS256.txt") || stop "could not reach nodejs.org."
  LINE=$(echo "$SUMS" | grep "darwin-$A.tar.gz\$"); FILE=${LINE##* }
  mkdir -p .tools && curl -fL --progress-bar -o ".tools/$FILE" "$URL/$FILE" || stop "could not download Node.js."
  [ "$(shasum -a 256 ".tools/$FILE" | cut -d' ' -f1)" = "${LINE%% *}" ] || stop "the Node.js download was damaged. Run this again."
  tar -xzf ".tools/$FILE" -C .tools || stop "could not unpack Node.js."
  export PATH="$PWD/.tools/${FILE%.tar.gz}/bin:$PATH"
fi
echo "Node.js $(node -v)"
export GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=url.https://github.com/.insteadOf GIT_CONFIG_VALUE_0=ssh://git@github.com/
# The build tools don't need your Apple password, so keep it away from them.
env -u APPLE_ID -u APPLE_APP_SPECIFIC_PASSWORD npm ci >> "$LOG" 2>&1 || { tail -25 "$LOG"; stop "could not download the parts Open Page is built from."; }
quiet env -u APPLE_ID -u APPLE_APP_SPECIFIC_PASSWORD npm run build:preload || stop "the first build step failed."

step "4 of 5: Building and signing (often 10 to 30 minutes; Apple's check is part of this)"
echo "If your Mac asks to use the key in your keychain, type your Mac password and click Always Allow."
cp package.json .package.json.bak
node -e 'const fs=require("fs"),p=JSON.parse(fs.readFileSync("package.json","utf8"));if(!process.env.OPENPAGE_TEST)delete p.build.mac.identity;p.macAutoUpdate=true;fs.writeFileSync("package.json",JSON.stringify(p,null,2))'
rm -rf dist
if [ -n "$OPENPAGE_TEST" ]; then
  quiet npx electron-builder --mac zip --x64 --arm64 -c.mac.notarize=false --publish never; OK=$?
else
  CSC_NAME="$NAME" quiet npx electron-builder --mac zip --x64 --arm64 -c.mac.notarize=false -c.forceCodeSigning=true --publish never; OK=$?
fi
mv .package.json.bak package.json
unset APPLE_APP_SPECIFIC_PASSWORD
[ "$OK" = 0 ] || stop "building or signing failed."

step "5 of 5: Checking the result"
python3 -m venv .tools/evs >> "$LOG" 2>&1 && .tools/evs/bin/pip -q install castlabs-evs==1.3.4 >> "$LOG" 2>&1
for APP in dist/mac*/"Open Page.app"; do
  echo "-- $(dirname "$APP")"
  codesign --verify --deep --strict "$APP" || stop "the signature on $APP is not valid."
  if [ -z "$OPENPAGE_TEST" ]; then
    xcrun stapler validate "$APP" >> "$LOG" 2>&1 || stop "Apple's approval is missing from $APP."
    spctl -a -vv "$APP" 2>&1 | grep -E 'accepted|rejected|source='
    spctl -a "$APP" 2>/dev/null || stop "this Mac would not open $APP."
  fi
  if V=$(.tools/evs/bin/python -m castlabs_evs.vmp verify-pkg "$(dirname "$APP")" 2>&1); then echo "Protected video (Netflix and others): signature found"; else echo "Protected video (Netflix and others): NOT signed"; fi
  echo "$V" | tail -3
done
OUTDIR="$HOME/Desktop/OpenPage-$VERSION-mac"; mkdir -p "$OUTDIR"
cp dist/*.zip dist/latest-mac.yml "$OUTDIR/" || stop "could not copy the finished files to your Desktop."
echo; echo "DONE. The finished files are on your Desktop in OpenPage-$VERSION-mac:"; ls -lh "$OUTDIR"
