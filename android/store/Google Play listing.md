# Open Page for Android — Google Play listing

Everything to paste into Play Console. Matches the iPhone App Store listing.

## Main store listing

| Field | Text |
|---|---|
| App name (30 max) | **Open Page Browser** |
| Short description (80 max) | **Private browser that blocks ads and trackers, with Blocks and page translation.** (79) |
| Full description (4000 max) | paste `full-description.txt` (1,522 characters) |
| App icon | `play-icon-512.png` (512 × 512) |
| Feature graphic | `play-feature-graphic-1024x500.png` |
| Phone screenshots | `screenshots/` (to come from the built app) |

## Store settings

- **App or game:** App
- **Free or paid:** Free
- **Category:** Communication (where Chrome, Firefox and other browsers are listed)
- **Tags:** Browser, Privacy, Ad blocker
- **Email:** toomanyfinds@gmail.com
- **Phone:** 727-455-0808 (optional; Google shows it publicly)
- **Website:** https://openpagebrowser.com
- **Privacy policy:** https://openpagebrowser.com/privacy-policy/

## App content (Policy → App content)

- **Privacy policy:** https://openpagebrowser.com/privacy-policy/ (now has an Android section)
- **Ads:** No, the app doesn't contain ads
- **App access:** All functionality is available without special access (no sign-in)
- **Content rating (IARC questionnaire):** Category "All other app types". Answer **No** to violence, sexuality, language, controlled substances and gambling questions. Answer **Yes** to "Does the app allow users to access unrestricted internet content, such as a web browser?" Expect a rating like Teen / PEGI 12–16 / 17+ depending on country. That's normal for browsers.
- **Target audience:** 18 and over (keeps the app out of the Families program)
- **News app:** No
- **COVID-19 contact tracing / Government / Financial / Health apps:** No / No / None / None
- **Data safety:**
  - Does the app collect or share user data? **No**
  - Encrypted in transit: Yes (all connections are HTTPS)
  - Way to request data deletion: not needed. There are no accounts, and the app has nothing to delete on a server.
  - Note on Translate: page text goes straight from the phone to Google Translate, only when the user taps Translate Page, and the developer never receives it. Google's rules treat data that a user deliberately sends to a third party as not "shared." The iPhone listing also says "Data Not Collected." If Google pushes back, the conservative alternative is to declare "App activity → Other actions" as collected, processed ephemerally, not shared, optional.

## Release

- **Package name:** `com.openpage.browser`
- **Version:** 1.0 (version code 1)
- **Upload key:** `open-page-android-keys/upload.jks`. Keep this folder safe and private; you need it to publish updates. Enroll in **Play App Signing** (the default), so Google holds the app signing key.
- **Release notes (en-US):** `First release of Open Page for Android: Page Shield, Blocks, tab search, private tabs and one-tap page translation.`

## Testing requirement

A **personal** Play developer account created after November 2023 has to run a **closed test with at least 12 testers for 14 days** before it can publish to Production. An **organization** account (it needs a D-U-N-S number) skips this.
