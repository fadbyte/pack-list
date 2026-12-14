// Port of Nora's qa-v2.cjs (PL-17): runs against a URL on WebKit (iPhone path) and Chromium (Android path) at 390x844 @2x.
// Usage: node qa/qa-v2.cjs [url] [outDir]     default url https://fadbyte.github.io/pack-list/   default outDir qa/out
// Writes <outDir>/<project>/qa-results.json and screenshots; exits 1 if any check fails.
const { chromium, webkit, devices } = require('@playwright/test');
const fs = require('fs'), path = require('path');
const URL_ = process.argv[2] || 'https://fadbyte.github.io/pack-list/';
const OUT = path.resolve(process.argv[3] || path.join(__dirname, 'out'));
const PROJECTS = [
  { name: 'webkit-iphone', type: webkit, ctx: { ...devices['iPhone 14'] } },
  { name: 'chromium-android', type: chromium, ctx: { ...devices['Pixel 7'], userAgent: 'Mozilla/5.0 (Linux; Android 14; CPH2581) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36' } },
];
const DATE_RE = /^\d{1,2} [A-Z][a-z]{2} \d{4}$/;

async function run(proj) {
  const dir = path.join(OUT, proj.name); fs.mkdirSync(dir, { recursive: true });
  const browser = await proj.type.launch();
  const ctx = await browser.newContext({ ...proj.ctx, viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: 'light' });
  const page = await ctx.newPage();
  const errors = [], requests = [];
  const origin = new URL(URL_).origin;
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.type() + ': ' + m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('request', r => { if (!r.url().startsWith(origin) && !r.url().startsWith('data:')) requests.push(r.url()); });
  const rep = { url: URL_, project: proj.name, at: new Date().toISOString(), checks: {} };
  const check = (k, ok, v) => { rep.checks[k] = { ok: !!ok, v }; };
  const wait = ms => page.waitForTimeout(ms);
  const shot = n => page.screenshot({ path: path.join(dir, n + '.png') });
  const prog = () => page.locator('#progLabel').textContent();
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.body.scrollWidth <= innerWidth);
  const small = () => page.evaluate(() => [...document.querySelectorAll('button, select, .rmain, .row')].filter(e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && r.bottom > 0 && r.top < innerHeight && !e.closest('[inert]'); })
    .filter(e => { const r = e.getBoundingClientRect(), min = e.matches('.row,.rmain,.more,#addBtn,#resetBtn,.snav button') ? 48 : 44; return r.height < min || r.width < 44; }).map(e => e.id || e.className));
  const bottomAnchored = id => page.evaluate(id => { const r = document.getElementById(id).getBoundingClientRect(); return Math.abs(r.bottom - innerHeight) <= 1 && Math.round(r.width) === innerWidth; }, id);
  const fold = () => page.evaluate(() => { const bar = document.querySelector('.bottom').getBoundingClientRect(); return [...document.querySelectorAll('.row')].filter(r => { const b = r.getBoundingClientRect(); return b.top >= 0 && b.bottom <= bar.top + 0.5; }).length; });

  await page.goto(URL_); await page.evaluate(() => localStorage.clear()); await page.reload(); await wait(600);
  check('items82', (await page.evaluate(() => window.__pack.state().items.length)) === 82 && (await page.locator('.row, .nrow').count()) === 82);
  check('seedProgress', (await prog()) === '0 of 65 packed · 65 left', await prog());
  const pass = await page.evaluate(() => document.getElementById('pass').innerText.replace(/\n+/g, ' | '));
  check('passText', pass.includes('29 Dec – 4 Jan 2027') && pass.includes('Family · Cold weather · 17 off') && !pass.includes('Perth'), pass);
  check('pills', JSON.stringify(await page.locator('.tpill').allTextContents()) === JSON.stringify(['Seoul · 29 Dec', '+ Trip']));
  check('fold844>=7', (await fold()) >= 7, await fold());
  check('overflowMain', await overflow());
  check('targetsMain', !(await small()).length, await small());
  const font = await page.evaluate(() => getComputedStyle(document.body).fontFamily);
  check('fontStack', font.replace(/["\s]/g, '') === '-apple-system,BlinkMacSystemFont,SFProText,SFProDisplay,Roboto,system-ui,sans-serif', font);
  check('noMono', (await page.evaluate(() => [...document.querySelectorAll('*')].filter(e => /mono|courier|consolas/i.test(getComputedStyle(e).fontFamily)).length)) === 0);
  const notTab = await page.evaluate(() => [...document.querySelectorAll('body *')].filter(e => [...e.childNodes].some(n => n.nodeType === 3 && /\d/.test(n.textContent)) && !getComputedStyle(e).fontVariantNumeric.includes('tabular-nums')).length);
  check('tabularNumsOnDigits', notTab === 0, notTab);
  check('no8E8E93', (await page.evaluate(() => [...document.querySelectorAll('*')].filter(e => /142, 142, 147/.test(getComputedStyle(e).color)).length)) === 0);
  await shot('01-main-above-fold');

  const css = await (await page.request.get(new URL('styles.css', URL_).href)).text();
  const both = sel => { const i = css.indexOf(sel), r = css.slice(i, css.indexOf('}', i)); return r.includes('-webkit-backdrop-filter:saturate(180%) blur(20px)') && r.includes(';backdrop-filter:saturate(180%) blur(20px)'); };
  check('backdropSource', both('.filterbar.stuck{') && both('.mini{') && both('.bottom{'));
  await page.evaluate(() => { const s = document.querySelector('[data-sec="electronics"]'); window.scrollTo(0, s.getBoundingClientRect().top + scrollY - 110); }); await page.waitForSelector('#mini.on', { timeout: 5000 }).catch(() => {}); await wait(300);
  const mini = await page.evaluate(() => ({ on: document.getElementById('mini').classList.contains('on'), text: document.getElementById('mini').innerText.replace(/\s+/g, ' ').trim(), top: document.getElementById('fbar').getBoundingClientRect().top }));
  check('stickyMini', mini.on && mini.text === 'Seoul 0 of 65 packed' && mini.top === 34, mini);
  await shot('02-scrolled-sticky');

  await page.evaluate(() => window.scrollTo(0, 0));
  await page.click('#seg button[data-f="door"]'); await wait(500);
  const door = await page.locator('.row .lbl').allTextContents();
  check('doorCheck', JSON.stringify(door) === JSON.stringify(['Work Mobile', 'Personal Mobile', 'Passport', 'Cash', 'Wallet', 'Medication', 'Apple Watch']) && (await page.locator('.doorcard .sh .r').textContent()) === '0 of 7', door);
  check('doorNoOutline', (await page.evaluate(() => getComputedStyle(document.querySelector('.doorcard .card')).boxShadow)) === 'none');
  await shot('03-door-check');
  await page.click('#seg button[data-f="todo"]'); await wait(300);
  check('todo65', (await page.locator('.row').count()) === 65);
  await page.click('#seg button[data-f="all"]'); await page.evaluate(() => window.scrollTo(0, 0));

  await page.click('#editTrip'); await wait(700);
  const dates = await page.evaluate(() => [document.getElementById('tLeaveV').textContent, document.getElementById('tRetV').textContent, document.getElementById('tRet').min]);
  check('editTripSheet', (await bottomAnchored('tripSheet')) && await overflow() && !(await small()).length);
  check('sheetDates', DATE_RE.test(dates[0]) && DATE_RE.test(dates[1]) && dates[0] === '29 Dec 2026' && dates[1] === '4 Jan 2027' && dates[2] === '2026-12-29', dates);
  await shot('04-edit-trip-sheet');
  await page.click('#tCancel'); await wait(500);
  await page.click('#addBtn'); await wait(700);
  check('addItemSheet', (await bottomAnchored('itemSheet')) && await overflow() && !(await small()).length);
  await shot('05-add-item-sheet');
  await page.fill('#iName', 'Umbrella'); await page.selectOption('#iSec', 'misc'); await page.click('#iChips [data-chip="work"]'); await page.click('#iDoor'); await page.click('#iSave'); await wait(500);
  check('addUmbrella', (await prog()) === '0 of 66 packed · 66 left' && (await page.evaluate(() => window.__pack.state().items.length)) === 83, await prog());
  await page.click('#resetBtn'); await wait(700);
  check('resetConfirm', (await page.locator('#confSheet .msg').innerText()).replace(/\n/g, ' ') === 'Reset checklist? Untick all 66 items for Seoul. Nothing is deleted.' && await bottomAnchored('confSheet'));
  await shot('06-reset-confirm');
  await page.click('#cNo'); await wait(500);
  await page.click('#addBtn'); await wait(500); await page.goBack(); await wait(500);
  check('androidBackClosesSheet', !(await page.locator('#itemLayer.open').count()) && page.url() === URL_);
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await page.click('#notBtn'); await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await wait(400);
  check('notOnTrip', (await page.locator('.nrow').count()) === 17 && !(await small()).length);
  await shot('07-not-on-this-trip');

  // PWA: manifest, SW, offline reload
  const man = await (await page.request.get(new URL('manifest.webmanifest', URL_).href)).json();
  check('manifest', man.name === 'Pack List' && man.display === 'standalone' && man.start_url === './' && man.icons.some(i => i.purpose === 'maskable'), { name: man.name, icons: man.icons.length });
  const sw = await page.evaluate(async () => { const r = await navigator.serviceWorker.ready; return { scope: r.scope, caches: await caches.keys() }; });
  check('serviceWorker', sw.scope === new URL('./', URL_).href && sw.caches.some(k => k.startsWith('packlist-v2-')), sw);
  await page.reload(); await wait(400);
  await ctx.setOffline(true); await page.reload(); await wait(600);
  check('offlineReload', (await page.locator('.row, .nrow').count()) === 83 && (await prog()) === '0 of 66 packed · 66 left');
  await page.click('.row[data-id="essentials:0"] .rmain');
  check('offlineInteract', (await prog()) === '1 of 66 packed · 65 left');
  await ctx.setOffline(false);

  await page.setViewportSize({ width: 390, height: 664 }); await page.evaluate(() => window.scrollTo(0, 0)); await wait(200);
  check('fold664>=4', (await fold()) >= 4, await fold());
  check('noThirdParty', !requests.length, requests);
  check('noConsoleErrors', !errors.length, errors);
  rep.passed = Object.values(rep.checks).filter(c => c.ok).length; rep.total = Object.keys(rep.checks).length;
  fs.writeFileSync(path.join(dir, 'qa-results.json'), JSON.stringify(rep, null, 1));
  await browser.close();
  return rep;
}
(async () => {
  let fail = 0;
  for (const p of PROJECTS) {
    const r = await run(p);
    const bad = Object.entries(r.checks).filter(([, c]) => !c.ok);
    console.log(p.name + ': ' + r.passed + '/' + r.total + ' checks passed' + (bad.length ? ' · FAILED: ' + bad.map(([k, c]) => k + '=' + JSON.stringify(c.v)).join('; ') : ''));
    fail += bad.length;
  }
  process.exit(fail ? 1 : 0);
})();
