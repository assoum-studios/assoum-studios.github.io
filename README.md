# Assoum Studios website

The official site of Assoum Studios, an independent mobile game studio from Lebanon.
Live at **https://assoum-studios.github.io** (GitHub Pages, `main` branch, root).

Plain HTML, CSS and JS. Every page is generated from `data/games.json` by `build.js`, and the generated files are committed.

## Add a game

1. Put the game's images in `assets/games/<slug>/`:
   - `icon.png` (512×512 or larger)
   - `screens/01.webp`, `screens/02.webp`, … (PNG also works)
   - `feature.png` (optional, the 1024×500 Play feature graphic, used for the share image)
2. Add an entry to `data/games.json` (copy an existing one). Set `status` to `"live"` with a `playUrl`, or `"soon"`.
3. Build:
   ```bash
   npm install      # first time only
   node build.js
   ```
4. Check it locally:
   ```bash
   python3 -m http.server 8080
   ```
   Then open http://localhost:8080. To run the full browser test (needs Playwright):
   ```bash
   node tools/test.js
   ```
5. Commit everything, including the generated files, and push to `main`.

## Good to know

- **Don't touch** `app-ads.txt` or the existing `/<game>/privacy` pages.
- The site address lives only in `SITE_URL` at the top of `build.js`. To use your own domain: change it, run `node build.js`, add a `CNAME` file with the domain, and point DNS at GitHub Pages.
- `/wedding-hall-tycoon/privacy.html` is served by the separate `wedding-hall-tycoon` repo.
- Logo, favicons and the share image come from `tools/brand.py`.
- Fonts: Unbounded and Lexend, self-hosted under the SIL Open Font License (`assets/fonts/`).
