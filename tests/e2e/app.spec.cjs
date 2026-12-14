// PackList v2 end-to-end checks (spec PL-01..PL-17). Runs on chromium-android and webkit-iphone at 390x844 @2x.
const { test: base, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const test = base.extend({
  page: async ({ page, baseURL }, use, testInfo) => {
    const problems = [];
    const origin = new URL(baseURL).origin;
    page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') problems.push(m.type() + ': ' + m.text()); });
    page.on('pageerror', e => problems.push('pageerror: ' + e.message));
    page.on('request', r => { const u = r.url(); if (!u.startsWith(origin) && !u.startsWith('data:') && !u.startsWith('blob:')) problems.push('third-party request: ' + u); });
    page.on('requestfailed', r => { if (!testInfo.title.includes('offline') || !/sw\.js/.test(r.url())) problems.push('request failed: ' + r.url() + ' ' + (r.failure() || {}).errorText); });
    await use(page);
    expect(problems, 'console errors/warnings, page errors, third-party or failed requests').toEqual([]);
  },
});

async function fresh(page) {
  await page.goto('./');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.locator('#progLabel')).toBeVisible();
}
const prog = page => page.locator('#progLabel').textContent();
const overflowOK = page => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.body.scrollWidth <= innerWidth);
const settle = page => page.waitForTimeout(450); // sheet / thumb transitions
async function sheetBox(page, id) {
  return page.evaluate(id => { const s = document.getElementById(id), r = s.getBoundingClientRect(), cs = getComputedStyle(s);
    return { top: r.top, bottom: r.bottom, left: r.left, width: r.width, vh: innerHeight, vw: innerWidth, radius: cs.borderTopLeftRadius }; }, id);
}
async function expectBottomSheet(page, id) {
  const b = await sheetBox(page, id);
  expect(Math.abs(b.bottom - b.vh)).toBeLessThanOrEqual(1);
  expect(b.width).toBeCloseTo(b.vw, 0);
  expect(b.radius).toBe('20px');
  expect(await overflowOK(page)).toBe(true);
}
async function smallTargets(page) {
  return page.evaluate(() => {
    const vis = e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && r.bottom > 0 && r.top < innerHeight && !e.closest('[inert]'); };
    const min = e => e.matches('.row,.rmain,.more,#addBtn,#resetBtn,.snav button') ? 48 : 44;
    return [...document.querySelectorAll('button, select, .rmain, .row, input[type=text]')].filter(vis)
      .filter(e => { const r = e.getBoundingClientRect(); return r.height < min(e) || r.width < 44; })
      .map(e => (e.id || e.className) + ' ' + Math.round(e.getBoundingClientRect().width) + 'x' + Math.round(e.getBoundingClientRect().height));
  });
}
async function rowsAbove(page) {
  return page.evaluate(() => { const bar = document.querySelector('.bottom').getBoundingClientRect();
    return [...document.querySelectorAll('.row')].filter(r => { const b = r.getBoundingClientRect(); return b.top >= 0 && b.bottom <= bar.top + 0.5; }).length; });
}

test('PL-01/02/03/04: fresh profile renders the Seoul seed with the design tokens', async ({ page }) => {
  await fresh(page);
  await expect(page).toHaveTitle('Pack List');
  await expect(page.locator('h1')).toHaveText('Pack List');
  expect(await page.evaluate(() => window.__pack.state().items.length)).toBe(82);
  expect(await page.locator('.row').count() + await page.locator('.nrow').count()).toBe(82);
  await expect(page.locator('.tpill')).toHaveText(['Seoul · 29 Dec', '+ Trip']);
  await expect(page.locator('.tpill[data-trip="seoul"]')).toHaveAttribute('aria-pressed', 'true');
  expect(await prog(page)).toBe('0 of 65 packed · 65 left');
  await expect(page.locator('.meta span')).toHaveText('29 Dec – 4 Jan 2027');
  await expect(page.locator('#editTrip span').first()).toHaveText('Family · Cold weather · 17 off');
  await expect(page.locator('#notBtn')).toContainText('Not on this trip (17)');
  await expect(page.locator('.bar')).toHaveAttribute('aria-valuemax', '65');
  expect(await page.content()).not.toContain('Perth');
  const meta = await page.evaluate(() => ({ lang: document.documentElement.lang, vp: document.querySelector('meta[name=viewport]').content, theme: document.querySelector('meta[name=theme-color]').content,
    font: getComputedStyle(document.body).fontFamily, bodyBg: getComputedStyle(document.body).backgroundColor,
    mono: [...document.querySelectorAll('*')].filter(e => /mono|courier|consolas/i.test(getComputedStyle(e).fontFamily)).length,
    notTab: [...document.querySelectorAll('body *')].filter(e => [...e.childNodes].some(n => n.nodeType === 3 && /\d/.test(n.textContent)) && !getComputedStyle(e).fontVariantNumeric.includes('tabular-nums')).map(e => e.tagName + '.' + e.className),
    formTab: [...document.querySelectorAll('button')].every(b => getComputedStyle(b).fontVariantNumeric.includes('tabular-nums')),
    grey8e: [...document.querySelectorAll('*')].filter(e => { const s = getComputedStyle(e); return [s.color, s.backgroundColor, s.borderTopColor, s.fill, s.stroke].some(c => /142, 142, 147/.test(c)); }).length,
    absUrls: [...document.querySelectorAll('[src],[href]')].map(e => e.getAttribute('src') || e.getAttribute('href')).filter(u => !u.startsWith('./')) }));
  expect(meta.lang).toBe('en');
  expect(meta.vp).toBe('width=device-width, initial-scale=1, viewport-fit=cover');
  expect(meta.theme).toBe('#F5F5F7');
  expect(meta.font.replace(/["\s]/g, '')).toBe('-apple-system,BlinkMacSystemFont,SFProText,SFProDisplay,Roboto,system-ui,sans-serif');
  expect(meta.bodyBg).toBe('rgb(245, 245, 247)');
  expect(meta.mono).toBe(0);
  expect(meta.notTab).toEqual([]);
  expect(meta.formTab).toBe(true);
  expect(meta.grey8e).toBe(0);
  expect(meta.absUrls).toEqual([]);
  expect(await overflowOK(page)).toBe(true);
});

test('PL-06/09/15: tap targets, 7 rows above the fold at 390x844 and 4 at 390x664', async ({ page }) => {
  await fresh(page);
  expect(await smallTargets(page)).toEqual([]);
  expect(await rowsAbove(page)).toBeGreaterThanOrEqual(7);
  const sizes = await page.evaluate(() => { const q = s => [...document.querySelectorAll(s)].map(e => e.getBoundingClientRect()); const mn = (s, k) => Math.min(...q(s).map(r => r[k]));
    return { rowH: mn('.row', 'height'), moreW: mn('.more', 'width'), moreH: mn('.more', 'height'), segH: mn('#seg button', 'height'), segW: mn('#seg button', 'width'), addH: mn('#addBtn', 'height'), resetH: mn('#resetBtn', 'height'), resetW: mn('#resetBtn', 'width'), pillH: mn('.tpill', 'height'), edit: mn('#editTrip', 'height'), bottomBtns: document.querySelectorAll('.bottom button').length }; });
  expect(sizes.rowH).toBeGreaterThanOrEqual(50); expect(sizes.moreW).toBeGreaterThanOrEqual(48); expect(sizes.moreH).toBeGreaterThanOrEqual(50);
  expect(sizes.segH).toBeGreaterThanOrEqual(44); expect(sizes.segW).toBeGreaterThanOrEqual(118);
  expect(sizes.addH).toBeGreaterThanOrEqual(48); expect(sizes.resetH).toBeGreaterThanOrEqual(48); expect(sizes.resetW).toBeGreaterThanOrEqual(79);
  expect(sizes.pillH).toBeGreaterThanOrEqual(44); expect(sizes.edit).toBeGreaterThanOrEqual(50); expect(sizes.bottomBtns).toBe(2);
  await expect(page.locator('.rmain').first()).toHaveAttribute('role', 'checkbox');
  await expect(page.locator('.more').first()).toHaveAttribute('aria-label', 'Edit Work Mobile');
  await page.setViewportSize({ width: 390, height: 664 });
  await page.waitForTimeout(100);
  expect(await rowsAbove(page)).toBeGreaterThanOrEqual(4);
});

test('PL-07: sticky mini progress and translucent filter bar', async ({ page, baseURL, request }) => {
  await fresh(page);
  await page.evaluate(() => { const s = document.querySelector('[data-sec="electronics"]'); window.scrollTo(0, s.getBoundingClientRect().top + scrollY - 110); });
  await expect(page.locator('#mini')).toHaveClass(/\bon\b/);
  await page.waitForTimeout(250);
  const st = await page.evaluate(() => ({ on: document.getElementById('mini').classList.contains('on'), hidden: document.getElementById('mini').getAttribute('aria-hidden'), text: document.getElementById('mini').innerText.replace(/\s+/g, ' ').trim(),
    top: document.getElementById('fbar').getBoundingClientRect().top, stuck: document.getElementById('fbar').classList.contains('stuck'), bf: getComputedStyle(document.getElementById('fbar')).backdropFilter || getComputedStyle(document.getElementById('fbar')).webkitBackdropFilter }));
  expect(st).toMatchObject({ on: true, hidden: 'false', text: 'Seoul 0 of 65 packed', top: 34, stuck: true });
  expect(st.bf).toContain('blur(20px)');
  const cssText = await (await request.get(new URL('styles.css', baseURL).href)).text();
  for (const sel of ['.filterbar.stuck{', '.mini{', '.bottom{']) {
    const rule = cssText.slice(cssText.indexOf(sel), cssText.indexOf('}', cssText.indexOf(sel)));
    expect(rule, sel).toContain('-webkit-backdrop-filter:saturate(180%) blur(20px)');
    expect(rule, sel).toContain(';backdrop-filter:saturate(180%) blur(20px)');
  }
  expect(cssText).toContain('env(safe-area-inset-bottom)');
  expect(cssText).toContain('100dvh');
  expect(cssText).not.toMatch(/8E8E93/i);
  expect(cssText).not.toContain('194,65,12,0.14');
  expect(await overflowOK(page)).toBe(true);
});

test('PL-07/08: To pack and Door check filters', async ({ page }) => {
  await fresh(page);
  await page.click('#seg button[data-f="todo"]');
  await expect(page.locator('#seg')).toHaveAttribute('data-i', '1');
  expect(await page.locator('.row').count()).toBe(65);
  for (const id of ['essentials:0', 'essentials:1', 'toiletries:0']) await page.click('.row[data-id="' + id + '"] .rmain');
  expect(await page.locator('.row').count()).toBe(62);
  expect(await page.locator('.row.done').count()).toBe(0);
  await page.click('#seg button[data-f="door"]');
  await settle(page);
  await expect(page.locator('.row .lbl')).toHaveText(['Work Mobile', 'Personal Mobile', 'Passport', 'Cash', 'Wallet', 'Medication', 'Apple Watch']);
  await expect(page.locator('.doorcard .sh .r')).toHaveText('2 of 7'); // essentials:0 and :1 are door items
  await expect(page.locator('.doorintro')).toHaveText('Last things into the bag before you lock the door.');
  await expect(page.locator('.row .sec-name').first()).toHaveText('Essentials');
  expect(await page.locator('#notBtn').count()).toBe(0);
  const c = await page.evaluate(() => ({ title: getComputedStyle(document.querySelector('.doorcard .sh')).color, card: getComputedStyle(document.querySelector('.doorcard .card')).boxShadow, sec: getComputedStyle(document.querySelector('.sec-name')).color }));
  expect(c).toEqual({ title: 'rgb(194, 65, 12)', card: 'none', sec: 'rgb(110, 110, 115)' });
  expect(await smallTargets(page)).toEqual([]);
  expect(await overflowOK(page)).toBe(true);
  await page.click('#seg button[data-f="all"]');
  await expect(page.locator('.row[data-id="essentials:0"]')).toHaveClass(/done/);
  await expect(page.locator('.tag-door').first()).toHaveCSS('color', 'rgb(194, 65, 12)');
  expect(await prog(page)).toBe('3 of 65 packed · 62 left');
});

test('PL-05/06: check, include, collapse and persistence across reload', async ({ page }) => {
  await fresh(page);
  await page.click('.row[data-id="essentials:0"] .rmain');
  await expect(page.locator('.row[data-id="essentials:0"] .rmain')).toHaveAttribute('aria-checked', 'true');
  expect(await prog(page)).toBe('1 of 65 packed · 64 left');
  await page.click('.row[data-id="essentials:1"] .more'); await settle(page);
  await page.click('#iCancel'); await settle(page);
  expect(await prog(page)).toBe('1 of 65 packed · 64 left');
  await page.click('[data-collapse="toiletries"]');
  await expect(page.locator('[data-sec="toiletries"]')).toHaveClass(/closed/);
  await page.click('#notBtn');
  await expect(page.locator('#notBtn')).toHaveAttribute('aria-expanded', 'true');
  expect(await page.locator('.nrow').count()).toBe(17);
  await expect(page.locator('.nrow:has-text("Work Shirts") small')).toHaveText('Essential Clothings · Work');
  await page.click('.inc[data-include="work:6"]');
  expect(await prog(page)).toBe('1 of 66 packed · 65 left');
  await expect(page.locator('.row[data-id="work:6"] .tag-t')).toHaveText('Added');
  await page.click('#seg button[data-f="todo"]');
  await page.reload();
  await expect(page.locator('#seg')).toHaveAttribute('data-i', '1');
  await expect(page.locator('[data-sec="toiletries"]')).toHaveClass(/closed/);
  await expect(page.locator('#notBtn')).toHaveAttribute('aria-expanded', 'true');
  expect(await prog(page)).toBe('1 of 66 packed · 65 left');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('pack-list.v2')).trips[0].forced['work:6'])).toBe(true);
});

test('PL-10/09: add item sheet is a bottom sheet; Umbrella is forced, tagged and persists', async ({ page }) => {
  await fresh(page);
  await page.click('#addBtn'); await settle(page);
  await expectBottomSheet(page, 'itemSheet');
  await expect(page.locator('#itemSheet h2')).toHaveText('Add item');
  await expect(page.locator('#iSave')).toBeDisabled();
  expect(await page.locator('#iSec option').count()).toBe(10);
  expect(await smallTargets(page)).toEqual([]);
  expect(await page.evaluate(() => getComputedStyle(document.getElementById('iName'), '::placeholder').color)).toBe('rgb(174, 174, 178)');
  await page.fill('#iName', '   ');
  await expect(page.locator('#iSave')).toBeDisabled();
  await page.fill('#iName', 'Umbrella'); await page.selectOption('#iSec', 'misc');
  await page.click('#iChips [data-chip="work"]'); await page.click('#iDoor');
  await expect(page.locator('#iDoor')).toHaveAttribute('aria-checked', 'true');
  await page.click('#iSave'); await settle(page);
  expect(await page.evaluate(() => window.__pack.state().items.length)).toBe(83);
  expect(await prog(page)).toBe('0 of 66 packed · 66 left');
  const last = page.locator('[data-sec="misc"] .row').last();
  await expect(last.locator('.lbl')).toHaveText('Umbrella');
  await expect(last.locator('.tag-door')).toHaveText('Door');
  await expect(last.locator('.tag-t')).toHaveText('Added');
  await expect(page.locator('#addBtn')).toBeFocused();
  await page.reload();
  await page.click('#seg button[data-f="door"]');
  await expect(page.locator('.row .lbl').last()).toHaveText('Umbrella');
  // HTML in names is escaped
  await page.click('#seg button[data-f="all"]');
  await page.click('#addBtn'); await settle(page);
  await page.fill('#iName', '<b>bold</b>'); await page.click('#iSave'); await settle(page);
  await expect(page.locator('.lbl', { hasText: '<b>bold</b>' })).toHaveCount(1);
});

test('PL-11: edit item, F-1 re-exclude by changing types, delete with confirm', async ({ page }) => {
  await fresh(page);
  await page.click('#notBtn');
  await page.click('.inc[data-include="work:6"]');
  expect(await prog(page)).toBe('0 of 66 packed · 66 left');
  // unchanged types keep it included
  await page.click('.more[data-edit="work:6"]'); await settle(page);
  await expect(page.locator('#itemSheet h2')).toHaveText('Edit item');
  await expect(page.locator('#iSave')).toHaveText('Save');
  await expect(page.locator('#iDel')).toHaveCSS('color', 'rgb(217, 45, 32)');
  await page.fill('#iName', 'Mouse + pad'); await page.click('#iSave'); await settle(page);
  expect(await prog(page)).toBe('0 of 66 packed · 66 left');
  // changed types clear the include override
  await page.click('.more[data-edit="work:6"]'); await settle(page);
  await page.click('#iChips [data-chip="running"]'); await page.click('#iSave'); await settle(page);
  expect(await prog(page)).toBe('0 of 65 packed · 65 left');
  await expect(page.locator('.nrow:has-text("Mouse + pad")')).toHaveCount(1);
  // delete: cancel returns to edit sheet, confirm deletes
  await page.click('.row[data-id="electronics:4"] .more'); await settle(page);
  await page.click('#iDel'); await settle(page);
  await expectBottomSheet(page, 'confSheet');
  await expect(page.locator('#confSheet .msg')).toContainText('Delete “Apple Watch Charger”?');
  await expect(page.locator('#confSheet .msg')).toContainText('It will be removed from every trip.');
  await page.click('#cNo'); await settle(page);
  await expect(page.locator('#itemLayer')).toHaveClass(/open/);
  await page.click('#iDel'); await settle(page);
  await page.click('#cYes'); await settle(page);
  expect(await page.evaluate(() => window.__pack.state().items.length)).toBe(81);
  expect(await prog(page)).toBe('0 of 64 packed · 64 left');
});

test('PL-12/13: reset confirm, edit trip dates and types, new trip, delete trip', async ({ page }) => {
  await fresh(page);
  await page.click('.row[data-id="essentials:0"] .rmain');
  await page.click('#resetBtn'); await settle(page);
  await expect(page.locator('#confSheet .msg')).toContainText('Untick all 65 items for Seoul. Nothing is deleted.');
  await expect(page.locator('#cYes')).toHaveCSS('color', 'rgb(12, 107, 77)');
  await page.click('#cYes'); await settle(page);
  expect(await prog(page)).toBe('0 of 65 packed · 65 left');

  await page.click('#editTrip'); await settle(page);
  await expectBottomSheet(page, 'tripSheet');
  expect(await smallTargets(page)).toEqual([]);
  await expect(page.locator('#tLeaveV')).toHaveText('29 Dec 2026');
  await expect(page.locator('#tRetV')).toHaveText('4 Jan 2027');
  await expect(page.locator('#tRet')).toHaveAttribute('min', '2026-12-29');
  const dateRe = /^\d{1,2} [A-Z][a-z]{2} \d{4}$/;
  await page.fill('#tLeave', '2026-12-31');
  await expect(page.locator('#tRet')).toHaveAttribute('min', '2026-12-31');
  await page.fill('#tLeave', '2027-01-10');
  await expect(page.locator('#tRetV')).toHaveText('10 Jan 2027');
  expect(await page.inputValue('#tRet')).toBe('2027-01-10');
  await page.fill('#tRet', '2027-01-15');
  await expect(page.locator('#tRetV')).toHaveText('15 Jan 2027');
  for (const id of ['#tLeaveV', '#tRetV']) expect(await page.locator(id).textContent()).toMatch(dateRe);
  await page.click('#tChips [data-chip="work"]');
  await page.click('#tDone'); await settle(page);
  await expect(page.locator('#editTrip span').first()).toHaveText('Family · Cold weather · Work · 4 off');
  expect(await prog(page)).toBe('0 of 78 packed · 78 left');
  await expect(page.locator('.meta span')).toHaveText('10–15 Jan');
  await expect(page.locator('#editTrip')).toBeFocused();

  await page.click('#newTrip'); await settle(page);
  await expect(page.locator('#tripSheet h2')).toHaveText('New trip');
  await expect(page.locator('#tDone')).toBeDisabled();
  for (const id of ['#tLeaveV', '#tRetV']) expect(await page.locator(id).textContent()).toMatch(dateRe);
  await page.fill('#tTo', 'Tokyo'); await page.click('#tDone'); await settle(page);
  expect(await page.locator('.tpill').count()).toBe(3);
  await expect(page.locator('#editTrip span').first()).toHaveText('No trip types · 27 off');
  expect(await prog(page)).toBe('0 of 55 packed · 55 left');

  await page.click('#editTrip'); await settle(page);
  await page.click('#tDel'); await settle(page);
  await expect(page.locator('#confSheet .msg')).toContainText('Delete Tokyo?');
  await expect(page.locator('#cYes')).toHaveCSS('color', 'rgb(217, 45, 32)');
  await page.click('#cYes'); await settle(page);
  expect(await page.locator('.tpill').count()).toBe(2);
  expect(await page.evaluate(() => window.__pack.state().activeTrip)).toBe('seoul');
  // 6+ trips: the pill row scrolls inside itself, page never overflows
  for (let i = 0; i < 6; i++) { await page.click('#newTrip'); await settle(page); await page.fill('#tTo', 'A very long destination name ' + i); await page.click('#tDone'); await settle(page); }
  expect(await overflowOK(page)).toBe(true);
});

test('PL-09: Android back, Escape and scrim close the top-most sheet only', async ({ page }) => {
  await fresh(page);
  const url = page.url();
  await page.click('#addBtn'); await settle(page);
  await page.goBack(); await settle(page);
  await expect(page.locator('#itemLayer')).not.toHaveClass(/open/);
  expect(page.url()).toBe(url);
  await page.click('#editTrip'); await settle(page);
  await page.click('#tDel'); await settle(page);
  await page.goBack(); await settle(page);
  await expect(page.locator('#confLayer')).not.toHaveClass(/open/);
  await expect(page.locator('#tripLayer')).toHaveClass(/open/);
  await page.goBack(); await settle(page);
  await expect(page.locator('#tripLayer')).not.toHaveClass(/open/);
  // other close paths leave no stale history entries
  const len0 = await page.evaluate(() => history.length);
  for (let i = 0; i < 3; i++) { await page.click('#addBtn'); await settle(page); await page.click('#iCancel'); await settle(page); }
  expect(await page.evaluate(() => history.state)).toBeNull();
  await page.click('#addBtn'); await settle(page);
  await page.keyboard.press('Escape'); await settle(page);
  await expect(page.locator('#itemLayer')).not.toHaveClass(/open/);
  await page.click('#addBtn'); await settle(page);
  await page.mouse.click(195, 60); await settle(page); // scrim
  await expect(page.locator('#itemLayer')).not.toHaveClass(/open/);
  expect(await page.evaluate(() => history.state)).toBeNull();
  expect(await page.evaluate(() => history.length)).toBeLessThanOrEqual(len0 + 1);
  // background is inert while a sheet is open
  await page.click('#addBtn'); await settle(page);
  expect(await page.evaluate(() => document.getElementById('list').inert && document.querySelector('.bottom').inert)).toBe(true);
});

test('PL-09: drag the grab handle down >80px closes; a short drag springs back', async ({ page }) => {
  await fresh(page);
  const drag = (dy, steps, ms) => page.evaluate(async ({ dy, steps, ms }) => {
    const g = document.querySelector('.layer.open .grab'), r = g.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + 2;
    const ev = (t, yy, el) => el.dispatchEvent(new PointerEvent(t, { bubbles: true, pointerId: 7, pointerType: 'touch', clientX: x, clientY: yy, isPrimary: true }));
    ev('pointerdown', y, g);
    for (let i = 1; i <= steps; i++) { await new Promise(res => setTimeout(res, ms)); ev('pointermove', y + dy * i / steps, document); }
    ev('pointerup', y + dy, document);
  }, { dy, steps, ms });
  await page.click('#addBtn'); await settle(page);
  await drag(30, 6, 40); await settle(page);
  await expect(page.locator('#itemLayer')).toHaveClass(/open/);
  expect(Math.abs((await sheetBox(page, 'itemSheet')).bottom - 844)).toBeLessThanOrEqual(1);
  await drag(140, 8, 20); await settle(page);
  await expect(page.locator('#itemLayer')).not.toHaveClass(/open/);
  expect(await page.evaluate(() => history.state)).toBeNull();
});

test('PL-03: corrupt, empty and unwritable storage fall back safely', async ({ page }) => {
  for (const bad of ['{', '{}', '{"items":[],"trips":[]}']) {
    await page.goto('./');
    await page.evaluate(v => localStorage.setItem('pack-list.v2', v), bad);
    await page.reload();
    expect(await prog(page), bad).toBe('0 of 65 packed · 65 left');
  }
  await page.evaluate(() => localStorage.setItem('pack-list.v2', JSON.stringify({ items: window.__pack.state().items, trips: [{ id: 'x', to: 'Bali', from: 'Singapore', leave: '2027-03-01', ret: '2027-03-05', types: [] }], activeTrip: 'gone' })));
  await page.reload();
  expect(await prog(page)).toBe('0 of 55 packed · 55 left');
  await page.addInitScript(() => { Storage.prototype.setItem = function () { throw new Error('QuotaExceededError'); }; });
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.click('.row[data-id="essentials:0"] .rmain');
  expect(await prog(page)).toBe('1 of 65 packed · 64 left');
  await page.click('#addBtn'); await settle(page); await page.fill('#iName', 'Hat'); await page.click('#iSave'); await settle(page);
  expect(await prog(page)).toBe('1 of 66 packed · 65 left');
});

test('PL-14: manifest, icons and service worker; offline reload keeps working', async ({ page, context, baseURL, request }) => {
  await fresh(page);
  const man = await (await request.get(new URL('manifest.webmanifest', baseURL).href)).json();
  expect(man).toMatchObject({ name: 'Pack List', short_name: 'Pack List', display: 'standalone', start_url: './', scope: './', background_color: '#F5F5F7', theme_color: '#F5F5F7', orientation: 'portrait' });
  const purposes = man.icons.map(i => i.sizes + ':' + i.purpose);
  for (const need of ['192x192:any', '512x512:any', '512x512:maskable']) expect(purposes).toContain(need);
  for (const href of [...man.icons.map(i => i.src), await page.locator('link[rel=apple-touch-icon]').getAttribute('href')]) {
    const res = await request.get(new URL(href, baseURL).href); expect(res.status(), href).toBe(200); expect(res.headers()['content-type']).toContain('image/png');
  }
  const ios = await page.evaluate(() => ({ cap: document.querySelector('meta[name=apple-mobile-web-app-capable]').content, title: document.querySelector('meta[name=apple-mobile-web-app-title]').content, bar: document.querySelector('meta[name=apple-mobile-web-app-status-bar-style]').content, touch: document.querySelector('link[rel=apple-touch-icon]').getAttribute('sizes') }));
  expect(ios).toEqual({ cap: 'yes', title: 'Pack List', bar: 'default', touch: '180x180' });
  const sw = await page.evaluate(async () => { const reg = await navigator.serviceWorker.ready; return { scope: reg.scope, script: reg.active.scriptURL, caches: await caches.keys() }; });
  expect(sw.scope).toBe(new URL('./', baseURL).href);
  expect(sw.script).toBe(new URL('sw.js', baseURL).href);
  expect(sw.caches.filter(k => k.startsWith('packlist-v2-'))).toHaveLength(1);
  await page.click('.row[data-id="essentials:2"] .rmain');
  await page.reload(); // now controlled by the SW
  expect(await page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  await page.reload();
  expect(await page.locator('.row').count() + await page.locator('.nrow').count()).toBe(82);
  expect(await prog(page)).toBe('1 of 65 packed · 64 left');
  await page.click('.row[data-id="essentials:3"] .rmain');
  await page.click('#addBtn'); await settle(page); await page.fill('#iName', 'Offline socks'); await page.click('#iSave'); await settle(page);
  await page.click('#editTrip'); await settle(page); await page.click('#tChips [data-chip="running"]'); await page.click('#tDone'); await settle(page);
  expect(await prog(page)).toBe('2 of 69 packed · 67 left');
  await context.setOffline(false);
});

test('PL-17: screenshots for visual QA', async ({ page }, testInfo) => {
  const dir = process.env.SHOTS_DIR ? path.join(process.env.SHOTS_DIR, testInfo.project.name) : testInfo.outputPath('shots');
  fs.mkdirSync(dir, { recursive: true });
  const shot = async n => page.screenshot({ path: path.join(dir, n + '.png') });
  await fresh(page);
  await page.waitForTimeout(300);
  await shot('01-main-above-fold');
  await page.evaluate(() => { const s = document.querySelector('[data-sec="electronics"]'); window.scrollTo(0, s.getBoundingClientRect().top + scrollY - 110); });
  await page.waitForTimeout(500); await shot('02-scrolled-sticky');
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.click('#seg button[data-f="door"]'); await settle(page); await shot('03-door-check');
  await page.click('#seg button[data-f="all"]'); await page.evaluate(() => window.scrollTo(0, 0));
  await page.click('#editTrip'); await page.waitForTimeout(700); await shot('04-edit-trip-sheet');
  await page.click('#tCancel'); await settle(page);
  await page.click('#addBtn'); await page.waitForTimeout(700); await shot('05-add-item-sheet');
  await page.click('#iCancel'); await settle(page);
  await page.click('#resetBtn'); await page.waitForTimeout(700); await shot('06-reset-confirm');
  await page.click('#cNo'); await settle(page);
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.click('#notBtn'); await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await page.waitForTimeout(400);
  await shot('07-not-on-this-trip');
});
