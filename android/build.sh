#!/bin/bash
set -eu
: "${SDK_TOOLS:?}" "${ANDROID_JAR:?}" "${ECJ:?}" "${STORE:?}" "${PASSFILE:?}" "${DEST:?}"
base=$(pwd)
b=$(mktemp -d)
cd "$b"
mkdir classes dex
java -jar "$ECJ" -1.8 -nowarn -proc:none -bootclasspath "$ANDROID_JAR" -d classes "$base/android/MainActivity.java"
"$SDK_TOOLS/d8" --lib "$ANDROID_JAR" --min-api 26 --output dex classes/dev/factory/pocket/*.class
cp dex/classes.dex .
for dir in "$base"/dist/mobile/*/;do
 slug=$(basename "$dir")
 name=$(node -p 'JSON.parse(require("fs").readFileSync(process.argv[1])).short_name' "$dir/manifest.webmanifest")
 mkdir -p "$slug/res/drawable-nodpi" "$slug/assets"
 cp "$dir/192.png" "$slug/res/drawable-nodpi/icon.png"
 cp "$dir/index.html" "$slug/assets/"
 cat >AndroidManifest.xml <<XML
<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="dev.factory.pocket.$slug" android:versionCode="2" android:versionName="1.1">
<uses-sdk android:minSdkVersion="26" android:targetSdkVersion="35"/>
<uses-permission android:name="android.permission.INTERNET"/>
<queries><intent><action android:name="android.intent.action.TTS_SERVICE"/></intent></queries>
<application android:label="$name" android:icon="@drawable/icon" android:allowBackup="false" android:usesCleartextTraffic="false" android:theme="@android:style/Theme.Material.Light.NoActionBar">
<activity android:name="dev.factory.pocket.MainActivity" android:exported="true" android:windowSoftInputMode="adjustResize" android:configChanges="orientation|screenSize|keyboardHidden">
<intent-filter><action android:name="android.intent.action.MAIN"/><category android:name="android.intent.category.LAUNCHER"/></intent-filter></activity></application></manifest>
XML
 "$SDK_TOOLS/aapt" package -f -M AndroidManifest.xml -I "$ANDROID_JAR" -S "$slug/res" -A "$slug/assets" -F "$slug/base.apk"
 zip -q "$slug/base.apk" classes.dex
 "$SDK_TOOLS/zipalign" -f 4 "$slug/base.apk" "$slug/aligned.apk"
 "$SDK_TOOLS/apksigner" sign --ks "$STORE" --ks-pass "file:$PASSFILE" --v4-signing-enabled false --out "$DEST/$name.apk" "$slug/aligned.apk"
 "$SDK_TOOLS/apksigner" verify "$DEST/$name.apk"
 "$SDK_TOOLS/aapt" dump badging "$DEST/$name.apk" |grep -E '^package:|launchable-activity:' |cut -c1-93
done
