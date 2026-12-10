# Open Page on Product Hunt

Gallery images (2540×1520, Product Hunt's 1270×760 at 2x) and a 39-second feature video (1920×1080, 30 fps, no sound).
Product Hunt only takes YouTube links for the video, so upload `Open Page features.mp4` to YouTube first.

## Tagline (max 60 characters)
- A private browser that keeps work and life apart
- A calm, private browser for Mac, Windows & Linux
- Ad-free browsing with Blocks to keep work and life apart

## Description (258 characters)
Open Page is a fast, private browser for Mac, Windows and Linux. Ads and trackers are blocked out of the box. Blocks keep work and personal tabs apart, tab search finds anything, and pages translate in one click. Move over from Chrome or Firefox in a minute.

## Longer description
Open Page is a fast, private browser for Mac, Windows and Linux, built on Chromium so your sites just work.
- Ads and trackers blocked automatically, with nothing to set up
- Blocks: separate sets of tabs, pinned sites and folders for work and life
- Tabs on top or down the side, and tab search across every Block
- One-click page translation, and the browser itself in 10 languages
- Import bookmarks and history from Chrome, Edge, Brave or Firefox
- Light, dark and Liquid Glass themes

## First comment
Hey Product Hunt! 👋 I'm Ben, and I built Open Page.

I wanted a browser that didn't fight me: no ads following me around, no 40 tabs mixing client work with weekend plans, and no wading through settings just to make it feel right. So I made one.

The part I use most is **Blocks**. My work tabs live in one Block and my personal tabs in another, and switching between them takes one click. Ads and trackers are blocked from the first page you open, tab search finds anything in a second, and any page translates in one click.

If you're coming from Chrome, Edge or Firefox, Settings → Import brings your bookmarks and history over.

I'd love your honest feedback: what's missing, what annoys you, and what would make you switch for good. I'll be here all day answering questions. 🙏

## Launch tags
Browsers, Privacy, Productivity

## How the assets were made
`source/` has the fictional demo sites and the scripts: `scenes.js` captures the real browser UI (run with Electron under xvfb, `SCENE=<name>`), `render.js` + `frame.html` + `slides.json` make the gallery images, and `make.py` renders the video.
