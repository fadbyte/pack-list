const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const S = require('../../store.js');

function mockStorage(init = {}, { throwOnSet = false } = {}) {
  const m = { ...init };
  return { m, getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { if (throwOnSet) throw new Error('QuotaExceeded'); m[k] = String(v); } };
}
const seoul = st => S.findTrip(st, 'seoul');
const label = s => s.done + ' of ' + s.tot + ' packed · ' + s.left + ' left';

test('seed: 82 items, per-section counts, 7 door items, unique stable ids', () => {
  const st = S.seed();
  assert.equal(st.items.length, 82);
  const counts = {};
  st.items.forEach(i => (counts[i.sec] = (counts[i.sec] || 0) + 1));
  assert.deepEqual(counts, { essentials: 14, electronics: 6, clothings: 15, work: 8, connectivity: 5, toiletries: 15, optional: 5, cold: 5, misc: 5, leave: 4 });
  assert.deepEqual(st.items.filter(i => i.door).map(i => i.name), ['Work Mobile', 'Personal Mobile', 'Passport', 'Cash', 'Wallet', 'Medication', 'Apple Watch']);
  assert.equal(new Set(st.items.map(i => i.id)).size, 82);
  assert.equal(st.items.filter(i => !i.types.length).length, 55);
  const byType = {};
  st.items.forEach(i => i.types.forEach(t => (byType[t] = (byType[t] || 0) + 1)));
  assert.deepEqual(byType, { work: 13, family: 5, cold: 5, running: 3, driving: 1 });
  assert.equal(S.findItem(st, 'essentials:0').name, 'Work Mobile');
  assert.equal(S.findItem(st, 'work:0').name, 'Work Mobile');
  assert.equal(S.findItem(st, 'electronics:5').name, 'Google TV + Remote');
});

test('seed items match the prototype SEED array exactly', () => {
  const proto = path.join(__dirname, '../../../pack-list-design/travel-packlist-v2.html');
  if (!fs.existsSync(proto)) return; // the design file lives on the shared box, not in CI
  const html = fs.readFileSync(proto, 'utf8');
  const src = html.slice(html.indexOf('var SEED='), html.indexOf('];', html.indexOf('var SEED=')) + 2);
  assert.deepEqual(S.SEED, new Function(src + ';return SEED;')());
});

test('production seed: one Seoul trip, Family + Cold weather, nothing ticked (OQ-8)', () => {
  const st = S.seed();
  assert.equal(st.trips.length, 1);
  assert.deepEqual(seoul(st), { id: 'seoul', from: 'Singapore', to: 'Seoul', leave: '2026-12-29', ret: '2027-01-04', types: ['family', 'cold'], checked: {}, forced: {} });
  assert.equal(st.activeTrip, 'seoul');
  assert.equal(label(S.stats(st, seoul(st))), '0 of 65 packed · 65 left');
  assert.equal(S.stats(st, seoul(st)).off, 17);
  assert.equal(S.doorItems(st, seoul(st)).length, 7);
  assert.ok(!JSON.stringify(st).includes('Perth'));
});

test('active counts per trip type set', () => {
  const st = S.seed();
  const c = types => { const s = S.stats(st, { types, checked: {}, forced: {} }); return [s.tot, s.off]; };
  assert.deepEqual(c(['family', 'cold']), [65, 17]);
  assert.deepEqual(c(['family', 'cold', 'work']), [78, 4]);
  assert.deepEqual(c(['family', 'cold', 'work', 'running']), [81, 1]);
  assert.deepEqual(c(['family', 'cold', 'work', 'running', 'driving']), [82, 0]);
  assert.deepEqual(c([]), [55, 27]);
  assert.deepEqual(c(['family', 'driving']), [61, 21]);
});

test('dates: local parsing, sheet format, header range rules (OQ-1)', () => {
  assert.equal(S.dmy('2026-12-13'), '13 Dec 2026');
  assert.equal(S.dmy('2027-01-04'), '4 Jan 2027');
  assert.equal(S.range('2026-12-13', '2026-12-27'), '13\u201327 Dec');
  assert.equal(S.range('2027-01-03', '2027-02-09'), '3 Jan \u2013 9 Feb');
  assert.equal(S.range('2026-12-29', '2027-01-04'), '29 Dec \u2013 4 Jan 2027');
  assert.equal(S.range('2026-12-27', '2026-12-27'), '27 Dec');
  assert.equal(S.dm('2026-12-29'), '29 Dec');
  const t = { leave: '2026-12-29', ret: '2027-01-04' };
  assert.equal(S.when(t, new Date(2026, 11, 14)), 'In 15 days');
  assert.equal(S.when(t, new Date(2026, 11, 28, 23, 59)), 'Wheels up tomorrow');
  assert.equal(S.when(t, new Date(2026, 11, 29, 0, 1)), 'Wheels up today');
  assert.equal(S.when(t, new Date(2027, 0, 2)), 'Trip in progress');
  assert.equal(S.when(t, new Date(2027, 0, 5)), 'Trip complete');
  const d = S.newTripDraft(new Date(2026, 11, 14));
  assert.deepEqual([d.from, d.to, d.leave, d.ret, d.types.length], ['Singapore', '', '2026-12-28', '2027-01-04', 0]);
});

test('load: missing, corrupt, {}, trips:[] all re-seed; never throws', () => {
  assert.equal(S.load(mockStorage()).source, 'seed');
  const bads = ['{', '{}', 'null', '"x"', '[]', JSON.stringify({ items: [], trips: [] }), JSON.stringify({ items: 3, trips: [] }),
    JSON.stringify({ items: [{ id: 'a', name: 'A', sec: 'misc', types: [], door: false }], trips: [] })];
  for (const bad of bads) {
    const ms = mockStorage({ 'pack-list.v2': bad });
    const res = S.load(ms);
    assert.equal(res.source, 'recovered', bad);
    assert.equal(res.state.items.length, 82, bad);
    assert.equal(res.state.activeTrip, 'seoul');
    assert.equal(ms.m['pack-list.v2'], bad, 'the stored value is not overwritten by loading');
  }
  const throwing = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
  assert.equal(S.load(throwing).state.items.length, 82);
});

test('load: defaults missing optional fields, unknown activeTrip falls back, stored data kept as is', () => {
  const st = S.seed();
  st.trips.push({ id: 't1', from: 'Singapore', to: 'Tokyo', leave: '2027-02-01', ret: '2027-02-05', types: [] });
  delete st.trips[0].forced; delete st.collapsed; delete st.notOpen; delete st.filter;
  st.activeTrip = 'nope';
  st.items.push({ id: 'c1', name: 'Umbrella', sec: 'misc', types: [], door: true });
  seoul(st).checked['toiletries:0'] = 1;
  const res = S.load(mockStorage({ 'pack-list.v2': JSON.stringify(st) }));
  assert.equal(res.source, 'pack-list.v2');
  assert.equal(res.state.items.length, 83);
  assert.equal(res.state.activeTrip, 'seoul');
  assert.deepEqual(res.state.trips[0].forced, {});
  assert.deepEqual(res.state.trips[1].checked, {});
  assert.deepEqual(res.state.trips[1].forced, {});
  assert.equal(res.state.filter, 'all');
  assert.equal(res.state.notOpen, false);
  assert.deepEqual(res.state.collapsed, {});
  assert.equal(S.stats(res.state, seoul(res.state)).done, 1);
});

test('earlier pre-release data (prototype Perth seed, no version field) is used as stored', () => {
  const st = { items: S.seed().items, activeTrip: 'perth', filter: 'door', collapsed: { misc: true }, notOpen: true,
    trips: [{ id: 'perth', from: 'Singapore', to: 'Perth', leave: '2026-12-13', ret: '2026-12-27', types: ['family', 'driving'], checked: { 'essentials:3': 1 }, forced: {} }] };
  const res = S.load(mockStorage({ 'pack-list.v2': JSON.stringify(st) }));
  assert.equal(res.state.activeTrip, 'perth');
  assert.equal(res.state.filter, 'door');
  assert.equal(res.state.notOpen, true);
  assert.deepEqual(res.state.collapsed, { misc: true });
  assert.equal(S.stats(res.state, res.state.trips[0]).done, 1);
});

test('save: round trip under pack-list.v2; quota errors return false, never throw', () => {
  const ms = mockStorage(); const st = S.seed(); S.toggle(st, 'essentials:0');
  assert.equal(S.save(ms, st), true);
  assert.ok('pack-list.v2' in ms.m);
  const again = S.load(ms).state;
  assert.equal(S.stats(again, seoul(again)).done, 1);
  assert.equal(S.save(mockStorage({}, { throwOnSet: true }), st), false);
});

test('toggle is per trip; include forces only on the active trip', () => {
  const st = S.seed();
  S.addTrip(st, { from: '', to: 'Tokyo', leave: '2027-02-01', ret: '2027-02-05', types: [] });
  st.activeTrip = 'seoul';
  S.toggle(st, 'essentials:0');
  assert.equal(seoul(st).checked['essentials:0'], 1);
  assert.equal(st.trips[1].checked['essentials:0'], undefined);
  S.toggle(st, 'essentials:0');
  assert.equal(seoul(st).checked['essentials:0'], undefined);
  S.include(st, 'work:6'); // Mouse
  assert.equal(S.stats(st, seoul(st)).tot, 66);
  assert.equal(st.trips[1].forced['work:6'], undefined);
});

test('addItem: trims, forces when types mismatch, appends', () => {
  const st = S.seed();
  assert.equal(S.addItem(st, { name: '   ', sec: 'misc', types: [], door: false }), null);
  const n = S.addItem(st, { name: ' Umbrella ', sec: 'misc', types: ['work'], door: true });
  assert.equal(n.name, 'Umbrella');
  assert.equal(st.items.length, 83);
  assert.equal(st.items[82], n);
  assert.equal(seoul(st).forced[n.id], true);
  assert.equal(label(S.stats(st, seoul(st))), '0 of 66 packed · 66 left');
  assert.ok(S.doorItems(st, seoul(st)).includes(n));
  const m = S.addItem(st, { name: 'Sunscreen', sec: 'toiletries', types: ['family'], door: false });
  assert.equal(seoul(st).forced[m.id], undefined);
  assert.notEqual(m.id, n.id);
});

test('F-1: saving Edit item with CHANGED trip types clears Include on every trip', () => {
  const st = S.seed();
  const tokyo = S.addTrip(st, { from: '', to: 'Tokyo', leave: '2027-02-01', ret: '2027-02-05', types: [] });
  S.include(st, 'work:6'); // included on Tokyo (active)
  st.activeTrip = 'seoul';
  S.include(st, 'work:6'); // and on Seoul
  assert.equal(S.stats(st, seoul(st)).tot, 66);
  S.updateItem(st, 'work:6', { name: 'Mouse', sec: 'work', types: ['work', 'running'], door: false });
  assert.equal(seoul(st).forced['work:6'], undefined);
  assert.equal(tokyo.forced['work:6'], undefined);
  assert.equal(S.stats(st, seoul(st)).tot, 65);
  assert.ok(S.offItems(st, seoul(st)).some(i => i.id === 'work:6'));
});

test('F-1: saving Edit item with UNCHANGED trip types keeps Include overrides', () => {
  const st = S.seed();
  const tokyo = S.addTrip(st, { from: '', to: 'Tokyo', leave: '2027-02-01', ret: '2027-02-05', types: [] });
  S.include(st, 'work:6');
  st.activeTrip = 'seoul';
  S.include(st, 'work:6');
  S.updateItem(st, 'work:6', { name: 'Mouse (renamed)', sec: 'misc', types: ['work'], door: true });
  assert.equal(seoul(st).forced['work:6'], true);
  assert.equal(tokyo.forced['work:6'], true);
  assert.equal(S.stats(st, seoul(st)).tot, 66);
  // same set in a different order is "unchanged" too
  const it = S.findItem(st, 'clothings:3'); it.types = ['work', 'cold']; S.include(st, 'clothings:3');
  S.updateItem(st, 'clothings:3', { name: it.name, sec: it.sec, types: ['cold', 'work'], door: false });
  assert.equal(seoul(st).forced['clothings:3'], true);
});

test('updateItem keeps ticks; deleteItem never renumbers and cleans refs', () => {
  const st = S.seed();
  S.toggle(st, 'essentials:3');
  S.updateItem(st, 'essentials:3', { name: 'Visa', sec: 'misc', types: [], door: false });
  assert.equal(S.findItem(st, 'essentials:3').sec, 'misc');
  assert.equal(seoul(st).checked['essentials:3'], 1);
  S.deleteItem(st, 'essentials:3');
  assert.equal(st.items.length, 81);
  assert.equal(S.findItem(st, 'essentials:4').name, 'Print Visa Documents');
  assert.equal(seoul(st).checked['essentials:3'], undefined);
  assert.equal(S.stats(st, seoul(st)).done, 0);
});

test('stale checked/forced ids never affect counts', () => {
  const st = S.seed(); seoul(st).checked['gone:99'] = 1; seoul(st).forced['gone:98'] = true;
  assert.deepEqual(S.stats(st, seoul(st)), { tot: 65, done: 0, left: 65, off: 17 });
});

test('trips: add, update with clamp, reset only active, delete, last-trip placeholder', () => {
  const st = S.seed();
  assert.equal(S.addTrip(st, { from: '', to: '  ', leave: '2026-12-20', ret: '2026-12-21', types: [] }), null);
  const t = S.addTrip(st, { from: '', to: 'Tokyo', leave: '2026-12-20', ret: '2026-12-10', types: [] });
  assert.equal(t.from, 'Singapore'); assert.equal(t.ret, '2026-12-20'); assert.equal(st.activeTrip, t.id);
  assert.equal(label(S.stats(st, t)), '0 of 55 packed · 55 left');
  S.toggle(st, 'essentials:1');
  st.activeTrip = 'seoul'; S.toggle(st, 'essentials:0');
  S.updateTrip(st, 'seoul', { from: 'Singapore', to: 'Seoul', leave: '2026-12-29', ret: '2027-01-04', types: ['family', 'cold', 'work'] });
  assert.equal(S.stats(st, seoul(st)).tot, 78); assert.equal(S.stats(st, seoul(st)).done, 1);
  S.resetTrip(st, 'seoul');
  assert.equal(S.stats(st, seoul(st)).done, 0);
  assert.equal(t.checked['essentials:1'], 1, 'other trips untouched');
  st.activeTrip = t.id;
  S.deleteTrip(st, t.id);
  assert.equal(st.activeTrip, 'seoul');
  S.deleteTrip(st, 'seoul', new Date(2026, 11, 14));
  assert.equal(st.trips.length, 1);
  assert.deepEqual([st.trips[0].from, st.trips[0].to, st.trips[0].leave, st.trips[0].ret, st.trips[0].types.length], ['Singapore', 'New trip', '2026-12-14', '2026-12-14', 0]);
  assert.equal(st.activeTrip, st.trips[0].id);
  assert.equal(st.items.length, 82);
});
