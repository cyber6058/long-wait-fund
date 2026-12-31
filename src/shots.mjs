// Screenshots and cover from the running local site (python src/serve.py). Drives headless Chrome directly.
import { spawn } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lwf-')), port = 9333, out = 'submission/media/'; fs.mkdirSync(out, { recursive: true });
const ch = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${dir}`, '--no-first-run', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' });
const wait = ms => new Promise(r => setTimeout(r, ms)); let t;
for (let i = 0; i < 40 && !t; i++) { await wait(250); try { t = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(x => x.type === 'page'); } catch {} }
const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r); let id = 0; const pend = {};
ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id) { pend[d.id](d); } };
const cmd = (method, params = {}) => new Promise(r => { pend[++id] = r; ws.send(JSON.stringify({ id, method, params })); });
const js = async e => { const r = await cmd('Runtime.evaluate', { expression: `(async()=>{${e}})()`, awaitPromise: true, returnByValue: true }); if (r.result.exceptionDetails) throw Error(r.result.exceptionDetails.exception.description); return r.result.result.value; };
const size = (w, h, s = 1.5) => cmd('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: s, mobile: false });
const shot = async (n, y = 0) => { await js(`scrollTo(0,${y})`); await wait(500); fs.writeFileSync(out + n, Buffer.from((await cmd('Page.captureScreenshot', { format: 'png' })).result.data, 'base64')); console.log(n); };
const go = async h => { await cmd('Page.navigate', { url: 'http://127.0.0.1:8148/?' + Math.random() + '#' + h }); await wait(1300); };
const click = t => js(`[...document.querySelectorAll('button')].find(b=>b.textContent.startsWith(${JSON.stringify(t)})).click()`);
try {
  await size(1280, 960); await go('give'); await shot('1-give.png');
  await click('Give RM'); await click('Simulate'); await shot('2-receipt.png'); await click('Done');
  await go('rescuer'); await click('Try an example'); await wait(6200); await shot('3-rescuer.png');
  await go('desk'); await click('Mark as went'); await wait(200); await click('Try a bot'); await wait(6300); await shot('4-petfinder-desk.png', 330);
  await go('proof'); await shot('5-proof.png');
  await size(390, 844, 2); await go('give'); await shot('6-phone.png', 560);
  await size(1120, 560, 1.5); await go('give');
  await js(`const {portrait}=await import('./portrait.js');const {DEMO}=await import('./demo.js');const a=[0,2,1,7].map(i=>DEMO[0].animals[i]);a.splice(2,0,DEMO[1].animals[0]);
    const row=(x,i)=>'<div style="display:flex;align-items:center;gap:9px;height:84px">'+portrait(x).replace('width="100" height="100"','width="86" height="86"')+Array.from({length:12},(_,k)=>{const r=Math.sqrt(Math.exp(-k*[.02,.03,.045,.06,.1][i]))*17,c=k<5?['#2447a8','#2447a8']:k<5+[5,4,3,2,1][i]?['#f3b72f','#8a5c00']:['#fff','#c8281e'];return '<svg width="38" height="38"><circle cx="19" cy="19" r="'+r+'" fill="'+c[0]+'" stroke="'+c[1]+'" stroke-width="2"/></svg>'}).join('')+'</div>';
    document.body.innerHTML='<div style="height:560px;display:grid;grid-template-columns:400px 1fr;align-items:center;padding:0 36px 0 54px"><div><div style="font:700 66px/1 Gabarito">The Long Wait Fund</div><p style="font-size:25px;line-height:1.35;margin-top:22px">Know the day a rescuer’s food money ends. Feed the animals still waiting after it.</p></div><div style="position:relative;padding-left:20px">'+a.map(row).join('')+'<div style="position:absolute;left:350px;top:-14px;bottom:-14px;width:4px;background:#c8281e"></div></div></div>';await document.fonts.ready;`);
  await shot('cover.png');
} finally { await cmd('Browser.close'); await wait(500); fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); }
