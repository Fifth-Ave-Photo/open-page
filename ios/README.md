# Open Page for iPhone and iPad

A native SwiftUI app built on WebKit (Apple requires every iOS browser to use WebKit).
Requires Xcode 26 and iOS 17 or later.

## What works so far
- Tabs with a Safari-style bottom address bar, back/forward, share, reload, and a tab switcher with page previews
- **Blocks** (Personal, Work, or your own), switchable from the tab switcher, and a Blocks on/off setting
- **Search Tabs** across every Block
- **Page Shield**: about 50,000 ad and tracker rules from EasyList and EasyPrivacy, compiled into WebKit's content blocker; can be turned off per site
- Pinned tabs, **Unpin All Tabs**, move a tab to another Block, duplicate, close all
- Private tabs (nothing saved, cookies deleted when the last private tab closes)
- Bookmarks, history, address-bar suggestions, find on page, request desktop site
- **Translate Page** into 11 languages, like the desktop app
- Settings: search engine, theme, Blocks, Page Shield, translation language, clear data

## Build
Open `OpenPage/OpenPage.xcodeproj` in Xcode and run, or run `OpenPage/build.sh` to build, install and launch it in the iPhone Simulator.
To refresh Page Shield's rules, download the EasyList files into `lists/` and run `python3 build_rules.py OpenPage/OpenPage/Resources/blocker.json`.
