#!/bin/bash
# Builds the signed Google Play bundle for Open Page on this Mac.
# The first run downloads Java 21, Google's Android command-line tools and Gradle into ~/Library/OpenPageAndroid.
set -e
HERE="$(cd "$(dirname "$0")" && pwd)"
T="$HOME/Library/OpenPageAndroid"; mkdir -p "$T"; cd "$T"
STATUS="$HERE/build-status.txt"; echo "running" > "$STATUS"
exec > >(tee "$HERE/build-log.txt") 2>&1
trap 'echo "failed" > "$STATUS"' ERR

ARCH=$(uname -m); [ "$ARCH" = "arm64" ] && JA=aarch64 || JA=x64
if [ ! -x "$T/jdk/Contents/Home/bin/java" ]; then
  echo "== Downloading Java 21"
  curl -fL -o jdk.tgz "https://api.adoptium.net/v3/binary/latest/21/ga/mac/$JA/jdk/hotspot/normal/eclipse"
  mkdir -p jdkx && tar -xzf jdk.tgz -C jdkx && mv jdkx/*/ "$T/jdk" && rmdir jdkx && rm -f jdk.tgz
fi
export JAVA_HOME="$T/jdk/Contents/Home"; export PATH="$JAVA_HOME/bin:$PATH"
java -version

export ANDROID_HOME="$T/sdk"
if [ ! -x "$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager" ]; then
  echo "== Downloading Android command-line tools"
  Z=$(curl -fsL https://dl.google.com/android/repository/repository2-3.xml | grep -o 'commandlinetools-mac-[0-9]*_latest.zip' | sort -t- -k3 -n | tail -1)
  curl -fL -o clt.zip "https://dl.google.com/android/repository/$Z"
  mkdir -p "$ANDROID_HOME/cmdline-tools/tmp" && unzip -q -o clt.zip -d "$ANDROID_HOME/cmdline-tools/tmp"
  mv "$ANDROID_HOME/cmdline-tools/tmp/cmdline-tools" "$ANDROID_HOME/cmdline-tools/latest" && rmdir "$ANDROID_HOME/cmdline-tools/tmp" && rm -f clt.zip
fi
SDKM="$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager"
if [ ! -d "$ANDROID_HOME/licenses" ]; then
  echo ""
  echo "==================================================================="
  echo " Google's Android SDK license is shown next. Read it, then type y"
  echo " and press Return for each license to accept it."
  echo "==================================================================="
  "$SDKM" --licenses < /dev/tty
fi
"$SDKM" "platforms;android-36" "build-tools;36.0.0" "platform-tools"

if [ ! -x "$T/gradle-8.14.3/bin/gradle" ]; then
  echo "== Downloading Gradle"
  curl -fL -o gradle.zip https://services.gradle.org/distributions/gradle-8.14.3-bin.zip && unzip -q -o gradle.zip && rm -f gradle.zip
fi

cd "$HERE/OpenPage"
echo "sdk.dir=$ANDROID_HOME" > local.properties
"$T/gradle-8.14.3/bin/gradle" --no-daemon --console=plain :app:bundleRelease :app:assembleRelease
cp app/build/outputs/bundle/release/app-release.aab "$HERE/Open Page 1.0.aab"
cp app/build/outputs/apk/release/app-release.apk "$HERE/Open Page 1.0.apk"
echo "built" > "$STATUS"
echo "== Done: Open Page 1.0.aab"
