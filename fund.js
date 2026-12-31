// Money rules: who a gift feeds, what happens when an animal leaves, and what gets stopped for a check.
import { forecast, daysCovered, HORIZON, rates, survival, careDays, allEdges } from './model.js';

export const PLAN_DAYS = 60;    // the goal covers this many days ahead
export const MAX_AHEAD = 60;    // no animal is paid further ahead than this beyond the cash
const BLOCK = 5;                // days handed out at a time, so one gift does not all land on one animal
const cents = x => Math.round(x * 100) / 100;

export function outlook(model, R, gifts = []) {
  const f = forecast(model, R);
  const covered = daysCovered(f.mean, R.cash);
  const funded = {};
  let given = 0, pooled = 0;
  for (const g of gifts) if (g.rescuerId === R.id && g.status === 'placed') {
    given += g.amount + g.match; pooled += g.pooled || 0;
    for (const b of g.blocks) funded[b.animalId] = (funded[b.animalId] || 0) + b.days;
  }
  const goal = Math.max(0, cents(f.mean[PLAN_DAYS] - R.cash));
  return { ...f, covered, early: daysCovered(f.hi, R.cash), late: daysCovered(f.lo, R.cash), funded, given: cents(given), pooled, goal, left: Math.max(0, cents(goal - given)) };
}

// Food days still expected to be needed by this animal and not paid by cash or earlier gifts.
export const unpaid = (row, from, funded) => {
  let s = 0;
  for (let u = Math.min(HORIZON, from + funded); u <= HORIZON; u++) s += row.S[u];
  return s;
};

// Longest unpaid wait first, five days at a time. `only` limits the gift to one animal, then falls back to the rest.
export function place(o, amount, only = null) {
  const from = o.covered ?? HORIZON, funded = { ...o.funded }, got = {};
  let money = amount;
  const run = rows => {
    for (let guard = 0; guard < 5000; guard++) {
      let best = null, top = 1; // less than one expected day is not worth a block
      for (const r of rows) {
        const n = funded[r.a.id] || 0;
        if (n >= MAX_AHEAD || money < r.a.cost - 1e-9) continue;
        const s = unpaid(r, from, n);
        if (s > top) { top = s; best = r; }
      }
      if (!best) return;
      const n = funded[best.a.id] || 0;
      const d = Math.min(BLOCK, MAX_AHEAD - n, Math.floor((money + 1e-9) / best.a.cost));
      funded[best.a.id] = n + d; got[best.a.id] = (got[best.a.id] || 0) + d; money = cents(money - d * best.a.cost);
    }
  };
  if (only) run(o.rows.filter(r => r.a.id === only));
  run(o.rows);
  const blocks = Object.entries(got).map(([animalId, days]) => ({ animalId, days, cost: o.rows.find(r => r.a.id === animalId).a.cost }))
    .sort((a, b) => b.days * b.cost - a.days * a.cost);
  return { blocks, pooled: cents(money) };
}

// An animal went home. Its unused food days become money again and go to the animals still waiting.
export function wentHome(model, R, gifts, animalId) {
  let freed = 0;
  const next = { ...R, animals: R.animals.filter(a => a.id !== animalId), gone90: R.gone90 === null || R.gone90 === '' ? R.gone90 : +R.gone90 + 1 };
  gifts = gifts.map(g => {
    if (g.rescuerId !== R.id || !g.blocks.some(b => b.animalId === animalId)) return g;
    const back = g.blocks.filter(b => b.animalId === animalId).reduce((s, b) => s + b.days * b.cost, 0);
    freed += back;
    return { ...g, blocks: g.blocks.filter(b => b.animalId !== animalId), pooled: cents((g.pooled || 0) + back) };
  });
  const moved = [];
  if (next.animals.length) gifts = gifts.map(g => {
    if (g.rescuerId !== R.id || g.status !== 'placed' || !(g.pooled > 0)) return g;
    const p = place(outlook(model, next, gifts.map(x => x.id === g.id ? g : x)), g.pooled);
    const blocks = g.blocks.map(b => ({ ...b }));
    for (const b of p.blocks) {
      const old = blocks.find(x => x.animalId === b.animalId);
      old ? old.days += b.days : blocks.push(b);
      const m = moved.find(x => x.animalId === b.animalId);
      m ? m.days += b.days : moved.push({ ...b });
    }
    const out = { ...g, blocks, pooled: p.pooled };
    gifts = gifts.map(x => x.id === g.id ? out : x);
    return out;
  });
  return { rescuer: next, gifts, freed: cents(freed), moved };
}

// Gift checks. Anything returned here puts the gift on hold until a person looks.
export function screenGift(g, gifts, rescuer, now = Date.now()) {
  const why = [], ago = (x, min) => now - x.t <= min * 60000;
  const same = gifts.filter(x => x.payer === g.payer && x.id !== g.id);
  if (same.filter(x => ago(x, 10)).length >= 4) why.push('Five or more gifts from one device in ten minutes');
  if (g.amount <= 5 && gifts.filter(x => x.id !== g.id && x.amount <= 5 && ago(x, 10)).length >= 5) why.push('A burst of very small gifts, the usual sign of stolen cards being tested');
  if (g.amount > 5000) why.push('Over RM 5,000');
  if (!rescuer.verified && g.amount + g.match > 200) why.push('Over RM 200 to a rescuer who is not verified yet');
  return why;
}

export const RULES = {
  species: ['dog', 'cat'], maxAnimals: 200,
};

// Problems a rescuer must fix (errors) and claims PetFinder.my should see proof for (proof).
export function checkAnimal(a, others = []) {
  const e = [];
  const num = (v, lo, hi) => typeof v === 'number' && isFinite(v) && v >= lo && v <= hi;
  if (!a.name || !a.name.trim()) e.push(['name', 'Give the animal a name.']);
  if (!RULES.species.includes(a.species)) e.push(['species', 'Choose dog or cat.']);
  if (!num(a.age_months, 0, 360)) e.push(['age', 'Enter an age between 0 and 30 years.']);
  if (!num(a.waited, 0, 5000)) e.push(['waited', 'Enter the days in your care, 0 or more.']);
  else if (num(a.age_months, 0, 360) && a.waited > a.age_months * 30.4 + 31) e.push(['waited', 'It cannot have been in care longer than it has been alive.']);
  if (!num(a.photos, 0, 50)) e.push(['photos', 'Enter how many photos the listing has, 0 to 50.']);
  if (!num(a.cost, 0.5, 200)) e.push(['cost', 'Enter a daily food cost between RM 0.50 and RM 200.']);
  if (a.name && others.some(o => o.id !== a.id && o.name.trim().toLowerCase() === a.name.trim().toLowerCase() && o.species === a.species && o.coat === a.coat && o.sex === a.sex))
    e.push(['name', `${a.name.trim()} is already on the list with the same coat and sex.`]);
  return e;
}

// Fields a rescuer could bend to get more. Listed when the claim adds over a week to the 90-day forecast.
const CLAIMS = [
  ['sickness', a => a.health === 'sick_or_injured', { health: 'healthy' }],
  ['age', a => a.age_months > 84, { age_months: 24 }],
  ['having no photos', a => a.photos < 1, { photos: 3 }],
];
export function needsProof(model, a) {
  const d = x => careDays(survival(rates(model, x), allEdges(model), a.waited, 90)).mean[90], now = d(a);
  return CLAIMS.filter(([, applies, plain]) => applies(a) && now - d({ ...a, ...plain }) > 7).map(c => c[0]);
}

export function parseCSV(text) {
  const rows = []; let row = [], cell = '', q = false;
  text = text.replace(/^\ufeff/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(c => c.trim()));
}

export const CSV_COLS = ['name', 'species', 'age_months', 'days_waited', 'photos', 'cost_per_day', 'sex', 'fixed', 'breed', 'coat', 'size', 'fur', 'vaccinated', 'dewormed', 'health'];

const CHOICES = { sex: 'unknown', fixed: 'unknown', breed: 'mixed_or_local', coat: 'patterned', size: 'medium', fur: 'short', vaccinated: 'unknown', dewormed: 'unknown', health: 'healthy' };

export function animalsFromCSV(text, levels, newId) {
  const rows = parseCSV(text), good = [], bad = [];
  if (!rows.length) return { good, bad: ['The file is empty.'] };
  const head = rows[0].map(h => h.trim().toLowerCase());
  const missing = ['name', 'species', 'age_months', 'days_waited'].filter(c => !head.includes(c));
  if (missing.length) return { good, bad: [`Missing column: ${missing.join(', ')}. Download the template to see the layout.`] };
  rows.slice(1).forEach((r, i) => {
    const v = c => (r[head.indexOf(c)] ?? '').trim();
    const pick = (f, d) => { const x = v(f).toLowerCase(); return x === '' ? d : levels[f].includes(x) ? x : undefined; };
    const n = c => v(c) === '' ? NaN : Number(v(c));
    const species = v('species').toLowerCase();
    const a = { id: newId(), name: v('name').slice(0, 40), species, age_months: n('age_months'), waited: n('days_waited'), cost: v('cost_per_day') === '' ? (species === 'dog' ? 5 : 2.5) : n('cost_per_day'),
      photos: v('photos') === '' ? 1 : n('photos') };
    for (const [f, d] of Object.entries(CHOICES)) a[f] = pick(f, d);
    const err = checkAnimal(a, good).map(e => e[1]);
    for (const f of Object.keys(CHOICES)) if (a[f] === undefined) err.push(`${f} must be one of: ${levels[f].join(', ')}.`);
    if (good.length >= RULES.maxAnimals) err.push(`Only ${RULES.maxAnimals} animals fit on one list.`);
    err.length ? bad.push(`Row ${i + 2}: ${err.join(' ')}`) : good.push(a);
  });
  return { good, bad };
}

// Stops spreadsheet programs from running a cell as a formula.
export const csvCell = v => { let s = String(v ?? ''); if (/^[=+\-@\t]/.test(s) && isNaN(s)) s = "'" + s; return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
