#!/bin/sh
# Builds an installable test version: android/app/build/outputs/apk/debug/app-debug.apk
set -e
cd "$(dirname "$0")/.."
export ANDROID_HOME="${ANDROID_HOME:-$HOME/Library/Android/sdk}"
export JAVA_HOME="${JAVA_HOME:-$(/usr/libexec/java_home -v 21 2>/dev/null || echo "/Applications/Android Studio.app/Contents/jbr/Contents/Home")}"
[ -d "$ANDROID_HOME" ] || { echo "No Android SDK yet: open Android Studio once and finish its setup."; exit 1; }
npm run build:app
(cd android && ./gradlew assembleDebug)
echo "Built: $(pwd)/android/app/build/outputs/apk/debug/app-debug.apk"
