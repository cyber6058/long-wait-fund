import fs from 'node:fs'; import test from 'node:test'; import assert from 'node:assert/strict';
import { rates, allEdges, survival, careDays, forecast, daysCovered, pace } from '../site/model.js';
import { outlook, place, wentHome, screenGift, checkAnimal, needsProof, animalsFromCSV, csvCell, MAX_AHEAD, CSV_COLS } from '../site/fund.js';
import { DEMO } from '../site/demo.js';
const load = f => JSON.parse(fs.readFileSync(new URL(f, import.meta.url)));
const M = load('../site/model.json'), FX = load('./fixtures.json');
const near = (a, b, t) => assert.ok(Math.abs(a - b) <= t, `${a} vs ${b}`);
const spent = g => g.blocks.reduce((s, b) => s + b.days * b.cost, 0) + g.pooled;
const gift = (o, R, amount, x = {}) => ({ id: 'g' + Math.random(), t: Date.now(), rescuerId: R.id, amount, match: 0, payer: 'p', status: 'placed', ...place(o, amount), ...x });

test('JavaScript matches Python on 200 random animals', () => {
  let worst = 0;
  for (const f of FX) {
    const S = survival(rates(M, f, f.mult), allEdges(M), f.waited, 90), c = careDays(S);
    near(S[30], f.p30, 2e-3); near(S[60], f.p60, 2e-3); near(c.mean[90], f.mean90, .1); near(c.vari[90], f.var90, 3);
    worst = Math.max(worst, Math.abs(c.mean[90] - f.mean90));
  }
  console.log('largest gap in 90-day care-days:', worst.toFixed(4));
});
test('curves fall, bands contain the mean, bill never beats everyone staying', () => {
  for (const R of DEMO) {
    const f = forecast(M, R);
    for (let u = 1; u <= 180; u++) { assert.ok(f.mean[u] >= f.mean[u - 1]); assert.ok(f.lo[u] <= f.mean[u] + 1e-6 && f.hi[u] >= f.mean[u] - 1e-6); assert.ok(f.mean[u] <= f.burn * u + 1e-6); }
    for (const r of f.rows) for (let u = 1; u <= 180; u++) assert.ok(r.S[u] <= r.S[u - 1]);
  }
});
test('cash edge cases', () => {
  const R = structuredClone(DEMO[0]);
  assert.equal(outlook(M, { ...R, cash: 0 }).covered, 0);
  assert.equal(outlook(M, { ...R, cash: 1e9 }).covered, null);
  assert.equal(outlook(M, { ...R, cash: 1e9 }).goal, 0);
  const e = outlook(M, { ...R, animals: [] }); assert.equal(e.goal, 0); assert.deepEqual(place(e, 50), { blocks: [], pooled: 50 });
});
test('every sen of a gift is accounted for, caps hold, at any size', () => {
  for (const R of DEMO) for (const amt of [1, 2.5, 7.77, 10, 30, 500, 20000]) {
    const o = outlook(M, R), g = gift(o, R, amt); near(spent(g), amt, .011);
    for (const b of g.blocks) assert.ok(b.days <= MAX_AHEAD && Number.isInteger(b.days));
  }
});
test('gift goes to the longest unpaid wait first; a chosen animal comes first', () => {
  const R = DEMO[0], o = outlook(M, R), rest = r => r.S.slice(o.covered).reduce((a, b) => a + b, 0);
  const top = [...o.rows].sort((a, b) => rest(b) - rest(a))[0].a.id;
  assert.equal(place(o, o.rows[0].a.cost).blocks[0].animalId, top);
  const other = o.rows.find(r => r.a.id !== top).a; assert.equal(place(o, other.cost * 3, other.id).blocks[0].animalId, other.id);
});
test('when an animal goes home its money moves and nothing is lost', () => {
  const R = DEMO[0]; let gifts = [];
  for (const a of [30, 60, 120]) gifts.push(gift(outlook(M, R, gifts), R, a));
  const id = gifts[0].blocks[0].animalId, r = wentHome(M, R, gifts, id);
  assert.ok(r.freed > 0); near(r.gifts.reduce((s, g) => s + spent(g), 0), 210, .02);
  assert.ok(r.gifts.every(g => g.blocks.every(b => b.animalId !== id)));
  let q = { rescuer: R, gifts }; for (const a of R.animals) q = wentHome(M, q.rescuer, q.gifts, a.id);
  near(q.gifts.reduce((s, g) => s + g.pooled, 0), 210, .02);
});
test('gift checks', () => {
  const R = DEMO[0], now = Date.now(), old = n => Array.from({ length: n }, (_, i) => ({ id: 'x' + i, t: now - 1000, amount: 2, payer: 'q' + i }));
  assert.equal(screenGift({ id: 'a', amount: 30, match: 0, payer: 'z' }, [], R, now).length, 0);
  assert.equal(screenGift({ id: 'a', amount: 2, match: 0, payer: 'z' }, old(5), R, now).length, 1);
  assert.equal(screenGift({ id: 'a', amount: 30, match: 0, payer: 'z' }, old(5), R, now).length, 0);
  assert.equal(screenGift({ id: 'a', amount: 30, match: 0, payer: 'z' }, old(4).map(x => ({ ...x, payer: 'z' })), R, now).length, 1);
  assert.equal(screenGift({ id: 'a', amount: 150, match: 150, payer: 'z' }, [], { ...R, verified: false }, now).length, 1);
});
test('animal checks', () => {
  const a = { id: 'n', name: 'Kopi', species: 'dog', age_months: 24, sex: 'male', fixed: 'no', breed: 'mixed_or_local', coat: 'black', size: 'medium', fur: 'short', vaccinated: 'no', dewormed: 'no', photos: 2, health: 'healthy', waited: 10, cost: 5 };
  assert.equal(checkAnimal(a).length, 0);
  for (const bad of [{ name: ' ' }, { age_months: -1 }, { age_months: NaN }, { waited: 900 }, { cost: 0 }, { waited: -2 }, { photos: NaN }]) assert.ok(checkAnimal({ ...a, ...bad }).length, JSON.stringify(bad));
  assert.ok(checkAnimal(a, [{ ...a, id: 'm', name: 'kopi' }]).length); assert.deepEqual(needsProof(M, a), []); assert.deepEqual(needsProof(M, { ...a, photos: 0 }), ['having no photos']);
});
test('CSV in and out', () => {
  let i = 0; const csv = '\ufeff' + CSV_COLS.join(',') + '\r\n"Ah, Boy",dog,24,30,2,5,male,no,mixed_or_local,black,medium,short,yes,yes,healthy\r\n<img src=x>,cat,3,10,,,,,,,,,,,\nBad,horse,3,10,,,,,,,,,,,\nZig,dog,abc,10,,,,,purple,,,,,,\n';
  const r = animalsFromCSV(csv, M.levels, () => 'c' + i++);
  assert.equal(r.good.length, 2); assert.equal(r.bad.length, 2); assert.equal(r.good[0].name, 'Ah, Boy'); assert.equal(r.good[1].cost, 2.5);
  assert.ok(animalsFromCSV('a,b\n1,2', M.levels, () => 'x').bad[0].includes('Missing')); assert.ok(animalsFromCSV('', M.levels, () => 'x').bad.length);
  assert.equal(csvCell('=1+1'), "'=1+1"); assert.equal(csvCell(-5), '-5');
});
test('pace: slower rehoming makes the forecast longer; blank leaves it alone', () => {
  const R = DEMO[0]; assert.ok(pace(M, R.animals, 14, 0) < pace(M, R.animals, 14, 14)); assert.equal(pace(M, R.animals, 0, 5), 1);
  assert.equal(forecast(M, { ...R, usual: '', gone90: '' }).speed, 1);
});
test('the public files hold no listing rows', () => {
  for (const f of ['../site/model.json', '../site/metrics.json', './fixtures.json']) { const t = fs.readFileSync(new URL(f, import.meta.url), 'utf8'); assert.ok(!/[0-9a-f]{32}|RescuerID|PetID|Description/i.test(t), f); }
  assert.deepEqual(Object.keys(M).sort(), ['base', 'cols', 'edges', 'k', 'k0', 'levels', 'num', 'pace_limits', 'pace_prior', 'source', 'tail', 'tail_edges', 'trees']);
});
test('200 animals forecast quickly', () => {
  const A = Array.from({ length: 200 }, (_, i) => ({ ...DEMO[0].animals[i % DEMO[0].animals.length], id: 'k' + i })); const t = performance.now();
  outlook(M, { ...DEMO[0], animals: A }); const ms = performance.now() - t; console.log('200 animals:', ms.toFixed(0), 'ms'); assert.ok(ms < 1000);
});
