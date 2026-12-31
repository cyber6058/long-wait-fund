// Scores the exported trees and turns them into waiting curves. Mirrors src/lw_model.py; checked by tests/run.mjs.
export function encode(model, a, period) {
  return model.cols.map(c => {
    if (c === 'period') return period;
    if (model.num.includes(c)) return c === 'quantity' ? 1 : a[c];   // the page lists animals one by one
    const [f, v] = c.split('=');
    return a[f] === v ? 1 : 0;
  });
}

function leaf(tree, x) {
  let n = tree[0];
  while (n.length > 1) n = tree[x[n[0]] <= n[1] ? n[2] : n[3]];
  return n[0];
}

// Daily chance-of-leaving rate for each period of the wait. Periods past the training data use the last
// fitted rate times a ratio by species (model.tail).
export function rates(model, a, pace = 1) {
  const x = encode(model, a, 0), last = x.length - 1, out = [];
  for (let k = 0; k < model.edges.length - 1; k++) {
    x[last] = k;
    let s = model.base;
    for (const t of model.trees) s += leaf(t, x);
    out.push(Math.exp(s) * pace);
  }
  const end = out[out.length - 1];
  for (const m of model.tail[a.species]) out.push(end * m);
  return out;
}

export const allEdges = model => [...model.edges, ...model.tail_edges];

// S[u] = chance this animal is still in care u days from now, given it has already waited `waited` days.
export function survival(r, edges, waited, horizon) {
  const w = Math.max(waited, edges[0]), n = r.length;
  const H = t => {
    let h = 0;
    for (let k = 0; k < n; k++) h += r[k] * Math.max(0, Math.min(t, k < n - 1 ? edges[k + 1] : Infinity) - edges[k]);
    return h;
  };
  const h0 = H(w), S = new Float64Array(horizon + 1);
  for (let u = 0; u <= horizon; u++) S[u] = Math.exp(h0 - H(w + u));
  return S;
}

// Running mean and variance of care-days used by the end of each day.
export function careDays(S) {
  const n = S.length, mean = new Float64Array(n), vari = new Float64Array(n);
  let m = 0, q = 0;
  for (let u = 0; u < n - 1; u++) {
    m += S[u]; q += (2 * u + 1) * S[u];
    mean[u + 1] = m; vari[u + 1] = Math.max(q - m * m, 0);
  }
  return { mean, vari };
}

// Local speed of rehoming: exits seen in 90 days against exits the model expected, pulled towards 1.
export function pace(model, animals, usual, gone90) {
  if (!(usual > 0) || !(gone90 >= 0) || !animals.length) return 1;
  const e = allEdges(model), [low, high] = model.pace_limits;
  let r = 0;
  for (const a of animals) {
    let k = 0;
    while (k < e.length - 2 && a.waited >= e[k + 1]) k++;
    r += rates(model, a)[k];
  }
  return Math.min(high, Math.max(low, (model.pace_prior + gone90) / (model.pace_prior + usual * 90 * r / animals.length)));
}

const Z80 = 1.2816;
export const HORIZON = 180;

export function forecast(model, R) {
  const known = R.usual > 0 && R.gone90 >= 0 && R.gone90 !== null && R.gone90 !== '';
  const speed = known ? pace(model, R.animals, +R.usual, +R.gone90) : 1;
  const k = known ? model.k : model.k0;
  const rows = R.animals.map(a => ({ a, S: survival(rates(model, a, speed), allEdges(model), a.waited, HORIZON) }));
  const mean = new Float64Array(HORIZON + 1), vari = new Float64Array(HORIZON + 1);
  for (const r of rows) {
    const c = careDays(r.S);
    r.days = c.mean;
    for (let u = 0; u <= HORIZON; u++) { mean[u] += r.a.cost * c.mean[u]; vari[u] += r.a.cost ** 2 * c.vari[u]; }
  }
  const lo = mean.map((m, u) => Math.max(0, m - Z80 * k * Math.sqrt(vari[u])));
  const hi = mean.map((m, u) => m + Z80 * k * Math.sqrt(vari[u]));
  // The top of the band can never exceed "everyone stays".
  const burn = R.animals.reduce((s, a) => s + a.cost, 0);
  for (let u = 0; u <= HORIZON; u++) hi[u] = Math.min(hi[u], burn * u);
  // Bills only grow: keep the bounds from dipping.
  for (let u = 1; u <= HORIZON; u++) { lo[u] = Math.max(lo[u], lo[u - 1]); hi[u] = Math.max(hi[u], hi[u - 1]); }
  return { rows, mean, lo, hi, burn, speed, known };
}

// Number of whole days the cash covers on a bill curve; null = beyond the horizon.
export function daysCovered(curve, cash) {
  for (let u = 1; u < curve.length; u++) if (curve[u] > cash + 1e-9) return u - 1;
  return null;
}
