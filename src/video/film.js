// Injected into the live site while recording: a drawn cursor, a camera, and the opening and closing cards.
// Nothing here changes what the site calculates.
window.film = await (async () => {
  const { portrait } = await import('./portrait.js'), { DEMO } = await import('./demo.js');
  const css = document.createElement('style'); css.textContent = `
    .f-top { margin: 0; padding: 0; border: 0; background: none; overflow: visible; }
    #f-cur { position: fixed; inset: auto; left: 0; top: 0; width: 34px; height: 34px; transition: transform .7s cubic-bezier(.4,0,.2,1); pointer-events: none; }
    #f-cur i { position: absolute; left: -17px; top: -17px; width: 40px; height: 40px; border-radius: 50%; border: 4px solid #f3b72f; opacity: 0; }
    #f-cur.hit i { animation: hit .45s ease-out; } @keyframes hit { from { transform: scale(.3); opacity: 1; } to { transform: scale(1.4); opacity: 0; } }
    #f-card { position: fixed; inset: 0 auto auto 0; width: 1536px; height: 768px; transform: scale(.83334); transform-origin: 0 0; max-width: none; max-height: none; background: #dfe8f3; color: #17233f; transition: opacity .5s; overflow: hidden; }
    #f-card .t { position: absolute; left: 70px; top: 0; width: 500px; height: 100%; display: flex; flex-direction: column; justify-content: center; }
    #f-card .t > * { animation: up .45s ease-out both; } @keyframes up { from { transform: translateY(16px); opacity: 0; } }
    #f-card .h { font: 700 66px/1.04 Gabarito; letter-spacing: -.015em; } #f-card .p { font: 400 29px/1.35 Atkinson; margin-top: 22px; }
    #f-card .s { display: flex; gap: 20px; align-items: baseline; font: 650 37px/1.18 Gabarito; margin: 15px 0; } #f-card .s b { color: #2447a8; min-width: 28px; }
    #f-card svg.b { position: absolute; left: 620px; top: 64px; width: 880px; height: 660px; overflow: visible; }
    #f-card svg.b * { transition: opacity .4s, fill .3s, transform .4s; transform-box: fill-box; transform-origin: center; }
    #f-card .money { position: absolute; left: 90px; right: 90px; top: 110px; } #f-card .money h2 { font-size: 54px; margin-bottom: 28px; }
    #f-card .money div { display: grid; grid-template-columns: 430px 1fr 330px; gap: 34px; align-items: center; background: #fff; border-radius: 18px; padding: 26px 34px; margin-bottom: 18px; font: 400 27px/1.3 Atkinson; animation: up .45s ease-out both; } #f-card .money b { font: 650 32px Gabarito; }
    main { transition: transform .9s cubic-bezier(.4,0,.2,1); } header, .notice, main > h1, main > .lead { transition: opacity .4s; } #toast { left: 27% !important; } tr.f-on td { background: #fdf0cb; } td { transition: background .3s; }
    html { scrollbar-width: none; }`;
  document.head.append(css);
  const top = (id, html) => { const e = document.createElement('div'); e.id = id; e.className = 'f-top'; e.popover = 'manual'; e.innerHTML = html; document.documentElement.append(e); return e; };
  const cur = top('f-cur', '<i></i><svg width="34" height="34" viewBox="0 0 24 24"><path d="M4 1.5v17.2l4.6-4.3 2.9 6.7 3-1.3-2.9-6.6h6.3z" fill="#17233f" stroke="#fff" stroke-width="1.5"/></svg>');
  const card = top('f-card', '<div class="t"></div>');
  let at = [760, 360]; const place = () => { cur.style.transform = `translate(${at[0]}px,${at[1]}px)`; };
  const lift = () => { for (const e of [cur]) if (e.matches(':popover-open')) { e.hidePopover(); e.showPopover(); } };
  // ---- bowls on the card ----
  const NS = 'http://www.w3.org/2000/svg', el = (n, a) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); return e; };
  const pets = [DEMO[0].animals[0], DEMO[0].animals[2], DEMO[1].animals[0], DEMO[0].animals[1], DEMO[0].animals[7]], N = 14, X = k => 128 + k * 54, Y = i => 66 + i * 126;
  const svg = el('svg', { viewBox: '0 0 880 660', class: 'b' }), cell = [], face = [];
  pets.forEach((a, i) => { const g = el('g', {}); g.innerHTML = portrait(a); const s = g.firstElementChild; s.setAttribute('x', 0); s.setAttribute('y', Y(i) - 47); s.setAttribute('width', 94); s.setAttribute('height', 94); s.style.opacity = 1; svg.append(g); face.push(g);
    cell.push(Array.from({ length: N }, (_, k) => { const c = el('circle', { cx: X(k), cy: Y(i), r: 22 * Math.sqrt(Math.exp(-k * [.015, .025, .04, .055, .09][i])), 'stroke-width': 2.5 }); svg.append(c); return c; })); });
  const line = el('line', { x1: X(4) + 27, x2: X(4) + 27, y1: 4, y2: 630, stroke: '#c8281e', 'stroke-width': 5 }), lab = el('text', { x: X(4) + 40, y: 2, fill: '#c8281e', style: 'font:700 27px Gabarito' }); lab.textContent = 'Money ends';
  const home = el('text', { x: X(0) - 18, y: Y(0) + 11, fill: '#2447a8', style: 'font:700 34px Gabarito' }); home.textContent = 'Went home'; svg.append(line, lab, home); card.append(svg);
  const paint = (c, k) => { const [f, s] = { cash: ['#2447a8', '#2447a8'], none: ['#fff', '#c8281e'], gift: ['#f3b72f', '#8a5c00'] }[k]; c.setAttribute('fill', f); c.setAttribute('stroke', s); };
  const state = (gifts, { out = true, gone = false } = {}) => { line.style.opacity = lab.style.opacity = out ? 1 : 0; home.style.opacity = gone ? 1 : 0; face[0].style.opacity = gone ? .35 : 1;
    cell.forEach((r, i) => r.forEach((c, k) => setTimeout(() => { paint(c, k < 5 ? 'cash' : k < 5 + gifts[i] ? 'gift' : 'none'); c.style.opacity = (k < 5 || out) && !(gone && i === 0) ? 1 : 0; }, Math.max(0, k - 5) * 45))); };
  const text = html => { card.querySelector('.t').innerHTML = html; };
  state([0, 0, 0, 0, 0], { out: false });
  return {
    state, text, add: html => card.querySelector('.t').insertAdjacentHTML('beforeend', html),
    card: on => { if (on) { card.style.opacity = 0; card.showPopover(); card.getBoundingClientRect(); card.style.opacity = 1; lift(); } else { card.style.opacity = 0; setTimeout(() => card.hidePopover(), 520); } },
    money: rows => { svg.style.display = 'none'; card.querySelector('.t').style.display = 'none'; card.insertAdjacentHTML('beforeend', '<section class="money"><h2>Who pays, and for what</h2></section>'); },
    row: html => card.querySelector('.money').insertAdjacentHTML('beforeend', `<div>${html}</div>`),
    bowlsAgain: () => { card.querySelector('.money')?.remove(); svg.style.display = card.querySelector('.t').style.display = ''; },
    cursor: on => { on ? cur.showPopover() : cur.hidePopover(); place(); }, move: (x, y) => { at = [x, y]; place(); }, hit: () => { cur.classList.remove('hit'); cur.getBoundingClientRect(); cur.classList.add('hit'); },
    lift,
    zoom: (s = 1, card) => { const m = document.querySelector('main'), hide = s === 1 ? '' : 0; for (const e of document.querySelectorAll('header, .notice, main > h1, main > .lead')) e.style.opacity = hide;
      m.style.transformOrigin = '0 0'; if (s === 1) { m.style.transform = ''; return; }
      const e = m.querySelectorAll('.pair .ware')[card]; let x = 0, y = 0; for (let n = e; n && n !== m; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop; if (n.offsetParent === document.body) { x -= m.offsetLeft; y -= m.offsetTop; break; } }
      m.style.transform = `translate(${(innerWidth - e.offsetWidth * s) / 2 - m.offsetLeft - x * s}px,${26 - m.offsetTop - y * s}px) scale(${s})`; },
    scroll: (y, ms = 900) => new Promise(done => { const a = scrollY, t0 = performance.now(); const f = t => { const q = Math.min(1, (t - t0) / ms), e = q < .5 ? 2 * q * q : 1 - (2 - 2 * q) ** 2 / 2; scrollTo(0, a + (y - a) * e); q < 1 ? requestAnimationFrame(f) : done(); }; requestAnimationFrame(f); }),
    mark: (t, i) => { document.querySelectorAll('tr.f-on').forEach(r => r.classList.remove('f-on')); if (i != null) document.querySelectorAll('main table')[t].tBodies[0].rows[i].classList.add('f-on'); }
  };
})();
