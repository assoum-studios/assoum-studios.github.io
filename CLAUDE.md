# Assoum Studios website: rules for Claude

This repo is the official Assoum Studios site, served by GitHub Pages from `main` (root) at https://assoumstudios.com (custom domain, `CNAME`).
Plain static HTML/CSS/JS. No framework, no analytics, no cookies, no trackers.

## Always

- **Show preview screenshots on phone (390px) and desktop (1280px) and wait for an OK before pushing to `main`.**
- Run `node tools/test.js` before publishing. It must finish with 0 failed.
- Use the studio voice: "we", "our team", "our studio". Never mention team size.

## Never

- **Never edit, move or delete `/app-ads.txt` or any `/<gamename>/privacy` page** (`hueway/`, `kanso/`, `northpass/`, `professor-ludus/`, `shooly/`, `thekiosk/`) unless explicitly asked.
- Never create a `/wedding-hall-tycoon/` folder here. That path is served by the separate repo `assoum-studios/wedding-hall-tycoon` (its `docs/privacy.html`), and a folder here would take it over.
- Never invent download counts, ratings or reviews, on pages or in JSON-LD.
- Never hard-code the site address. `SITE_URL` at the top of `build.js` is the only place it appears. Every other link is relative (`404.html` uses root paths `/` because it is served at any depth).

## How the site is built

- Game info lives in `data/games.json`, the single source of truth.
- After changing it, or any template in `build.js`, run `node build.js` and **commit the generated files** (`index.html`, `games/*/index.html`, `privacy/index.html`, `404.html`, `sitemap.xml`, `robots.txt`, `site.webmanifest`, `assets/games/*/web/`).
- Don't hand-edit generated HTML. Change `build.js` or `games.json` instead.
- Styles live in `assets/css/site.css` and behaviour in `assets/js/site.js`. `build.js` adds a `?v=<hash>` so browsers pick up changes.
- Images are optimised by `sharp` (`npm install` once). Brand images and favicons come from `tools/brand.py` (Pillow).

## Adding a game

1. Ask for: the icon, the screenshots, an optional feature graphic (1024×500), the Google Play link (or "coming soon"), the privacy policy URL or path, and the features.
2. Add the assets to `assets/games/<slug>/`: `icon.png`, `screens/01.webp`, `02.webp` and so on, plus optional `feature.png`.
3. Add the entry to `data/games.json`, copying an existing one. `status` is `live` with a `playUrl`, or `soon` with no `playUrl`.
4. Run `node build.js`, then `node tools/test.js`.
5. Show phone and desktop previews and wait for an OK. Then publish (push to `main`).

## Keep the approved design

Colours (indigo `#17163a` night, purple `--p`, green `--g`, the game colours), the fonts (Unbounded for display, Lexend for text, self-hosted in `assets/fonts/`), the boot screen, the 3D logo, card tilt, confetti and the marquee. Respect `prefers-reduced-motion`. No sideways scroll at 360px.

## Contact form

Web3Forms. The access key in `build.js` is public by design. The honeypot field is `botcheck`. Messages go to info@assoumstudios.com.
