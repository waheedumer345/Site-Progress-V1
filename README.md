# Site Progress

Android camera app that files every site photo under its location, stamps it with date, time and GPS, and records progress over time. Needs Android 8 or newer.

## Get the app on your phone (about 7 steps, free)

You need a computer for steps 1 to 5.

1. Create a free account at github.com.
2. Click **+** (top right) > **New repository**. Name it `site-progress`, choose **Private**, click **Create repository**.
3. Unzip `site-progress.zip` on your computer and open the `site-progress` folder.
   On a Mac, press **Cmd + Shift + .** so the `.github` folder becomes visible.
4. On the repository page click **uploading an existing file**. Select everything inside the folder, including `.github`, and drag it in. Click **Commit changes**.
5. Open the **Actions** tab. The run called **Build Android app** starts by itself. Wait for the green tick.
   If the tab is empty, `.github` was not uploaded. Click **Add file > Create new file**, name it `.github/workflows/build.yml`, paste in the text of that file from the unzipped folder, and commit.
6. On your phone, sign in to GitHub in Chrome, open the repository, tap **Releases**, and tap **SiteProgress.apk**.
7. Open the download. Android asks you to allow installs from Chrome: allow it, then tap **Install**. If Play Protect warns that the developer is unknown, that is because the app did not come from the Play Store.

On first use, allow **Camera** and **Location** (choose *Precise*).

If the build shows a red cross, open it, copy the last lines of the failed step and send them to Claude.

## Turn on AI estimates (optional)

**Free, with Google Gemini**
1. Sign in at aistudio.google.com with a Google account and click **Get API key > Create API key**. Do not add billing if you want it to stay free.
2. Send the key to your phone privately and copy it.
3. In the app: **Settings**, tick **Estimate progress automatically**, choose **Google Gemini (free)**, paste the key, **Save**.

Google limits free requests per day and can change the limit. Photos over the limit wait and are checked later while the app is open. Google may use free-tier photos to improve its products, so do not use it for confidential sites.

**Paid, with Anthropic Claude**
Create an account at platform.claude.com, add credit, set a monthly spending limit and create an API key. Choose **Anthropic Claude (paid)** in Settings and paste the key.

Each new photo and the previous one from that location are sent to the service you choose. Check that your client and employer allow this. Without signal, photos wait and are assessed when you are back online with the app open.

The figure is an estimate from what is visible in the picture. Check it before using it for payment or a formal report. Correct it on the photo's page: your figure replaces it and guides the next estimate.

## Update to a newer version

Upload the new files to the same repository, as in step 4. GitHub replaces the old ones and builds again. Install the new APK over the old app without uninstalling it, and your photos stay.

## What is where

- **Locations**: the latest photo of each place. The blue level line shows the percentage complete: colour below the line, grey above it.
- **Diary**: everything recorded, day by day. **Share day** sends that day's photos and progress to WhatsApp.
- **A location**: time-lapse, before and now, and the progress chart. Add planned dates to see how far ahead of or behind plan it is. The plan is a straight line between the two dates.
- **Camera**: hold the phone upright or sideways and the photo follows, even with auto-rotate off. When pointing straight down, tap **Auto** to choose. Pinch to zoom. The short white line turns blue when the phone is level. Tap the location name to switch; the nearest ones come first.
- **Full screen**: tap a photo, then pinch or double-tap to zoom and swipe for the next one.

## Good to know

- Use one location per activity, for example "Level 2, Zone A" + "Blockwork".
- Stamped copies are saved in `Documents/SiteProgress`. **Back this folder up.** Uninstalling the app erases its timelines, and the app cannot re-import them from the folder.
- GPS is often weak or missing inside buildings. The photo still saves and says so.
- Keep the repository private. `signing.keystore` lets later versions install over this one without losing your photos, so do not delete it.

## For developers

Capacitor 8 app: source in `src/`, bundled to `www/app.js`. `npm ci && npm run android` generates the `android/` project, which can be opened in Android Studio (Node 22+, JDK 21).
Records use UUIDs and `updatedAt`, ready for a sync service. For a team version, move the AI key to a server instead of storing it on each phone.
