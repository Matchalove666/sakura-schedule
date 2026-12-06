#!/usr/bin/env bash
# 不依赖 Gradle 的构建脚本：aapt2 → javac → d8 → zip → zipalign → apksigner
set -euo pipefail
cd "$(dirname "$0")"

PROJ="$(pwd)"
WS="$(cd "$PROJ/../.." && pwd)"
SDK="${ANDROID_SDK:-$WS/.android-build/sdk}"
if [ -z "${JAVA_HOME:-}" ]; then
  JAVA_HOME="$WS/.android-build/jdk/jdk-17.0.21+9"
fi
BT="$SDK/build-tools/34.0.0"
ANDROID_JAR="$SDK/platforms/android-35/android.jar"
export JAVA_HOME
export PATH="$JAVA_HOME/bin:$PATH"

echo "== JDK =="; java -version 2>&1 | head -1

rm -rf build
mkdir -p build/classes build/dex build/gen

echo "== sync web assets =="
WWW="app/src/main/assets/www"
rm -rf "$WWW"
mkdir -p "$WWW/assets" "$WWW/icons"
cp ../index.html "$WWW/"
cp -r ../assets/css ../assets/js "$WWW/assets/"
cp ../icons/*.png ../icons/*.svg "$WWW/icons/"
cp ../manifest.webmanifest "$WWW/"

echo "== aapt2 compile =="
"$BT/aapt2.exe" compile --dir app/src/main/res -o build/res.zip

echo "== aapt2 link =="
"$BT/aapt2.exe" link \
  -o build/app-unsigned.apk \
  -I "$ANDROID_JAR" \
  --manifest app/src/main/AndroidManifest.xml \
  --java build/gen \
  --min-sdk-version 24 --target-sdk-version 34 \
  --version-code 1 --version-name 1.0.0 \
  build/res.zip

echo "== assets =="
rm -rf build/stage
mkdir -p build/stage/assets
cp -r app/src/main/assets/www build/stage/assets/www
(cd build/stage && zip -q -r ../app-unsigned.apk assets)

echo "== javac =="
find app/src/main/java build/gen -name "*.java" > build/sources.txt
javac --release 11 -encoding UTF-8 -classpath "$ANDROID_JAR" -d build/classes @build/sources.txt

echo "== d8 =="
find build/classes -name "*.class" > build/classes.txt
"$BT/d8.bat" --lib "$ANDROID_JAR" --min-api 24 --output build/dex $(cat build/classes.txt)

echo "== package =="
cp build/app-unsigned.apk build/app.apk
(cd build && zip -q -j app.apk dex/classes.dex)

"$BT/zipalign.exe" -f 4 build/app.apk build/app-aligned.apk

if [ ! -f debug.keystore ]; then
  keytool -genkeypair -keystore debug.keystore -alias androiddebugkey \
    -storepass android -keypass android -dname "CN=Sakura Debug,O=Sakura,C=CN" \
    -keyalg RSA -keysize 2048 -validity 10000 >/dev/null 2>&1
fi

"$BT/apksigner.bat" sign \
  --ks debug.keystore --ks-key-alias androiddebugkey \
  --ks-pass pass:android --key-pass pass:android \
  --out build/sakura-schedule.apk build/app-aligned.apk

"$BT/apksigner.bat" verify --print-certs build/sakura-schedule.apk | head -5

mkdir -p ../dist
cp build/sakura-schedule.apk ../dist/樱花课程表.apk
cp build/sakura-schedule.apk sakura-schedule.apk
echo "== OK =="
ls -lh sakura-schedule.apk
"$BT/aapt2.exe" dump badging sakura-schedule.apk | head -6
