// Applies this app's permissions, icon, signing key and version to the generated Android project.
import { readFileSync, writeFileSync, copyFileSync, readdirSync, rmSync } from 'node:fs';
const app = 'android/app/', res = app + 'src/main/res/';
const edit = (file, pairs) => {
  let s = readFileSync(file, 'utf8');
  for (const [from, to] of pairs) {
    if (!s.includes(from)) throw new Error(`${file}: expected to find: ${from}`);
    s = s.replace(from, () => to);
  }
  writeFileSync(file, s);
};
edit(app + 'src/main/AndroidManifest.xml', [
  // The screens stay upright; the camera and photo viewer turn with the phone by themselves.
  ['android:launchMode="singleTask"', 'android:launchMode="singleTask"\n            android:screenOrientation="portrait"'],
  ['android:allowBackup="true"', 'android:allowBackup="false"\n        android:requestLegacyExternalStorage="true"'],
  ['<uses-permission android:name="android.permission.INTERNET" />', `<uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.CAMERA" />
    <uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />
    <uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />
    <uses-permission android:name="android.permission.VIBRATE" />
    <uses-permission android:name="android.permission.READ_EXTERNAL_STORAGE" android:maxSdkVersion="29" />
    <uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE" android:maxSdkVersion="29" />
    <uses-feature android:name="android.hardware.camera" android:required="false" />
    <uses-feature android:name="android.hardware.location.gps" android:required="false" />`]
]);
const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
// Every build must use the same key, or Android refuses to install updates over the old version.
copyFileSync('signing.keystore', app + 'signing.keystore');
edit(app + 'build.gradle', [
  ['versionCode 1', `versionCode ${Number(process.env.GITHUB_RUN_NUMBER) || 1}`],
  ['versionName "1.0"', `versionName "${version}"`],
  ['    buildTypes {', `    signingConfigs {
        debug {
            storeFile file('signing.keystore')
            storePassword 'siteprogress'
            keyAlias 'siteprogress'
            keyPassword 'siteprogress'
        }
    }
    buildTypes {`]
]);
edit('android/variables.gradle', [['minSdkVersion = 24', 'minSdkVersion = 26']]);

// Replace the template's logo and splash with this app's own.
for (const d of readdirSync(res)) {
  if (/^drawable-(land|port)-/.test(d) || /^mipmap-(?!anydpi)/.test(d)) rmSync(res + d, { recursive: true });
}
rmSync(res + 'drawable/splash.png');
rmSync(res + 'drawable-v24', { recursive: true, force: true });
writeFileSync(res + 'drawable/splash.xml', '<?xml version="1.0" encoding="utf-8"?>\n<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle"><solid android:color="#1550E6" /></shape>\n');
writeFileSync(res + 'drawable/site_icon.xml', `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="108dp" android:height="108dp" android:viewportWidth="108" android:viewportHeight="108">
    <path android:fillColor="#FFFFFF" android:pathData="M38,34h32l-16,24z" />
    <path android:fillColor="#1550E6" android:pathData="M54,38h10l-10,15z" />
    <path android:fillColor="#FFFFFF" android:pathData="M28,60h52v4h-52z" />
    <path android:fillColor="#A9C1FF" android:pathData="M34,69h40v3h-40zM42,77h24v3h-24z" />
</vector>
`);
writeFileSync(res + 'values/ic_launcher_background.xml', '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#1550E6</color>\n</resources>\n');
for (const n of ['ic_launcher', 'ic_launcher_round']) writeFileSync(res + `mipmap-anydpi-v26/${n}.xml`, `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background" />
    <foreground android:drawable="@drawable/site_icon" />
</adaptive-icon>
`);
console.log('Android project ready');
