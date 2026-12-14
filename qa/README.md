# QA (PL-17)

`qa-v2.cjs` is a port of Nora's design QA script. It runs against a URL on two engines at 390×844 @2x (isMobile, hasTouch):
WebKit with an iPhone 14 profile, and Chromium with an Android (Oppo-class) profile.

```sh
npm ci && npx playwright install --with-deps chromium webkit
node qa/qa-v2.cjs https://fadbyte.github.io/pack-list/ qa/out      # live site
node scripts/serve.cjs & node qa/qa-v2.cjs http://localhost:4173/pack-list/   # local
```

Output: `qa/out/<project>/qa-results.json` and screenshots 01 to 07 (main, scrolled, door, edit trip, add item, reset confirm, not on this trip).
It exits non-zero when a check fails. The script starts from a cleared profile, so it expects the production seed (Seoul, 0 of 65 packed).
The full Playwright suite lives in `tests/e2e` (`npm run test:e2e`, or with `BASE_URL=https://fadbyte.github.io/pack-list/` for the live site).
