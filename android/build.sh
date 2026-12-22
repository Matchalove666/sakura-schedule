#!/usr/bin/env bash
# 不依赖 Gradle 的构建脚本：aapt2 → javac → d8 → zip → zipalign → apksigner
# 跨平台：Windows（Git Bash 下的 .exe/.bat）与 Linux/macOS（无后缀）都可用
set -euo pipefail
cd "$(dirname "$0")"

PROJ="$(pwd)"
WS="$(cd "$PROJ/../.." && pwd)"
SDK="${ANDROID_SDK:-${ANDROID_HOME:-$WS/.android-build/sdk}}"
if [ -z "${JAVA_HOME:-}" ]; then
  JAVA_HOME="$WS/.android-build/jdk/jdk-17.0.21+9"
fi
BT="$SDK/build-tools/34.0.0"
ANDROID_JAR="$SDK/platforms/android-35/android.jar"
export JAVA_HOME
export PATH="$JAVA_HOME/bin:$PATH"

# Windows 下 d8/apksigner 用 .bat、其余用 .exe；Linux/macOS 无后缀
case "$(uname -s)" in
  Linux|Darwin) _EXE=""; _BAT="" ;;
  *)            _EXE=".exe"; _BAT=".bat" ;;
esac
AAPT2="$BT/aapt2$_EXE"
D8="$BT/d8$_BAT"
ZIPALIGN="$BT/zipalign$_EXE"
APKSIGNER="$BT/apksigner$_BAT"

echo "== JDK =="; java -version 2>&1 | head -1

rm -rf build
mkdir -p build/classes build/dex build/gen

echo "== ML Kit (offline OCR) =="
# 不用 Gradle：按 mlkit-deps.txt 直接下载 AAR/JAR，只取 classes.jar / assets / jni（不需要资源与清单合并）
MLKIT_CACHE="${SAKURA_MLKIT_CACHE:-$PROJ/.mlkit-cache}"
MLKIT_JARS="$PROJ/build/mlkit-jars"
MLKIT_CLASSES="$PROJ/build/mlkit-classes"
mkdir -p "$MLKIT_CACHE" "$MLKIT_JARS" "$MLKIT_CLASSES" build/mlkit-assets/assets build/mlkit-libs/jni build/mlkit-extract
while IFS=: read -r g a v ext; do
  case "$g" in ''|\#*) continue ;; esac
  f="$MLKIT_CACHE/$a-$v.$ext"
  if [ ! -f "$f" ]; then
    rel="${g//./\/}/$a/$v/$a-$v.$ext"
    # 多镜像 + 退避重试：Google Maven 偶发 404、Maven Central 共享出口 IP 偶发 429 限流
    mirrors=(
      "https://dl.google.com/dl/android/maven2/$rel"
      "https://maven.google.com/$rel"
      "https://repo1.maven.org/maven2/$rel"
      "https://repo.maven.apache.org/maven2/$rel"
      "https://maven.aliyun.com/repository/google/$rel"
      "https://maven.aliyun.com/repository/central/$rel"
    )
    ok=0
    for url in "${mirrors[@]}"; do
      for attempt in 1 2 3; do
        code=$(curl -sSL --connect-timeout 20 --max-time 120 -w '%{http_code}' -o "$f.part" "$url" || echo 000)
        if [ "$code" = "200" ] && [ -s "$f.part" ]; then ok=1; break 2; fi
        echo "下载失败 HTTP $code：$url" >&2
        rm -f "$f.part"
        [ "$code" = "404" ] && break
        sleep $((attempt * 3))
      done
    done
    if [ "$ok" != 1 ]; then echo "无法下载 $a-$v.$ext，已尝试全部镜像" >&2; exit 1; fi
    mv "$f.part" "$f"
  fi
  if [ "$ext" = "aar" ]; then
    # 整个解包到临时目录再取 classes.jar / assets / jni（Windows 的 unzip 对通配符路径不稳定）
    d="$PROJ/build/mlkit-extract/$a-$v"
    rm -rf "$d"; mkdir -p "$d"
    unzip -q -o "$f" -d "$d" 2>/dev/null || true
    if [ -f "$d/classes.jar" ]; then
      cp "$d/classes.jar" "$MLKIT_JARS/$a-$v.jar"
      unzip -q -o "$d/classes.jar" -d "$MLKIT_CLASSES" 2>/dev/null || true
    fi
    if [ -d "$d/assets" ]; then cp -r "$d/assets/." build/mlkit-assets/assets/ 2>/dev/null || true; fi
    if [ -d "$d/jni" ]; then cp -r "$d/jni/." build/mlkit-libs/jni/ 2>/dev/null || true; fi
  else
    cp "$f" "$MLKIT_JARS/$a-$v.jar"
    unzip -q -o "$f" -d "$MLKIT_CLASSES" 2>/dev/null || true
  fi
done < "$PROJ/mlkit-deps.txt"
echo "ML Kit jars: $(ls "$MLKIT_JARS" | wc -l)（缓存 $MLKIT_CACHE）"

echo "== sync web assets =="
WWW="app/src/main/assets/www"
rm -rf "$WWW"
mkdir -p "$WWW/assets" "$WWW/icons"
cp ../index.html "$WWW/"
cp -r ../assets/css ../assets/js "$WWW/assets/"
cp ../icons/*.png ../icons/*.svg "$WWW/icons/"
cp ../manifest.webmanifest "$WWW/"

echo "== aapt2 compile =="
"$AAPT2" compile --dir app/src/main/res -o build/res.zip

echo "== aapt2 link =="
"$AAPT2" link \
  -o build/app-unsigned.apk \
  -I "$ANDROID_JAR" \
  --manifest app/src/main/AndroidManifest.xml \
  --java build/gen \
  --min-sdk-version 24 --target-sdk-version 34 \
  build/res.zip

echo "== assets =="
rm -rf build/stage
mkdir -p build/stage/assets build/stage/lib
cp -r app/src/main/assets/www build/stage/assets/www
# ML Kit 中文模型（assets/mlkit-google-ocr-models/...）
if [ -d build/mlkit-assets/assets ]; then cp -r build/mlkit-assets/assets/. build/stage/assets/; fi
# 原生库只带手机常见 ABI（默认 arm64-v8a + armeabi-v7a；本地模拟器测试可设 SAKURA_ABIS=x86_64）
ABIS="${SAKURA_ABIS:-arm64-v8a armeabi-v7a}"
for abi in $ABIS; do
  if [ -d "build/mlkit-libs/jni/$abi" ]; then
    mkdir -p "build/stage/lib/$abi"
    cp "build/mlkit-libs/jni/$abi/"*.so "build/stage/lib/$abi/"
  fi
done
(cd build/stage && zip -q -r ../app-unsigned.apk assets)
if [ -n "$(ls -A build/stage/lib 2>/dev/null)" ]; then (cd build/stage && zip -q -r ../app-unsigned.apk lib); fi

echo "== javac =="
find app/src/main/java build/gen -name "*.java" > build/sources.txt
# Windows 下 classpath 分隔符是 ;，且 javac 需要 Windows 路径；Linux/macOS 用 :
case "$(uname -s)" in
  Linux|Darwin) CP_JAR="$ANDROID_JAR"; CP_ML="$MLKIT_CLASSES"; CPSEP=":" ;;
  *)            CP_JAR="$(cygpath -w "$ANDROID_JAR")"; CP_ML="$(cygpath -w "$MLKIT_CLASSES")"; CPSEP=";" ;;
esac
javac --release 11 -encoding UTF-8 -classpath "$CP_JAR$CPSEP$CP_ML" -d build/classes @build/sources.txt

echo "== d8 =="
find build/classes -name "*.class" > build/classes.txt
"$D8" --lib "$ANDROID_JAR" --min-api 24 --output build/dex $(cat build/classes.txt) $(ls "$MLKIT_JARS"/*.jar)

echo "== package =="
cp build/app-unsigned.apk build/app.apk
(cd build && zip -q -j app.apk dex/classes*.dex)

"$ZIPALIGN" -f 4 build/app.apk build/app-aligned.apk

if [ ! -f debug.keystore ]; then
  keytool -genkeypair -keystore debug.keystore -alias androiddebugkey \
    -storepass android -keypass android -dname "CN=Sakura Debug,O=Sakura,C=CN" \
    -keyalg RSA -keysize 2048 -validity 10000 >/dev/null 2>&1
fi

"$APKSIGNER" sign \
  --ks debug.keystore --ks-key-alias androiddebugkey \
  --ks-pass pass:android --key-pass pass:android \
  --out build/sakura-schedule.apk build/app-aligned.apk

"$APKSIGNER" verify --print-certs build/sakura-schedule.apk | head -5

mkdir -p ../dist
cp build/sakura-schedule.apk ../dist/樱花课程表.apk
cp build/sakura-schedule.apk sakura-schedule.apk
echo "== OK =="
ls -lh sakura-schedule.apk
"$AAPT2" dump badging sakura-schedule.apk | head -6
