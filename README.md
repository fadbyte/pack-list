# Pack List

A calm, mobile-first travel packing checklist. Installable, offline-first PWA for iPhone Safari and Android Chrome.
Internal codename: PackList. Design: Nora's v2 prototype. Spec: PackList v2 build spec (PL-01 to PL-17).

**Live:** https://fadbyte.github.io/pack-list/

## How it works
- Plain HTML, CSS and JS. No framework, no runtime dependencies, no third-party requests, relative paths only.
  - `index.html`, `styles.css`: markup and styles ported from the prototype
  - `store.js`: data model, seed (82 items), persistence and all state rules (pure, unit-tested)
  - `app.js`: rendering, bottom sheets, Android back handling, drag to dismiss, service worker registration
  - `sw.js`: offline-first precache of the app shell and icons
- Data lives only on the device in `localStorage['pack-list.v2']`. Corrupt, empty or missing data falls back to the seed (a corrupt value is kept under `pack-list.v2.unreadable`). A future schema change must use a new key (`pack-list.v3`) plus a migration in `store.js`.
- Caveats: an iOS Home Screen install keeps its own storage, separate from Safari tabs. There is no export or backup in v2, so clearing site data loses the lists.

## Deploy
Every push to `main` runs `.github/workflows/deploy.yml`. It stamps the service-worker cache name from a hash of every precached file (code and icons), runs the size budget, unit tests and Playwright E2E (Chromium Android + WebKit iPhone at 390×844), then deploys to GitHub Pages and runs the QA script against the live URL.
Pages source: **GitHub Actions** (Settings → Pages).

Replacing an icon: overwrite the file in `icons/` at the same path and push. The cache name changes automatically, so installed apps update on their next launch.

## Develop and test
```sh
npm ci
npx playwright install --with-deps chromium webkit
npm run serve          # http://localhost:4173/pack-list/ (mimics the Pages sub-path)
npm run stamp          # refresh the sw.js cache name after changing any precached file
npm test               # stamp check + size budget + unit tests + E2E on both engines
BASE_URL=https://fadbyte.github.io/pack-list/ npm run test:e2e   # E2E against the live site
node qa/qa-v2.cjs https://fadbyte.github.io/pack-list/           # design QA script, see qa/README.md
```
