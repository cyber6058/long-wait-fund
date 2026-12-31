import { outlook, place, wentHome, screenGift, checkAnimal, needsProof, animalsFromCSV, csvCell, CSV_COLS, PLAN_DAYS, RULES } from './fund.js';
import { portrait } from './portrait.js';
import { DEMO } from './demo.js';

/* ---------- small helpers ---------- */
const $ = s => document.querySelector(s);
// Text always goes in as text, never as HTML.
function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k in el && !k.startsWith('aria') && k !== 'list') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(9).filter(x => x != null && x !== false));
  return el;
}
const NS = 'http://www.w3.org/2000/svg';
function s(tag, props, ...kids) { const el = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(props || {})) if (v != null) el.setAttribute(k, v); el.append(...kids.flat().filter(x => x != null)); return el; }
const face = a => { const e = h('span', { class: 'face' }); e.innerHTML = portrait(a); return e; };  // built only from fixed shapes
const bareFace = a => face(a).firstChild;
const rm = x => 'RM ' + x.toLocaleString('en-MY', Number.isInteger(+x.toFixed(2)) ? { maximumFractionDigits: 0 } : { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const rm0 = x => 'RM ' + Math.ceil(x).toLocaleString('en-MY');
const day0 = () => { const d = new Date(); d.setHours(12, 0, 0, 0); return d; };
const dateIn = (n, o = { day: 'numeric', month: 'long' }) => { const d = day0(); d.setDate(d.getDate() + n); return d.toLocaleDateString('en-GB', o); };
const short = { day: 'numeric', month: 'short' };
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const age = m => m < 12 ? plural(Math.round(m), 'month') : plural(Math.floor(m / 12), 'year');
const uid = p => p + (crypto.randomUUID ? crypto.randomUUID().slice(0, 8) : Math.random().toString(36).slice(2, 10));
const kinds = R => { const d = R.animals.filter(a => a.species === 'dog').length, c = R.animals.length - d; return [d && plural(d, 'dog'), c && plural(c, 'cat')].filter(Boolean).join(' and ') || 'no animals'; };
let toastT; const toast = m => { $('#toast').textContent = m; clearTimeout(toastT); toastT = setTimeout(() => $('#toast').textContent = '', 6000); };
const LABEL = {
  species: { dog: 'Dog', cat: 'Cat' }, sex: { female: 'Female', male: 'Male', unknown: 'Not sure' }, fixed: { yes: 'Yes', no: 'No', unknown: 'Not sure' },
  breed: { mixed_or_local: 'Mixed or local', pit_type: 'Pit bull or bulldog type', retriever: 'Retriever', shepherd_herding: 'Shepherd or herding', small_toy: 'Small or toy', hound: 'Hound', husky_working: 'Husky or large working', other_purebred: 'Other pure breed' },
  coat: { black: 'Mostly black', white: 'Mostly white', brown_tan: 'Brown or tan', grey: 'Grey', orange: 'Orange or golden', patterned: 'Two or more colours' },
  size: { small: 'Small', medium: 'Medium', large: 'Large' }, fur: { short: 'Short', medium: 'Medium', long: 'Long' }, health: { healthy: 'Healthy', sick_or_injured: 'Sick or injured' },
  vaccinated: { yes: 'Yes', no: 'No', unknown: 'Not sure' }, dewormed: { yes: 'Yes', no: 'No', unknown: 'Not sure' },
};

/* ---------- state, kept in this browser only ---------- */
const KEY = 'long-wait-fund-2';
let M, X, st;
const fresh = () => ({ rescuers: structuredClone(DEMO), gifts: [], log: [], pot: { on: true, left: 500 }, payer: uid('d'), day: day0().toDateString(), pick: 'tepi' });
function load() {
  try {
    const v = JSON.parse(localStorage.getItem(KEY));
    if (!v || !Array.isArray(v.rescuers) || !v.pot) throw 0;
    const gone = Math.max(0, Math.round((day0() - new Date(v.day).setHours(12, 0, 0, 0)) / 864e5)) || 0;
    if (gone) { const mine = v.rescuers.find(r => r.mine); const f = fresh(); if (mine) { mine.animals.forEach(a => a.waited += gone); f.rescuers.push(mine); } return f; } // demo starts over each day
    return v;
  } catch { return fresh(); }
}
let warned; const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch { if (!warned) toast('This browser is not saving data, so your list will be gone when you close the page.'); warned = 1; } };
const res = id => st.rescuers.find(r => r.id === id);
const look = R => outlook(M, R, st.gifts);
const setRes = R => { st.rescuers = st.rescuers.map(r => r.id === R.id ? R : r); };
const matchFor = (amt, R) => st.pot.on && R.verified ? Math.min(amt, st.pot.left) : 0;
const soonest = () => st.rescuers.filter(r => r.animals.length).map(R => ({ R, o: look(R) })).sort((a, b) => (a.o.covered ?? 999) - (b.o.covered ?? 999));

/* ---------- the bowls: one row per animal, one bowl per day of food ---------- */
function bowls(R, o, extra = []) {
  const wide = Math.min(innerWidth, 1360) > 720, step = wide ? 2 : 5, days = PLAN_DAYS, cols = days / step;
  const nameW = wide ? 128 : 84, cw = wide ? 22 : 20, rh = 27, top = 40, W = nameW + cols * cw + 4;
  const rows = [...o.rows].sort((a, b) => b.days[days] - a.days[days]).slice(0, 16), H = top + rows.length * rh + 4;
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `Food for each animal over the next ${days} days. The same information is in the table below.` });
  const at = u => nameW + u / step * cw, plus = Object.fromEntries(extra.map(b => [b.animalId, b.days])), cov = o.covered ?? 999;
  for (let u = 0; u < days; u += wide ? 14 : 20) svg.append(s('text', { x: at(u) + 3, y: 13 }, dateIn(u, short)));
  rows.forEach((r, i) => {
    const y = top + i * rh + rh / 2, g = s('g', {}), f = svg.appendChild(s('g', { transform: `translate(0 ${y - 12}) scale(.24)` })); f.innerHTML = portrait(r.a);
    svg.append(s('text', { x: 30, y: y + 4.5, class: 'nm' }, r.a.name.length > (wide ? 13 : 7) ? r.a.name.slice(0, wide ? 12 : 6) + '…' : r.a.name));
    const paid = o.funded[r.a.id] || 0, now = plus[r.a.id] || 0;
    for (let c = 0; c < cols; c++) {
      const u = c * step, need = r.S[u], rad = Math.max(1.4, (cw / 2 - 1.6) * Math.sqrt(need));
      const kind = u + step / 2 <= cov ? 'cash' : u + step / 2 <= cov + paid ? 'gift' : u + step / 2 <= cov + paid + now ? 'new' : 'none';
      const p = { cx: at(u) + cw / 2, cy: y, r: kind === 'none' ? Math.max(1, rad - .7) : rad };
      const look = { cash: { fill: '#2447a8' }, gift: { fill: '#f3b72f', stroke: '#8a5c00', 'stroke-width': 1 }, new: { fill: '#f3b72f', stroke: '#8a5c00', 'stroke-width': 1, class: 'pop' }, none: { fill: '#fff', stroke: '#c8281e', 'stroke-width': 1.3 } }[kind];
      g.append(s('circle', { ...p, ...look }));
      const hit = s('rect', { x: at(u), y: y - rh / 2, width: cw, height: rh, fill: 'transparent' });
      const say = { cash: 'paid by the rescuer', gift: 'paid by a gift', new: 'paid by your gift', none: 'not paid yet' }[kind];
      tip(hit, `${r.a.name}, ${dateIn(u, short)}: ${say}. ${need > .5 ? 'Probably still here.' : 'May well have a home by then.'}`); g.append(hit);
    }
    svg.append(g);
  });
  if (cov < days) svg.append(s('line', { x1: at(cov), x2: at(cov), y1: 22, y2: H, stroke: '#c8281e', 'stroke-width': 2.5 }),
    s('text', { x: at(cov) + (cov > days * .7 ? -6 : 6), y: 32, class: 'flag', 'text-anchor': cov > days * .7 ? 'end' : 'start' }, `Money runs out ${dateIn(cov, short)}`));
  const dot = (f, k) => { const d = s('svg', { viewBox: '0 0 14 14' }, s('circle', { cx: 7, cy: 7, r: 5.5, fill: f, stroke: k, 'stroke-width': 1.3 })); return d; };
  return h('div', { class: 'bowls' }, svg, h('ul', { class: 'key' }, h('li', {}, dot('#2447a8', '#2447a8'), 'Paid by the rescuer'), h('li', {}, dot('#f3b72f', '#8a5c00'), 'Paid by gifts'), h('li', {}, dot('#fff', '#c8281e'), 'Not paid yet'),
    h('li', {}, `Each bowl is ${step} days. It shrinks as the animal is more likely to have found a home.`), o.rows.length > 16 && h('li', {}, `Showing the 16 longest waits of ${o.rows.length}.`)));
}
function tip(el, text) {
  el.addEventListener('pointermove', e => { const t = $('#tip'); t.textContent = text; t.hidden = false; t.style.left = Math.min(e.clientX + 14, innerWidth - 250) + 'px'; t.style.top = Math.min(e.clientY + 16, innerHeight - 70) + 'px'; });
  el.addEventListener('pointerleave', () => { $('#tip').hidden = true; });
}
const runLine = (R, o) => {
  if (o.covered === null) return `${R.name} can feed everyone for the next six months.`;
  if (!o.covered) return `${R.name} has no food money left today.`;
  return `${R.name} can feed ${kinds(R)} until ${dateIn(o.covered)}.`;
};
const range = o => !o.covered ? '' : o.early === o.late ? 'That date hardly changes, whoever finds a home.' : `Likely between ${dateIn(o.early ?? 180, short)} and ${o.late === null ? 'more than six months away' : dateIn(o.late, short)}, depending on who finds a home.`;

/* ---------- Give ---------- */
let form = { amt: 30, other: '', every: 'once', to: '' };
function give() {
  if (!res(st.pick) || !res(st.pick).animals.length) st.pick = soonest()[0]?.R.id;
  const list = soonest(), { R, o } = list.find(x => x.R.id === st.pick) || {};
  if (!R) return [h('h1', {}, 'No animals are waiting.'), h('p', { class: 'lead' }, 'Add some on the page for rescuers, or reset the demo on the PetFinder.my page.')];
  const amount = form.amt === 'other' ? Math.round(parseFloat(form.other) * 100) / 100 : form.amt, valid = amount >= 1 && amount <= 20000;
  const match = valid ? matchFor(amount, R) : 0, p = valid && o.covered !== null ? place(o, amount + match, form.to || null) : { blocks: [], pooled: 0 };
  const set = (k, v) => { form = { ...form, [k]: v }; draw(); };
  const radio = (name, v, label) => h('label', {}, h('input', { type: 'radio', name, value: v, checked: form[name] === v, onchange: () => set(name, v) }), h('span', {}, label));
  const full = o.goal > 0 ? Math.min(100, 100 * o.given / o.goal) : 100;
  const main = h('div', {},
    h('p', { class: 'big' }, runLine(R, o)), h('p', {}, range(o)),
    o.goal > 0 ? [h('div', { class: 'bar', role: 'img', 'aria-label': `${rm(o.given)} given of ${rm0(o.goal)}` }, h('i', { style: `width:${full}%` }), h('i', { style: `width:${Math.min(100 - full, 100 * (valid ? amount + match : 0) / o.goal)}%` })),
      h('p', {}, h('b', {}, rm(o.given)), ` given of ${rm0(o.goal)} needed to feed everyone until ${dateIn(PLAN_DAYS)}.`)] : h('p', {}, `Their own money already covers the next ${PLAN_DAYS} days.`),
    bowls(R, o, p.blocks), listTable(o));
  const off = o.covered === null || !valid;
  const side = h('form', { class: 'gift', onsubmit: e => { e.preventDefault(); if (!off) checkout(R, amount, match); } },
    h('h2', {}, 'Fill some bowls'),
    h('fieldset', {}, h('legend', {}, 'Amount in ringgit'), h('div', { class: 'pick' }, [10, 30, 60].map(v => radio('amt', v, String(v))), radio('amt', 'other', 'Other')),
      form.amt === 'other' && h('div', {}, h('label', { htmlFor: 'other', style: 'display:block;margin-top:.6rem' }, 'Your amount'), h('input', { id: 'other', type: 'number', min: 1, max: 20000, step: '.01', inputMode: 'decimal', value: form.other, 'aria-invalid': form.other !== '' && !valid, oninput: e => { form.other = e.target.value; redrawKeep('other'); } }),
        form.other !== '' && !valid && h('p', { class: 'err' }, 'Enter an amount from RM 1 to RM 20,000.'))),
    h('fieldset', {}, h('legend', {}, 'How often'), h('div', { class: 'pick two' }, radio('every', 'once', 'Once'), radio('every', 'monthly', 'Every month'))),
    h('div', { style: 'margin-bottom:1rem' }, h('label', { htmlFor: 'to' }, 'Who first'), h('select', { id: 'to', onchange: e => set('to', e.target.value) }, h('option', { value: '' }, 'Longest wait first'), o.rows.map(r => h('option', { value: r.a.id, selected: form.to === r.a.id }, r.a.name)))),
    p.blocks.length > 0 && [h('h3', {}, match ? `${rm(amount)} from you and ${rm(match)} matched pays for` : `${rm(amount)} pays for`),
      h('ul', { class: 'fed' }, p.blocks.slice(0, 4).map(b => { const r = o.rows.find(r => r.a.id === b.animalId), from = o.covered + (o.funded[b.animalId] || 0); return h('li', {}, bareFace(r.a), h('span', {}, h('b', {}, r.a.name), `, ${plural(b.days, 'day')} of food from ${dateIn(from, short)}`)); }),
        p.blocks.length > 4 && h('li', {}, `and ${plural(p.blocks.length - 4, 'more animal')}`))],
    valid && !p.blocks.length && o.covered !== null && h('p', {}, 'This is less than one day of food. It joins the pool until there is enough for a full day.'),
    h('button', { class: 'wide', disabled: off }, valid ? `Give ${rm(amount)}${form.every === 'monthly' ? ' a month' : ''}` : 'Give'),
    h('p', { class: 'small', style: 'margin:.7rem 0 0' }, o.covered === null ? 'This rescuer is covered. Choose another one above.' : match ? 'Matched by Mangkuk Penuh, a made-up sponsor.' : R.verified ? '' : 'This rescuer is not verified yet, so the sponsor does not match gifts here.'));
  return [
    h('h1', {}, 'Some animals wait longer. Keep their bowls full.'),
    h('p', { class: 'lead' }, 'We forecast how long each rescued animal will wait for a home, and from that the day its rescuer runs out of food money. Your gift feeds the ones still waiting after that day.'),
    h('div', { class: 'tabs', role: 'group', 'aria-label': 'Choose a rescuer' }, list.map(x => h('button', { class: 'tab', 'aria-pressed': String(x.R.id === R.id), onclick: () => { st.pick = x.R.id; form.to = ''; save(); draw(); } }, h('b', {}, x.R.name), h('span', {}, x.o.covered === null ? 'Covered for six months' : x.o.covered ? `Food money until ${dateIn(x.o.covered, short)}` : 'No food money today')))),
    h('div', { class: 'ware split' }, main, side),
    h('section', {}, h('h2', {}, 'What happens to your gift'), h('div', { class: 'steps' },
      h('div', {}, h('h3', {}, 'It starts where the money ends'), h('p', {}, "The rescuer's own money comes first. Gifts pay for the days after it runs out, five days at a time, to whoever has the longest unpaid wait.")),
      h('div', {}, h('h3', {}, 'It moves on when they go home'), h('p', {}, 'If your animal is adopted before its food is used, the rest feeds the next longest wait. You see the move on your receipt.')),
      h('div', {}, h('h3', {}, 'It goes to a verified rescuer'), h('p', {}, 'In a live version the payment company would hold the gift and pay the rescuer each week. Here that step is simulated.')))),
    h('section', {}, h('h2', {}, `Waiting with ${R.name}`), h('ul', { class: 'animals' }, [...R.animals].sort((a, b) => b.waited - a.waited).map(a => h('li', {}, bareFace(a), h('p', {}, h('b', {}, a.name), `, ${age(a.age_months)}`, h('br'), `Waiting ${plural(Math.floor(a.waited), 'day')}`, a.note && [h('br'), a.note]))))),
  ];
}
function listTable(o) {
  return h('details', { style: 'margin-top:1rem' }, h('summary', {}, 'Show this as a table'), h('div', { class: 'scroll' }, h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Animal'), h('th', { class: 'n' }, 'Days here'), h('th', { class: 'n' }, `Food days expected in the next ${PLAN_DAYS}`), h('th', { class: 'n' }, 'Days paid by gifts'))),
    h('tbody', {}, [...o.rows].sort((a, b) => b.days[PLAN_DAYS] - a.days[PLAN_DAYS]).map(r => h('tr', {}, h('td', {}, r.a.name), h('td', { class: 'n' }, Math.floor(r.a.waited)), h('td', { class: 'n' }, Math.round(r.days[PLAN_DAYS])), h('td', { class: 'n' }, o.funded[r.a.id] || 0)))))));
}
function redrawKeep(id) { const el = document.getElementById(id), v = el.value; draw(); const n = document.getElementById(id); n.focus(); if (n.value !== v) n.value = v; }

let paying = false;
function checkout(R, amount, match) {
  const d = $('#dlg'); let tipOn = false, how = 'Online banking'; const fee = () => tipOn ? Math.round(amount * 5) / 100 : 0;
  const paint = () => { d.replaceChildren(h('form', { onsubmit: e => { e.preventDefault(); pay(); } }, h('h2', { id: 'dlg-title' }, 'Check your gift'),
    h('dl', { class: 'sum' }, h('dt', {}, `To ${R.name}${form.every === 'monthly' ? ', every month' : ''}`), h('dd', {}, rm(amount)), match > 0 && [h('dt', {}, 'Added by the sponsor'), h('dd', {}, rm(match))], tipOn && [h('dt', {}, 'To run PetFinder.my'), h('dd', {}, rm(fee()))], h('dt', {}, h('b', {}, 'You pay')), h('dd', {}, rm(amount + fee()))),
    h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: tipOn, onchange: e => { tipOn = e.target.checked; paint(); } }), `Add 5% to help run PetFinder.my (${rm(Math.round(amount * 5) / 100)})`),
    h('fieldset', {}, h('legend', {}, 'Pay with'), h('div', { class: 'pick', style: 'grid-template-columns:repeat(3,1fr)' }, ['Online banking', 'Card', 'E-wallet'].map(v => h('label', {}, h('input', { type: 'radio', name: 'how', checked: how === v, onchange: () => { how = v; } }), h('span', {}, v))))),
    h('p', { class: 'small' }, 'Simulated payment. No card or bank details are asked for and no money moves.'),
    h('div', { class: 'row' }, h('button', {}, 'Simulate payment'), h('button', { type: 'button', class: 'quiet', onclick: () => d.close() }, 'Go back')))); };
  const pay = () => { if (paying) return; paying = true; try { receipt(R.id, addGift(R.id, { amount, tip: fee(), every: form.every, only: form.to, how })); } finally { paying = false; } };
  paint(); d.showModal();
}
function addGift(rid, { amount, tip = 0, every = 'once', only = '', how = 'Online banking', payer = st.payer, t = Date.now() }) {
  const R = res(rid), match = matchFor(amount, R), g = { id: uid('G-'), t, rescuerId: rid, amount, match, tip, every, how, payer, only, blocks: [], pooled: 0, status: 'held', why: [], moves: [] };
  g.why = screenGift(g, st.gifts, R, t);
  if (!g.why.length) settle(g);
  else g.match = 0; // the sponsor's money is not reserved for a gift under review
  st.gifts.push(g); save(); return g;
}
function settle(g) { const R = res(g.rescuerId); g.match = matchFor(g.amount, R); st.pot.left = Math.round((st.pot.left - g.match) * 100) / 100; Object.assign(g, place(look(R), g.amount + g.match, g.only || null), { status: 'placed' }); }
function receipt(rid, g) {
  const R = res(rid), d = $('#dlg'), name = id => R.animals.find(a => a.id === id), held = g.status === 'held';
  d.replaceChildren(h('h2', { id: 'dlg-title' }, held ? 'Your gift is on hold for a check' : 'Thank you. The bowls are filled.'),
    held ? h('div', {}, h('p', {}, 'No food has been paid for yet. PetFinder.my looks at gifts like this one before they go through:'), h('ul', {}, g.why.map(w => h('li', {}, w)))) :
      h('div', {}, h('ul', { class: 'fed' }, g.blocks.map(b => h('li', {}, bareFace(name(b.animalId)), h('span', {}, h('b', {}, name(b.animalId).name), `, ${plural(b.days, 'day')} of food (${rm(b.days * b.cost)})`)))),
        g.pooled > 0 && h('p', {}, `${rm(g.pooled)} waits in the pool until it makes a full day.`), h('p', {}, 'If one of them goes home first, the unused days move to the next longest wait.')),
    h('p', { class: 'small' }, `Simulated receipt ${g.id}. ${rm(g.amount + g.tip)} by ${g.how.toLowerCase()}.`),
    h('button', { onclick: () => { d.close(); draw(); } }, 'Done'));
  if (!d.open) d.showModal();
}

/* ---------- For rescuers ---------- */
const blank = () => ({ name: '', species: 'dog', age: '', unit: 'years', sex: 'unknown', fixed: 'unknown', breed: 'mixed_or_local', coat: 'patterned', size: 'medium', fur: 'short', vaccinated: 'unknown', dewormed: 'unknown', health: 'healthy', photos: '', waited: '', cost: 5 });
let draft = blank(), draftErr = {}, csvBad = [], editing = null;
const mine = () => st.rescuers.find(r => r.mine) || { id: 'mine', mine: true, name: 'My rescue', place: '', verified: false, cash: 0, usual: '', gone90: '', animals: [] };
const saveMine = R => { st.rescuers = R.animals.length || st.rescuers.some(r => r.mine) ? [...st.rescuers.filter(r => !r.mine), R] : [...st.rescuers, R]; save(); };
function rescuer() {
  const R = mine(), o = R.animals.length ? look(R) : null;
  const field = (id, label, input) => h('div', {}, h('label', { htmlFor: id }, label), input, draftErr[id.slice(2)] && h('p', { class: 'err', id: id + '-e' }, draftErr[id.slice(2)]));
  const sel = f => field('f-' + f, { species: 'Species', sex: 'Sex', fixed: 'Neutered or spayed', breed: 'Breed', coat: 'Coat', size: 'Size when grown', fur: 'Fur', vaccinated: 'Vaccinated', dewormed: 'Dewormed', health: 'Health' }[f],
    h('select', { id: 'f-' + f, onchange: e => { draft[f] = e.target.value; if (f === 'species') { draft.cost = draft.species === 'dog' ? 5 : 2.5; if (draft.species === 'cat' && !['mixed_or_local', 'other_purebred'].includes(draft.breed)) draft.breed = 'mixed_or_local'; draw(); } } },
      M.levels[f].filter(v => f !== 'breed' || draft.species === 'dog' || ['mixed_or_local', 'other_purebred'].includes(v)).map(v => h('option', { value: v, selected: draft[f] === v }, LABEL[f][v]))));
  const num = (f, more = {}) => h('input', { id: 'f-' + f, type: 'number', step: 'any', min: 0, value: draft[f], 'aria-invalid': !!draftErr[f], oninput: e => { draft[f] = e.target.value; }, ...more });
  const add = e => {
    e.preventDefault(); const n = v => v === '' ? NaN : Number(v);
    const a = { ...draft, id: editing || uid('a'), name: draft.name.trim().slice(0, 40), age_months: n(draft.age) * (draft.unit === 'years' ? 12 : 1), waited: n(draft.waited), photos: n(draft.photos), cost: n(draft.cost) }; delete a.age; delete a.unit;
    draftErr = Object.fromEntries(checkAnimal(a, R.animals).reverse());
    if (!editing && R.animals.length >= RULES.maxAnimals) draftErr.name = `Only ${RULES.maxAnimals} animals fit on one list.`;
    if (Object.keys(draftErr).length) { draw(); $('main [aria-invalid=true]')?.focus(); return; }
    R.animals = editing ? R.animals.map(x => x.id === editing ? a : x) : [...R.animals, a]; toast(`${a.name} ${editing ? 'updated' : 'added'}.`); saveMine(R); draft = blank(); editing = null; draw(); $('#f-name').focus();
  };
  const top = (id, label, k, ph) => h('div', {}, h('label', { htmlFor: id }, label), h('input', { id, type: 'number', min: 0, step: 'any', value: R[k], placeholder: ph, onchange: e => { const v = e.target.value; const x = Number(v); if (v !== '' && !(x >= 0 && x < 1e7)) { toast('Enter 0 or more.'); e.target.value = R[k]; return; } R[k] = v === '' ? (k === 'cash' ? 0 : '') : x; saveMine(R); draw(); } }));
  const file = h('input', { type: 'file', accept: '.csv,text/csv', hidden: true, onchange: async e => {
    const f = e.target.files[0]; if (!f) return; if (f.size > 1e6) { csvBad = ['The file is over 1 MB. Split it into smaller lists.']; return draw(); }
    const r = animalsFromCSV(await f.text(), M.levels, () => uid('a')), room = RULES.maxAnimals; csvBad = r.bad; if (r.good.length) { R.animals = r.good.slice(0, room); st.gifts = st.gifts.filter(g => g.rescuerId !== 'mine'); saveMine(R); toast(`${plural(r.good.length, 'animal')} loaded. ${r.bad.length ? plural(r.bad.length, 'row') + ' skipped.' : ''}`); } draw();
  } });
  const ask = o && o.goal > 0 ? `${runLine(R, o)} ${o.left > 0 ? `${rm0(o.left)} more feeds everyone until ${dateIn(PLAN_DAYS)}.` : `Gifts already cover everyone until ${dateIn(PLAN_DAYS)}.`} ${o.rows.length ? `${[...R.animals].sort((a, b) => b.waited - a.waited)[0].name} has waited longest, ${Math.floor(Math.max(...R.animals.map(a => a.waited)))} days so far.` : ''}`.trim() : '';
  return [h('h1', {}, 'Know the day your food money runs out.'), h('p', { class: 'lead' }, 'List the animals in your care. The forecast works out who is likely to find a home and when, adds up the food, and gives you a dated goal to share.'),
    h('div', { class: 'pair' },
      h('div', { class: 'ware' }, h('h2', {}, editing ? 'Change this animal' : 'Add an animal'), h('form', { onsubmit: add, noValidate: true }, h('div', { class: 'form' },
        field('f-name', 'Name', h('input', { id: 'f-name', type: 'text', maxLength: 40, value: draft.name, autocomplete: 'off', 'aria-invalid': !!draftErr.name, oninput: e => { draft.name = e.target.value; } })), sel('species'),
        field('f-age', 'Age', h('div', { class: 'dual' }, num('age'), h('select', { 'aria-label': 'Age unit', onchange: e => { draft.unit = e.target.value; } }, ['years', 'months'].map(v => h('option', { value: v, selected: draft.unit === v }, v))))),
        field('f-waited', 'Days in your care', num('waited')), field('f-photos', 'Photos in the listing', num('photos')), field('f-cost', 'Food per day (RM)', num('cost')), sel('sex'), sel('breed'), sel('coat'), sel('size'), sel('fur'), sel('fixed'), sel('vaccinated'), sel('dewormed'), sel('health')),
        h('div', { class: 'row' }, h('button', {}, editing ? 'Save changes' : 'Add animal'), editing && h('button', { type: 'button', class: 'quiet', onclick: () => { editing = null; draft = blank(); draftErr = {}; draw(); } }, 'Cancel'))),
        h('div', { class: 'row', style: 'margin-top:1.4rem' }, h('button', { class: 'quiet', onclick: () => file.click() }, 'Load a CSV'), file, h('button', { class: 'text', onclick: () => download('animals-template.csv', CSV_COLS.join(',') + '\nBruno,dog,84,212,3,5,male,yes,mixed_or_local,brown_tan,large,short,yes,yes,healthy\nKelabu,cat,90,131,2,2.5,female,yes,mixed_or_local,grey,small,short,yes,yes,healthy\n') }, 'Download the template'),
          h('button', { class: 'text', onclick: () => { const d = structuredClone(DEMO[1]); st.gifts = st.gifts.filter(g => g.rescuerId !== 'mine'); saveMine({ ...R, cash: 400, usual: 16, gone90: 12, animals: d.animals.map(a => ({ ...a, id: uid('a') })) }); csvBad = []; toast('Example list loaded. Change anything you like.'); draw(); } }, 'Try an example list')),
        csvBad.length > 0 && h('ul', { class: 'bad' }, csvBad.slice(0, 8).map(b => h('li', {}, b)), csvBad.length > 8 && h('li', {}, `and ${csvBad.length - 8} more rows`)),
        h('p', { class: 'small', style: 'margin-top:.8rem' }, 'The list stays in this browser. Nothing is uploaded.')),
      h('div', { class: 'ware' }, h('h2', {}, 'Your money and your pace'), h('div', { class: 'form' }, h('div', {}, h('label', { htmlFor: 'r-name' }, 'Name donors see'), h('input', { id: 'r-name', type: 'text', maxLength: 40, value: R.name, onchange: e => { R.name = e.target.value.trim() || 'My rescue'; saveMine(R); draw(); } })), top('r-cash', 'Food money in hand (RM)', 'cash'), top('r-usual', 'Animals you usually care for', 'usual', 'optional'), top('r-gone', 'Left your care in the last 90 days', 'gone90', 'optional')),
        !o ? h('p', {}, 'Add an animal to see the forecast.') : [h('p', { class: 'big' }, runLine(R, o)), h('p', {}, range(o)),
          h('p', {}, `Expected food bill to ${dateIn(PLAN_DAYS)}: `, h('b', {}, rm0(o.mean[PLAN_DAYS])), `. If nobody left it would be ${rm0(o.burn * PLAN_DAYS)}.`),
          h('p', { class: 'small' }, o.known ? `Your own numbers changed the forecast: animals leave you ${Math.abs(o.speed - 1) < .05 ? 'at about the same pace as' : o.speed < 1 ? `${Math.round(100 - o.speed * 100)}% slower than` : `${Math.round(o.speed * 100 - 100)}% faster than`} the average rescuer with animals like yours.` : 'Fill in the last two boxes if you can. Rescuers differ a lot, and these adjust the forecast to your own pace.'),
          h('h3', {}, 'Message to share'), h('p', { id: 'ask' }, ask || `Your money covers the next ${PLAN_DAYS} days, so there is nothing to ask for today.`),
          h('div', { class: 'row' }, h('button', { disabled: !ask, onclick: async () => { try { await navigator.clipboard.writeText(ask); toast('Message copied.'); } catch { getSelection().selectAllChildren($('#ask')); toast('Copying is blocked here. The text is selected, press Ctrl+C.'); } } }, 'Copy message'), h('button', { class: 'quiet', onclick: () => { st.pick = 'mine'; save(); location.hash = 'give'; } }, 'See your donor page'))])),
    o && h('section', { class: 'ware' }, h('h2', {}, plural(R.animals.length, 'animal')), bowls(R, o), h('div', { class: 'scroll', style: 'margin-top:1.2rem' }, h('table', { class: 'wide' }, h('thead', {}, h('tr', {}, ['Animal', 'Age', 'Days here', 'Chance still here in 30 days', 'In 60 days', 'Food days in the next 60', ''].map((t, i) => h('th', { class: i > 0 && i < 6 ? 'n' : '' }, t)))),
      h('tbody', {}, [...o.rows].sort((a, b) => b.days[60] - a.days[60]).map(r => h('tr', {}, h('td', {}, face(r.a), r.a.name, (w => w.length > 0 && h('div', { class: 'small' }, `Proof needed: ${w.join(' and ')} adds over a week.`))(needsProof(M, r.a))), h('td', { class: 'n' }, age(r.a.age_months)), h('td', { class: 'n' }, Math.floor(r.a.waited)), h('td', { class: 'n' }, pct(r.S[30])), h('td', { class: 'n' }, pct(r.S[60])), h('td', { class: 'n' }, Math.round(r.days[60])),
        h('td', { class: 'n' }, h('button', { class: 'text', 'aria-label': `Edit ${r.a.name}`, onclick: () => { const m = r.a.age_months; draft = { ...r.a, age: m >= 12 && m % 12 === 0 ? m / 12 : m, unit: m >= 12 && m % 12 === 0 ? 'years' : 'months' }; editing = r.a.id; draftErr = {}; draw(); $('#f-name').focus(); } }, 'Edit'), ' ', h('button', { class: 'text', 'aria-label': `${r.a.name} went home`, onclick: () => goHome(R.id, r.a.id) }, 'Went home')))))))),
  ];
}
const pct = x => x > .995 ? 'over 99%' : Math.round(x * 100) + '%';
function download(name, text) { const a = h('a', { href: URL.createObjectURL(new Blob(['\ufeff' + text], { type: 'text/csv' })), download: name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); }
function goHome(rid, aid) {
  const R = res(rid), a = R.animals.find(x => x.id === aid), r = wentHome(M, R, st.gifts, aid); setRes(r.rescuer); st.gifts = r.gifts;
  const to = r.moved.map(b => `${r.rescuer.animals.find(x => x.id === b.animalId).name} (${plural(b.days, 'day')})`).join(', ');
  const line = r.freed ? `${a.name} went home. ${rm(r.freed)} of unused food ${to ? `now feeds ${to}` : 'is in the pool'}.` : `${a.name} went home. No gift money was waiting on ${a.name}.`;
  st.log.unshift({ t: Date.now(), line }); st.log = st.log.slice(0, 30); save(); toast(line); draw();
}

/* ---------- For PetFinder.my ---------- */
function desk() {
  const list = soonest(), held = st.gifts.filter(g => g.status === 'held'), placed = st.gifts.filter(g => g.status === 'placed'), sum = (a, f) => a.reduce((x, g) => x + f(g), 0);
  const act = (g, ok) => { if (ok) settle(g); else g.status = 'returned'; save(); toast(ok ? 'Gift released and food paid.' : 'Gift sent back to the donor (simulated).'); draw(); };
  const R = res(st.pick)?.animals.length ? res(st.pick) : list[0]?.R;
  return [h('h1', {}, 'Who runs out first.'), h('p', { class: 'lead' }, 'For the PetFinder.my team: every rescuer in order of the day their food money ends, gifts that need a look, and what happens when an animal goes home.'),
    h('section', { class: 'ware' }, h('div', { class: 'scroll' }, h('table', { class: 'wide' }, h('thead', {}, h('tr', {}, ['Rescuer', 'In care', 'Money lasts until', 'Likely range', `Goal to ${dateIn(PLAN_DAYS, short)}`, 'Given', 'Still needed'].map((t, i) => h('th', { class: i === 1 || i > 3 ? 'n' : '' }, t)))),
      h('tbody', {}, list.map(({ R, o }) => h('tr', {}, h('td', {}, R.name, !R.verified && h('div', { class: 'small' }, 'Not verified')), h('td', { class: 'n' }, R.animals.length), h('td', {}, o.covered === null ? 'Over six months' : dateIn(o.covered, short)), h('td', {}, o.covered === null ? '' : `${dateIn(o.early ?? 180, short)} to ${o.late === null ? 'over six months' : dateIn(o.late, short)}`), h('td', { class: 'n' }, rm0(o.goal)), h('td', { class: 'n' }, rm(o.given)), h('td', { class: 'n' }, rm0(o.left)))))))),
    h('div', { class: 'pair', style: 'margin-top:2rem' },
      h('section', { class: 'ware', style: 'margin:0' }, h('h2', {}, 'An animal goes home'), h('p', {}, 'Mark it here and its unused food moves to the next longest wait at once.'), R && h('form', { onsubmit: e => { e.preventDefault(); goHome(R.id, $('#who').value); } }, h('div', { class: 'form' }, h('div', {}, h('label', { htmlFor: 'whose' }, 'Rescuer'), h('select', { id: 'whose', onchange: e => { st.pick = e.target.value; save(); draw(); } }, list.map(x => h('option', { value: x.R.id, selected: x.R.id === R.id }, x.R.name)))),
        h('div', {}, h('label', { htmlFor: 'who' }, 'Animal'), h('select', { id: 'who' }, (f => [...R.animals].sort((a, b) => (f[b.id] || 0) - (f[a.id] || 0)).map(a => h('option', { value: a.id }, a.name + (f[a.id] ? ` (${plural(f[a.id], 'gift day')})` : ''))))(look(R).funded)))), h('button', {}, 'Mark as went home')),
        st.log.length > 0 && h('ul', {}, st.log.slice(0, 5).map(l => h('li', {}, l.line)))),
      h('section', { class: 'ware', style: 'margin:0' }, h('h2', {}, 'Sponsor match'), h('p', {}, `Mangkuk Penuh, a made-up sponsor, doubles gifts to verified rescuers. ${rm(st.pot.left)} is left.`), h('div', { class: 'row' }, h('button', { class: 'quiet', onclick: () => { st.pot.on = !st.pot.on; save(); draw(); } }, st.pot.on ? 'Pause matching' : 'Resume matching'), h('button', { class: 'quiet', onclick: () => { st.pot.left += 500; save(); draw(); } }, 'Add RM 500')),
        h('h3', { style: 'margin-top:1.4rem' }, 'Totals so far (simulated)'), h('dl', { class: 'sum' }, h('dt', {}, 'From donors'), h('dd', {}, rm(sum(placed, g => g.amount))), h('dt', {}, 'From the sponsor'), h('dd', {}, rm(sum(placed, g => g.match))), h('dt', {}, 'To run PetFinder.my'), h('dd', {}, rm(sum(placed, g => g.tip))), h('dt', {}, 'Monthly gifts'), h('dd', {}, placed.filter(g => g.every === 'monthly').length)))),
    h('section', { class: 'ware' }, h('h2', {}, held.length ? `${plural(held.length, 'gift')} on hold` : 'No gifts on hold'), h('p', {}, 'Gifts are held before any food is paid when they look like card testing, come in bursts, are unusually large, or go to a rescuer nobody has verified.'),
      held.length > 0 && h('div', { class: 'scroll' }, h('table', { class: 'wide' }, h('tbody', {}, held.slice(-12).reverse().map(g => h('tr', {}, h('td', {}, rm(g.amount)), h('td', {}, res(g.rescuerId)?.name), h('td', { class: 'hold' }, g.why.join('. ')), h('td', { class: 'n' }, h('button', { class: 'text', onclick: () => act(g, true) }, 'Release'), ' ', h('button', { class: 'text', onclick: () => act(g, false) }, 'Send back'))))))),
      h('div', { class: 'row', style: 'margin-top:1rem' }, h('button', { class: 'quiet', onclick: attack }, 'Try a bot attack'), h('button', { class: 'text', onclick: () => download('gifts.csv', ['id,time,rescuer,amount,match,tip,status,reason,food'].concat(st.gifts.map(g => [g.id, new Date(g.t).toISOString(), res(g.rescuerId)?.name, g.amount, g.match, g.tip, g.status, g.why.join('; '), g.blocks.map(b => `${b.animalId}:${b.days}`).join(' ')].map(csvCell).join(','))).join('\n')) }, 'Download the gift log'), h('button', { class: 'text', onclick: () => { const m = st.rescuers.find(r => r.mine); st = fresh(); if (m) st.rescuers.push(m); save(); toast('Demo reset. Your own list was kept.'); draw(); } }, 'Reset the demo'))),
  ];
}
function attack() {
  const n0 = st.gifts.length; for (let i = 0; i < 20; i++) addGift('tepi', { amount: 1 + i % 3, payer: 'bot' + i });
  const n = st.gifts.slice(n0); toast(`20 small gifts in one second from 20 devices: ${n.filter(g => g.status === 'held').length} held, ${n.filter(g => g.status === 'placed').length} got through before the pattern showed.`); draw();
}

/* ---------- How well it works ---------- */
let cost = { users: 1000, rate: .8, gift: 30 };
function proof() {
  const T = 'boosted trees', names = { 'everyone stays': 'Assume everyone stays', 'average curve': 'Average waiting curve', 'species and age table': 'Table by species and age', linear: 'Linear model', [T]: 'This site (trees)' };
  const table = (heads, cells) => h('div', { class: 'scroll' }, h('table', {}, h('thead', {}, h('tr', {}, heads.map((t, i) => h('th', { class: i ? 'n' : '' }, t)))), h('tbody', {}, Object.keys(names).map(m => h('tr', { class: m === T ? 'on' : '' }, h('td', {}, names[m]), cells(m).map(c => h('td', { class: 'n' }, c)))))));
  const D = (k, m) => X.dates.find(b => b.rescuers === k && b.method === m)['runout_within_7d_%'], P = X.pace.table.find(r => r.method === T), whole = x => Math.round(x) + '%';
  const out = h('div', {}); const calc = () => { const gifts = cost.users * cost.rate / 100, raised = gifts * cost.gift, fee = gifts * 1.25; out.replaceChildren(h('dl', { class: 'sum' }, h('dt', {}, 'Raised a month'), h('dd', {}, rm(raised)), h('dt', {}, 'Payment company fees'), h('dd', {}, rm(fee)), h('dt', {}, 'Hosting these static files'), h('dd', {}, 'RM 0'), h('dt', {}, 'Running the model'), h('dd', {}, 'RM 0'), h('dt', {}, h('b', {}, 'Reaches the animals')), h('dd', {}, rm(Math.max(0, raised - fee))))); };
  const inp = (k, label, max, step) => h('div', {}, h('label', { htmlFor: 'c-' + k }, label), h('input', { id: 'c-' + k, type: 'number', min: 0, max, step, value: cost[k], oninput: e => { cost[k] = Math.min(max, Math.max(0, +e.target.value || 0)); calc(); } })); calc();
  return [h('h1', {}, `Tested on ${X.pf_rescuers} real rescuers it had never seen.`),
    h('p', { class: 'lead' }, `The model learned from ${X.meta.listings.toLocaleString('en')} past PetFinder.my listings. No rescuer was ever in both the learning and the testing group.`),
    h('div', { class: 'pair' },
      h('section', { class: 'ware', style: 'margin:0' }, h('h2', {}, 'Is the food bill right?'), h('p', {}, 'Forecast against actual cost of the first 90 days, for rescuers with five or more listings.'), table(['Method', 'Bill off by'], m => [whole(X.pf_bills.find(b => b.method === m)['bill error, %'])]),
        h('p', { style: 'margin-top:1rem' }, `When a rescuer also tells us how many animals left in 90 days, the error ${X.pace.ci[1] < 0 ? 'falls' : 'went'} from ${whole(P['bill error without track record, %'])} to ${whole(P['with track record, %'])} in our test on ${X.pace.rescuers} rescuers with ten or more listings.${X.pace.ci[1] < 0 ? '' : ' That gain is small enough to be chance.'}`)),
      h('section', { class: 'ware', style: 'margin:0' }, h('h2', {}, 'Is the date right?'), h('p', {}, `PetFinder.my’s old data has no calendar, so we used ${X.meta.stays.toLocaleString('en')} stays at Austin’s city shelter, trained on early years and tested on July 2022 to May 2025. Share of run-out dates within 7 days:`), table(['Method', 'Mixed animals', 'All one kind'], m => [whole(D('mixed', m)), whole(D('specialist', m))]),
        h('p', { style: 'margin-top:1rem' }, 'With a mixed group, a simple average does as well as our model. The model helps when a rescuer’s animals are alike, such as a home for senior dogs.'))),
    h('div', { class: 'pair', style: 'margin-top:2rem' },
      h('section', { class: 'ware', style: 'margin:0' }, h('h2', {}, 'When it says 60%, is it 60%?'), relChart(), h('p', { class: 'small' }, 'Each dot is a tenth of the PetFinder.my listings. On the grey line, the forecast is exactly right.')),
      h('section', { class: 'ware', style: 'margin:0' }, h('h2', {}, 'Who is still waiting after 60 days?'), h('p', {}, 'If you can sponsor one animal in five, how many of your picks are still there two months later? (Austin test years)'), whoChart(), h('p', { class: 'small' }, 'Picking whoever has waited longest already works well. The model’s edge is with recent arrivals, where days waited says little yet.'))),
    h('section', { class: 'ware' }, h('h2', {}, 'What it costs to run'), h('p', {}, `The model is a ${X.meta.model_kb} KB file that runs on the visitor’s device, so ten times the visitors cost the same. Change the assumptions:`), h('div', { class: 'pair' }, h('div', { class: 'form' }, inp('users', 'Visitors a month', 1e7, 100), inp('rate', 'Visitors who give (%)', 100, .1), inp('gift', 'Average gift (RM)', 10000, 5)), out), h('p', { class: 'small' }, 'These are estimates, not results. Large nonprofits in M+R Benchmarks 2026 saw 1.6% of visitors give; we start at half that. The fee is RM 1.25 per bank transfer.')),
    h('section', {}, h('h2', {}, 'What it cannot do'), h('ul', {}, h('li', {}, 'The listings are several years old and stop at 90 days. Longer waits follow the pattern of Austin’s shelter.'), h('li', {}, 'It cannot tell you when one particular animal will leave. The typical miss for a single animal is about four weeks.'), h('li', {}, 'It covers the animals on your list today, not the ones who arrive next week.'), h('li', {}, 'We have not tested whether a dated goal raises more than a plain donate button. That needs real donors.')))];
}
function relChart() {
  const W = 420, H = 300, L = 44, B = 40, x = v => L + v * (W - L - 12), y = v => H - B - v * (H - B - 10), P = X.reliability, svg = s('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Forecast chance against the real share still waiting: ' + P.map(p => `${Math.round(p.forecast * 100)}% forecast, ${Math.round(p.actual * 100)}% real`).join('; ') });
  for (const t of [0, .25, .5, .75, 1]) svg.append(s('line', { x1: x(0), x2: x(1), y1: y(t), y2: y(t), stroke: '#dfe6ef' }), s('text', { x: L - 6, y: y(t) + 4, 'text-anchor': 'end' }, t * 100 + '%'), s('text', { x: x(t), y: H - B + 18, 'text-anchor': 'middle' }, t * 100 + '%'));
  svg.append(s('line', { x1: x(0), y1: y(0), x2: x(1), y2: y(1), stroke: '#8a94a6', 'stroke-width': 1.5 }), s('text', { x: x(.5), y: H - 4, 'text-anchor': 'middle' }, 'Forecast chance of waiting over 30 days'), s('text', { x: L + 4, y: y(1) + 14 }, 'Share that really did'),
    s('polyline', { points: P.map(p => `${x(p.forecast)},${y(p.actual)}`).join(' '), fill: 'none', stroke: '#2447a8', 'stroke-width': 2 }));
  for (const p of P) { const c = s('circle', { cx: x(p.forecast), cy: y(p.actual), r: 5, fill: '#2447a8', stroke: '#fff', 'stroke-width': 2 }), hit = s('circle', { cx: x(p.forecast), cy: y(p.actual), r: 14, fill: 'transparent' }); tip(hit, `Forecast ${pct(p.forecast)}, real ${pct(p.actual)} (${p.n.toLocaleString('en')} animals)`); svg.append(c, hit); }
  return h('div', { class: 'chart' }, svg);
}
function whoChart() {
  const k = 'still waiting among chosen fifth, %', W = 460, rh = 38, L = 186, svg = s('svg', { viewBox: `0 0 ${W} ${X.who.length * rh}`, role: 'img', 'aria-label': X.who.map(w => `${w.method} ${Math.round(w[k])}%`).join(', ') }), nm = { 'boosted trees': 'This site (trees)', 'species and age table': 'Table by species and age', 'waited longest so far': 'Waited longest so far', 'oldest animal': 'Oldest animal', 'pick at random': 'Pick at random' };
  X.who.forEach((w, i) => { const y = i * rh + 8, len = w[k] / 100 * (W - L - 50), on = w.method === 'boosted trees'; const bar = s('path', { d: `M${L} ${y}h${len - 4}q4 0 4 4v14q0 4-4 4h${4 - len}z`, fill: on ? '#2447a8' : '#a3afc3' }); tip(bar, `${nm[w.method]}: ${w[k].toFixed(1)}%`); svg.append(s('text', { x: L - 8, y: y + 16, 'text-anchor': 'end', class: on ? 'v' : '' }, nm[w.method]), bar, s('text', { x: L + len + 7, y: y + 16, class: 'v' }, Math.round(w[k]) + '%')); });
  return h('div', { class: 'chart' }, svg);
}

/* ---------- routing ---------- */
const PAGES = { give, rescuer, desk, proof }, TITLE = { give: 'The Long Wait Fund', rescuer: 'For rescuers', desk: 'For PetFinder.my', proof: 'How well it works' };
const page = () => PAGES[location.hash.slice(1)] ? location.hash.slice(1) : 'give';
function draw() {
  const id = document.activeElement?.id, open = [...document.querySelectorAll('main details')].some(d => d.open), rad = document.activeElement?.type === 'radio' && [document.activeElement.name, document.activeElement.value];
  $('#main').replaceChildren(...PAGES[page()]().flat(9).filter(Boolean)); $('#tip').hidden = true;
  if (open) document.querySelectorAll('main details').forEach(d => d.open = true);
  if (rad) document.querySelector(`main input[name="${rad[0]}"][value="${rad[1]}"]`)?.focus({ preventScroll: true }); else if (id && id !== 'main') document.getElementById(id)?.focus({ preventScroll: true });
  document.querySelectorAll('nav a').forEach(a => a.hash.slice(1) === page() ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  document.title = page() === 'give' ? TITLE.give : `${TITLE[page()]} | The Long Wait Fund`;
}
addEventListener('hashchange', () => { $('#dlg').open && $('#dlg').close(); draw(); scrollTo(0, 0); $('#main').focus({ preventScroll: true }); });
let rz, lastW = innerWidth; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if ((innerWidth > 720) !== (lastW > 720)) draw(); lastW = innerWidth; }, 150); });
$('#dlg').addEventListener('close', draw);
try {
  const get = async f => { const r = await fetch(f); if (!r.ok) throw Error(`${f}: ${r.status}`); return r.json(); };
  [M, X] = await Promise.all([get('model.json'), get('metrics.json')]); st = load(); draw();
} catch (e) { console.error(e); $('#main').replaceChildren(h('p', { class: 'loading' }, 'The forecast model did not load. Check your connection and reload the page.')); }
