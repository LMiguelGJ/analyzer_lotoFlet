/* Compara el motor JS (js/engine.js) con la salida de Python con los ajustes por defecto.
 * Uso: node design/leidsa-android/tools/verify_js.js */
const path = require('path');
const fs = require('fs');
global.window = {};
require(path.join(__dirname, '..', 'data.js'));
const D = global.window.LEIDSA_DATA;
const E = require(path.join(__dirname, '..', 'js', 'engine.js'));
const ref = JSON.parse(fs.readFileSync(path.join(__dirname, 'python_reference.json'), 'utf8'));
const rp = E.replay(D.draws, { capital: D.meta.capital0, goalPct: D.meta.goal_pct, reinvest: true }, D.current.pick);
let bad = 0;
const rows = rp.rows;
if (rows.length !== ref.rows.length) { console.log('filas distintas', rows.length, ref.rows.length); bad++; }
for (let i = 0; i < ref.rows.length; i++) {
  const r = ref.rows[i], j = rows[i];
  if (j.stake !== r[5] || j.prize !== r[6] || j.balance !== r[7] || j.session !== r[8]) {
    if (bad < 5) console.log('difiere en', i, r, j.stake, j.prize, j.balance, j.session);
    bad++;
  }
}
const all = rp.sessions.concat(rp.open ? [rp.open] : []);
if (all.length !== ref.sessions.length) { console.log('sesiones distintas', all.length, ref.sessions.length); bad++; }
all.forEach((s, k) => {
  const p = ref.sessions[k];
  if (!p || s.id !== p[0] || s.end !== p[1] || s.cap !== p[2] || s.goal !== p[3] || s.final !== p[4] || s.draws !== p[5] || s.outcome !== p[6]) { console.log('sesión difiere', k, s, p); bad++; }
});
if (rp.finalWealth !== ref.final_wealth) { console.log('patrimonio', rp.finalWealth, ref.final_wealth); bad++; }
const st = E.stateAt(rp, rows.length - 1);
const c = D.current;
const cmp = [['stake', st.stake, c.stake], ['balance', st.balance, c.balance], ['goal', st.goal, c.goal], ['cap', st.cap, c.cap],
  ['días en sesión', st.daysInSession, c.days_in_session], ['margen total', st.marginTotal, c.margin_total], ['margen restante', st.marginLeft, c.margin_left], ['pick', st.nextPick, c.pick]];
cmp.forEach(([n, a, b]) => { if (a !== b) { console.log('estado difiere', n, a, b); bad++; } });
const ys = E.yearsTo(rp, rows.length - 1);
D.years.forEach((y, k) => { if (Math.abs(ys[k].growth - y.growth) > 1e-9 || ys[k].end !== y.end) { console.log('año difiere', y.year, ys[k], y); bad++; } });
console.log(`JS vs Python: ${rows.length} sorteos, ${all.length} sesiones, patrimonio final JS ${rp.finalWealth} / Python ${ref.final_wealth}, ${D.years.length} años`);
console.log(bad ? `DIFERENCIAS: ${bad}` : 'IDÉNTICO (apuesta, premio, saldo, sesión por sorteo; sesiones; patrimonio; estado actual; resumen anual)');
process.exit(bad ? 1 : 0);
