# Speed Overlay for YouTube

A minimal Chrome and Firefox (MV3) extension that adds two buttons, `1.5x`
and `2x`, on the YouTube player: one click to speed up, one click to go back
to normal.
It needs no permissions beyond running on `www.youtube.com`, and it collects
nothing.

## Behaviour

- Each button is a toggle: click it to switch to that speed, click it again to
  go back to `1x`. The two are mutually exclusive, so clicking `1.5x` while `2x`
  is on switches straight to `1.5x`.
- The buttons sit in the top-right corner of the player and fade out together
  with YouTube's own controls.
- They live inside the player, so they stay visible in fullscreen.
- The speed is **not** sticky: every new video (and every ad break) starts at
  normal speed, and both buttons reset to off.
- Changing the speed from YouTube's own menu updates the buttons too.
- **Alt+1** toggles `1.5x` and **Alt+2** toggles `2x` (**Option+1** and
  **Option+2** on a Mac), even while the buttons are hidden or the video is
  fullscreen; the buttons then show up for a moment. The shortcuts use the
  physical keys, so they work on any keyboard layout, and they do nothing
  while you type in a text field. On Linux, where browsers may use Alt+1…8 to
  switch tabs, the browser can take the shortcut first.

### Where it works

- Videos on `www.youtube.com`, and YouTube videos embedded in other websites
  through `www.youtube.com/embed`.
- **Shorts** get a single `2x` button, right under the Short's own controls in
  the top-right corner, shown and hidden together with them; **Alt+2** works
  there too.
- Not on privacy-enhanced embeds (`youtube-nocookie.com`) and not on the mobile
  site (`m.youtube.com`).

## Install

There is no store release yet; load it from source. Clone the repository:

```sh
git clone https://github.com/gsecot/yt-speed-overlay.git
```

`src/` is the extension as is, with no build step.

**Chrome:** open `chrome://extensions`, turn on **Developer mode**, press
**Load unpacked** and pick the `src/` folder. After a `git pull`, press
**Reload** on the extension's card.

**Firefox** (142 or later): open `about:debugging#/runtime/this-firefox`, press
**Load Temporary Add-on…** and pick `src/manifest.json`. Firefox removes
temporary add-ons when it quits; for a permanent install, use the store
release once it is out.

Reload any YouTube tab that was already open.

## How it works

`src/content.js` is a content script that runs on `www.youtube.com`. It waits
for the players, which YouTube builds after the page loads and keeps across
in-app navigation, and adds the buttons inside them: `#movie_player` for
regular videos, and `#shorts-player`, which YouTube moves from one Short to the
next, for Shorts. A shadow DOM
keeps YouTube's stylesheets away from them. The buttons set the video's
`playbackRate` and listen to the video's own events to stay in sync with the
speed menu and to reset on every new video.

## Privacy

The extension stores nothing, sends nothing anywhere and has no permissions
besides running on YouTube pages. See the [privacy policy](PRIVACY.md).

## Develop

The extension itself is plain JavaScript with no dependencies; Node.js 22.12 or
later is only needed for the tooling:

```sh
npm install
npm test           # Vitest + jsdom tests of the overlay
npm run check      # Biome lint and format check
npm run icons      # regenerate PNG icons from assets/icon.svg
npm run package    # zip src/ for the Chrome Web Store and Firefox Add-ons
```

See [RELEASE.md](RELEASE.md) for cutting a release.

## License

[MIT](LICENSE).

Speed Overlay for YouTube is not affiliated with or endorsed by YouTube or
Google.
