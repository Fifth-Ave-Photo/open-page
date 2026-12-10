# Open Page for Android

Native Android version of Open Page (Kotlin, Jetpack Compose, Android System WebView). Android 10 and later.

Features match the iPhone app: Page Shield (EasyList + EasyPrivacy, 50,470 servers), Blocks, pinned tabs,
tab search, private tabs (separate cookie profile), one-tap page translation, bookmarks, history with
suggestions, find on page, desktop site, downloads, pop-up blocking, default-browser support, light/dark
themes, and the interface in 11 languages.

## Build

Open this folder in Android Studio (or run `gradle :app:bundleRelease`). The release build is signed with
the upload key in `../open-page-android-keys/` (keystore.properties + upload.jks). That folder is never
committed. The signed bundle lands in `app/build/outputs/bundle/release/app-release.aab`.

## Regenerating resources

- `tools/make_shield.py` — Page Shield lists from the iPhone app's rules
- `tools/make_strings.py` — strings in 11 languages, reusing the iPhone translations
- `tools/make_icons.py` — launcher icon and Play Store icon
- `tools/make_feature.py` — Play Store feature graphic

`store/` holds the Google Play listing text and graphics.
