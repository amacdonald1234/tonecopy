# Tonecopy

Fujifilm film simulations and popular recipes for photos from any camera. It runs entirely in the browser: photos never leave the device.

## Put it on an iPhone

1. Turn on GitHub Pages: **Settings > Pages > Deploy from a branch > main, / (root)**.
2. Open the Pages address in Safari.
3. Choose **Share > Add to Home Screen**.

## Making changes

There is no build step. Edit the files, then raise `VERSION` in `sw.js` so phones pick up the new copy. The update appears the second time the app is opened.

| File | What it holds |
|---|---|
| `index.html` | Screen and controls |
| `engine.js` | Colour processing |
| `recipes.js` | Recipes and their settings |
| `sims-colour.json`, `sims-mono.json` | Film simulation tables |

## Credits and licences

- **Colour simulations** (`sims-colour.json`): adapted from [FujifilmCameraProfiles by abpy](https://github.com/abpy/FujifilmCameraProfiles), [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). Changes: converted to apply to finished photos and resampled. Same licence, **not for sale**.
- **Black and white and sepia** (`sims-mono.json`): adapted from Stuart Sowerby's Fujifilm X-Trans III set via [hald-clut](https://github.com/cedeber/hald-clut), GPL-3.0 (`LICENSE-GPL-3.0.txt`). Changes: converted and resampled.
- **Recipes**: settings published by their named authors, mostly on [Fuji X Weekly](https://fujixweekly.com/).
- **Schibsted Grotesk** typeface: SIL Open Font License (`fonts/LICENSE.txt`).

Not affiliated with Fujifilm, Kodak, CineStill or Fuji X Weekly. Names are used only to describe the looks.
