#!/bin/bash
# Builds build/scream-alarm.apk. Needs a JDK and ANDROID_HOME with platforms;android-35 and build-tools;35.0.0.
set -euo pipefail
cd "$(dirname "$0")"
bt=$ANDROID_HOME/build-tools/35.0.0
jar=$ANDROID_HOME/platforms/android-35/android.jar
rm -rf build/gen build/classes build/*.apk build/*.zip
mkdir -p build/gen build/classes

"$bt/aapt2" compile --dir res -o build/res.zip
"$bt/aapt2" link build/res.zip -I "$jar" --manifest AndroidManifest.xml --java build/gen -o build/unsigned.apk
javac --release 11 -cp "$jar" -d build/classes $(find src build/gen -name '*.java')
java -cp build/classes scream.alarm.NextAlarm
"$bt/d8" --release --min-api 26 --lib "$jar" --output build $(find build/classes -name '*.class')
(cd build && zip -q unsigned.apk classes.dex)
"$bt/zipalign" 4 build/unsigned.apk build/aligned.apk

# Keep this key: updates signed with a different one won't install over the old app.
[ -f debug.keystore ] || keytool -genkeypair -keystore debug.keystore -storepass android -alias key \
    -keyalg RSA -keysize 2048 -validity 10000 -dname CN=ScreamAlarm
"$bt/apksigner" sign --ks debug.keystore --ks-pass pass:android --out build/scream-alarm.apk build/aligned.apk
echo "Built build/scream-alarm.apk"
