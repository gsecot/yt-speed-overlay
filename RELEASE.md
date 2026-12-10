# Releasing

## Cut a release

1. Merge the changes into `main` and make sure CI is green.
2. From an up-to-date `main` with a clean working tree, bump the version:

   ```sh
   npm version patch   # or minor, major
   ```

   This updates `package.json`, `package-lock.json` and
   `src/manifest.json`, commits them as `chore: release vX.Y.Z` and tags
   the commit `vX.Y.Z`. For a pre-release, use
   `npm version prerelease --preid=beta`.

3. Push the commit and the tag:

   ```sh
   git push --follow-tags
   ```

4. The [Release workflow](.github/workflows/release.yml) lints and tests the
   tag, checks that it matches the manifest version, zips `src/`, and
   publishes a GitHub release with generated notes and two zips attached:
   `yt-speed-overlay-X.Y.Z-chrome.zip` and `yt-speed-overlay-X.Y.Z-firefox.zip`.
   The Firefox one adds the add-on ID and the data collection declaration
   (none) that Firefox requires to the manifest; see `scripts/package.mjs`.
   Tags with a suffix such as `-beta.0` become pre-releases.

## Publish to the Chrome Web Store

1. Download `yt-speed-overlay-X.Y.Z-chrome.zip` from the
   [latest release](https://github.com/gsecot/yt-speed-overlay/releases/latest).
2. In the [developer dashboard](https://chrome.google.com/webstore/devconsole),
   open Speed Overlay for YouTube › **Package** › **Upload new package** and pick
   the zip.
3. If the extension gained a permission or handles new data, add its
   justification under **Privacy practices** and update
   [PRIVACY.md](PRIVACY.md); then **Submit for review**.

## Publish to Firefox Add-ons

1. Download `yt-speed-overlay-X.Y.Z-firefox.zip` from the same release.
2. In the [Developer Hub](https://addons.mozilla.org/developers/addons), open
   Speed Overlay for YouTube › **Upload New Version** (the first time:
   **Submit a New Add-on**, listed on this site) and pick the zip. The source
   is not minified or bundled, so no source code upload is needed.

Both stores accept a version only once and only if it is higher
than the published one, so every upload needs a new `npm version`.
