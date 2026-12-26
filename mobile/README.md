# Second Brain for Android

The same screens as the website, saved inside an app, plus the things only a phone app can do: reminders that ring on time without internet, a "Now / Next" line, home-screen widgets, and a short pause before the apps you scroll in.

It needs Android 8 or newer.

## Get the APK

GitHub builds it, so you need no Android tools. Open **Actions → Android**, pick a run, and download `second-brain.apk` at the bottom. Files are kept for 7 days. To build your own fork, add these under **Settings → Secrets and variables → Actions**:

| Name | Kind | What it is |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Secret | Your Supabase project |
| `NEXT_PUBLIC_SITE_URL` | Variable | Your website, with `https://`. The app calls its `/api` |
| `ANDROID_DEBUG_KEYSTORE` | Secret, optional | Lets a new APK update the old one (below) |

In Supabase, open **Authentication → URL Configuration → Redirect URLs** and add `app.secondbrain.mobile://auth/callback`. Signing in can't return to the app without it.

### Updates without removing the app first

Android only updates an app when both versions are signed with the same key. Make one key, keep the file, and give GitHub a copy:

```bash
keytool -genkeypair -keystore debug.keystore -storepass android -keypass android \
  -alias androiddebugkey -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Android Debug"
base64 -w0 debug.keystore | gh secret set ANDROID_DEBUG_KEYSTORE
```

If you have built Android apps on this computer before, use `~/.android/debug.keystore` instead. Never commit the file.

## Install it

Opening the APK on the phone works. With a USB cable:

1. On the phone: **Settings → About phone → Software information**, tap **Build number** seven times. Then turn on **USB debugging** in **Developer options**.
2. On the computer: `adb install -r second-brain.apk`

### On a Samsung

- **Auto Blocker** stops apps from outside the store and USB commands. Turn it off while installing: **Settings → Security and privacy → Auto Blocker**. Turn it on again afterwards.
- **Never sleeping apps**: add Second Brain under **Settings → Battery → Background usage limits**. Otherwise Samsung may stop the app, and reminders with it.
- **Allow restricted settings**: Android greys out the scroll pause for apps from outside the store. Try to switch it on once. Then open **Settings → Apps → Second Brain → ⋮ → Allow restricted settings**, and try again.

## Permissions

Reminders and the Now line only need notifications. The rest is asked for, or switched on by you, when you use the feature.

| Permission | Why |
|---|---|
| Notifications | Reminders, the Now line, the time check |
| Exact alarms, start after a restart | Reminders on the minute, also after the phone was off |
| Accessibility service "Second Brain scroll pause" | Android's way to notice that an app opened. It is only told about the apps you picked and can't read the screen |
| Usage access | Screen time per app, and noticing that you left an app |
| Microphone | Speaking instead of typing |
| Internet, network state | Your data, and knowing when you're offline |
| Vibrate, audio settings | A tick you can feel, and recording |

## What stays on the phone

Screen time, the list of paused apps, waiting reminders and button presses are kept in the app's private storage. The app sends none of it anywhere, except that a button such as Done changes your task. Signing out removes reminders, the Now line and habits. The sign-in and saved rows are left out of Android's backups.

## Build it yourself

You need Node 24, Java 21, and the Android SDK with `platforms;android-37.0` and `build-tools;37.0.0`.

```bash
npm ci
export NEXT_PUBLIC_SUPABASE_URL=… NEXT_PUBLIC_SUPABASE_ANON_KEY=… NEXT_PUBLIC_SITE_URL=https://…
npm run mobile:web          # the screens as plain files, in mobile/www
cd mobile
npm ci
npx cap sync android        # puts them into the Android project
cd android && ./gradlew assembleDebug
```

The first two variables are also read from `.env.local`. The APK ends up in `mobile/android/app/build/outputs/apk/debug/`. `gradle.properties` is set for a computer with 4 GB of memory.

## Where things are

| Place | What it does |
|---|---|
| `build-web.mjs` | Builds the screens from a copy without the server parts |
| `android/app/src/main/java/…/` | The phone features. `PhoneToolsPlugin` is the door to them |
| `../src/lib/native/` | The typed functions the screens call. They do nothing on the website |
| `../src/lib/native/plan.ts` | Decides what rings when, and what the Now line says |

| Java file | |
|---|---|
| `Reminders`, `Notices` | Alarms and notifications. Android allows 500 alarms per app, so only the next 60 are set |
| `NowLine`, `NowWidget`, `HabitsWidget`, `AddWidget` | The line and the widgets |
| `PauseService`, `PauseActivity`, `PauseRules` | The scroll pause and the time check |
| `Usage` | Screen time |
| `Speech` | Speech to text and reading aloud |
| `PhoneReceiver`, `SystemReceiver` | Button presses and alarms; restarts and clock changes |

The Anton and Jersey 20 fonts are under the SIL Open Font License.
