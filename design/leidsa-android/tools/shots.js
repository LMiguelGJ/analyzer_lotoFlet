/* Capturas headless (Chromium de Playwright) por file://. Uso: NODE_PATH=$(npm root -g) node tools/shots.js [salida] */
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const root = path.resolve(__dirname, '..');
const out = path.resolve(process.argv[2] || path.join(root, 'screenshots'));
fs.mkdirSync(out, { recursive: true });
const url = (q, hash) => 'file:///' + root.split(path.sep).join('/') + '/index.html?' + q + '#' + hash;
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME_PATH });
  const errs = [];
  for (const theme of ['light', 'dark']) {
    const ctx = await b.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, reducedMotion: 'reduce', hasTouch: true, isMobile: true });
    const p = await ctx.newPage();
    p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    p.on('pageerror', e => errs.push(String(e)));
    for (const [name, hash, q] of [['hoy', 'hoy', ''], ['resultado', 'resultado', ''], ['resultado-meta', 'resultado', 'c=GOAL'], ['rendimiento', 'rendimiento', ''], ['historial', 'rendimiento', 'rtab=historial'], ['ajustes', 'ajustes', '']]) {
      await p.goto(url('theme=' + theme, hash));
      await p.evaluate(() => localStorage.clear());
      let qq = q;
      if (q.includes('GOAL')) { const idx = await p.evaluate(() => { const g = window.__rotulo.rp().sessions.filter(x => x.outcome === 'goal'); return g[g.length - 1].endIdx; }); qq = 'c=' + idx; }
      await p.goto(url('theme=' + theme + '&' + qq, hash));
      if (name === 'historial') { await p.click('[data-v="historial"]'); }
      await p.waitForTimeout(250);
      await p.screenshot({ path: path.join(out, `${name}-${theme}.png`) });
      const bad = await p.evaluate(() => { const m = document.getElementById('main'); const sc = document.querySelector('.screen:not([hidden])'); const small = [...sc.querySelectorAll('button,a,input')].filter(e => e.offsetParent && e.getBoundingClientRect().height < 47.5).map(e => (e.className || e.tagName) + '|' + (e.textContent || '').trim().slice(0, 16) + '|' + Math.round(e.getBoundingClientRect().height)); return { small, overflowX: m.scrollWidth > m.clientWidth + 1 }; });
      if (bad.small.length || bad.overflowX) console.log(theme, name, 'controles <48px / desborde:', JSON.stringify(bad));
      if (name === 'hoy' || name === 'rendimiento' || name === 'ajustes') { await p.evaluate(() => { const m = document.getElementById('main'); m.scrollTop = m.scrollHeight; }); await p.waitForTimeout(150); await p.screenshot({ path: path.join(out, `${name}-${theme}-fin.png`) }); }
    }
    for (const [name, hash, sheet] of [['hoy-hoja', 'hoy', 'risk'], ['ajustes-hoja', 'ajustes', 'resp']]) {
      await p.goto('about:blank'); await p.goto(url('theme=' + theme, hash)); await p.waitForTimeout(150);
      await p.click('[data-sheet="' + sheet + '"]'); await p.waitForTimeout(350);
      await p.screenshot({ path: path.join(out, `${name}-${theme}.png`) });
    }
    await ctx.close();
  }
  const d = await b.newContext({ viewport: { width: 1280, height: 960 }, reducedMotion: 'reduce' });
  const dp = await d.newPage();
  await dp.goto(url('theme=dark', 'hoy')); await dp.waitForTimeout(250);
  await dp.screenshot({ path: path.join(out, 'escritorio-marco-dark.png') });
  const ov = await dp.evaluate(() => [...document.querySelectorAll('button,a,input')].filter(e => e.offsetParent && (e.getBoundingClientRect().height < 47.5 && !e.matches('.stepper button'))).map(e => e.className + '|' + e.textContent.trim().slice(0, 20) + '|' + Math.round(e.getBoundingClientRect().height)));
  console.log('controles <48px visibles en Hoy:', JSON.stringify(ov));
  await b.close();
  console.log('errores de consola:', errs.length ? errs : 'ninguno');
})();
