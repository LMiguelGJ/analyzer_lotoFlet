/* Motor de la estrategia (puerto a JS de tools/generate_data.py).
 * Apuesta audaz: stake = min(ceil((meta - saldo) / (P1 - 1)), saldo). Meta = capital x (1 + pct).
 * Al cerrar una sesión (meta o ruina) el capital siguiente sale del patrimonio total (reinversión)
 * o vuelve al capital inicial (sin reinversión; las ganancias quedan guardadas aparte).
 * Los números y los "picks" vienen de data.js (los calcula Python); acá solo se recalculan montos. */
(function (root) {
  'use strict';

  var PRIZES = [60, 8, 4];

  /* round() de Python: la mitad va al entero par. */
  function pyRound(x) {
    var f = Math.floor(x), d = x - f;
    if (d < 0.5) return f;
    if (d > 0.5) return f + 1;
    return f % 2 === 0 ? f : f + 1;
  }

  function boldStake(balance, goal) {
    return Math.min(Math.ceil((goal - balance) / (PRIZES[0] - 1)), balance);
  }

  /* Sorteos que aguanta un saldo sin ningún 1.º puesto (la apuesta crece con la brecha a la meta). */
  function surviveDraws(balance, goal) {
    var n = 0;
    while (balance >= 1) {
      var s = boldStake(balance, goal);
      if (s < 1) break;
      balance -= s;
      n++;
    }
    return n;
  }

  function newSession(id, wealth, idx, settings) {
    var base = settings.reinvest ? Math.floor(wealth) : Math.min(settings.capital, Math.floor(wealth));
    var cap = Math.max(1000, base);
    var goal = pyRound(cap * (1 + settings.goalPct));
    if (goal <= cap) goal = cap + 1;
    return { id: id, startIdx: idx, cap: cap, goal: goal, draws: 0, balance: cap, priorWealth: wealth };
  }

  /* draws: filas [fecha, n1, n2, n3, pick, ...]. todayPick: pick para el sorteo siguiente al último.
   * settings: { capital, goalPct, reinvest }. Devuelve filas, sesiones y snapshots "después de cada sorteo". */
  function replay(draws, settings, todayPick) {
    var wealth = settings.capital, pocket = settings.capital;
    var rows = [], sessions = [], post = [];
    var sess = newSession(1, wealth, 0, settings);
    var sessRec = null;

    for (var i = 0; i < draws.length; i++) {
      var d = draws[i];
      var stake = boldStake(sess.balance, sess.goal);
      var pick = d[4];
      var hit = pick === d[1] ? 1 : pick === d[2] ? 2 : pick === d[3] ? 3 : 0;
      var prize = hit ? stake * PRIZES[hit - 1] : 0;
      sess.balance += prize - stake;
      sess.draws++;
      var row = {
        i: i, date: d[0], n: [d[1], d[2], d[3]], pick: pick, hit: hit, stake: stake, prize: prize,
        net: prize - stake, balance: sess.balance, session: sess.id, cap: sess.cap, goal: sess.goal,
        day: sess.draws, closed: null, wealth: 0
      };
      var outcome = sess.balance >= sess.goal ? 'goal' : sess.balance < 1 ? 'ruin' : null;
      if (outcome) {
        wealth = wealth - sess.cap + sess.balance;
        sessRec = {
          id: sess.id, start: draws[sess.startIdx][0], end: d[0], startIdx: sess.startIdx, endIdx: i,
          cap: sess.cap, goal: sess.goal, draws: sess.draws, final: sess.balance, outcome: outcome,
          net: sess.balance - sess.cap, wealthAfter: wealth
        };
        sessions.push(sessRec);
        row.closed = outcome;
        if (wealth < 1000) { pocket += settings.capital - Math.max(wealth, 0); wealth = settings.capital; }
        row.wealth = wealth;
        rows.push(row);
        sess = newSession(sess.id + 1, wealth, i + 1, settings);
        post.push({ session: sess.id, cap: sess.cap, goal: sess.goal, balance: sess.balance, draws: 0, wealth: wealth, pocket: pocket });
      } else {
        row.wealth = sess.priorWealth - sess.cap + sess.balance;
        rows.push(row);
        post.push({ session: sess.id, cap: sess.cap, goal: sess.goal, balance: sess.balance, draws: sess.draws, wealth: row.wealth, pocket: pocket });
      }
    }
    // Sesión abierta al final (si la última fila no cerró una).
    var open = null;
    if (sess.draws > 0) {
      open = {
        id: sess.id, start: draws[sess.startIdx][0], end: draws[draws.length - 1][0], startIdx: sess.startIdx,
        endIdx: draws.length - 1, cap: sess.cap, goal: sess.goal, draws: sess.draws, final: sess.balance,
        outcome: 'open', net: sess.balance - sess.cap, wealthAfter: sess.priorWealth - sess.cap + sess.balance
      };
    }
    return {
      rows: rows, sessions: sessions, open: open, post: post, settings: settings, todayPick: todayPick,
      pocket: pocket, finalWealth: rows.length ? rows[rows.length - 1].wealth : settings.capital
    };
  }

  /* Estado visto desde el cursor (índice del último sorteo ya conocido). */
  function stateAt(rp, cursor) {
    var p = rp.post[cursor];
    var nextPick = cursor + 1 < rp.rows.length ? rp.rows[cursor + 1].pick : rp.todayPick;
    var closedSessions = rp.sessions.filter(function (s) { return s.endIdx <= cursor; });
    var last = rp.rows[cursor];
    var openSess = p.draws > 0 ? {
      id: p.session, cap: p.cap, goal: p.goal, draws: p.draws, balance: p.balance
    } : null;
    return {
      cursor: cursor, last: last, nextPick: nextPick, session: p.session, cap: p.cap, goal: p.goal,
      balance: p.balance, daysInSession: p.draws, wealth: p.wealth, pocket: p.pocket,
      stake: boldStake(p.balance, p.goal), marginTotal: surviveDraws(p.cap, p.goal),
      marginLeft: surviveDraws(p.balance, p.goal), closedSessions: closedSessions, openSession: openSess,
      goals: closedSessions.filter(function (s) { return s.outcome === 'goal'; }).length,
      ruins: closedSessions.filter(function (s) { return s.outcome === 'ruin'; }).length
    };
  }

  /* Resumen por año hasta el cursor: cierre de año = sesiones cerradas (+ valuación a mercado al cursor). */
  function yearsTo(rp, cursor) {
    var settings = rp.settings;
    var pts = [['0000', settings.capital]];
    rp.sessions.forEach(function (s) { if (s.endIdx <= cursor) pts.push([s.end, s.wealthAfter]); });
    var lastRow = rp.rows[cursor];
    pts.push([lastRow.date, rp.post[cursor].wealth]);
    var y0 = +rp.rows[0].date.slice(0, 4), y1 = +lastRow.date.slice(0, 4);
    var out = [], prev = settings.capital;
    for (var y = y0; y <= y1; y++) {
      var cur = settings.capital;
      for (var k = 0; k < pts.length; k++) if (pts[k][0] <= y + '-12-31') cur = pts[k][1];
      var draws = 0, goals = 0, ruins = 0;
      for (var i = 0; i <= cursor; i++) if (rp.rows[i].date.slice(0, 4) === String(y)) draws++;
      rp.sessions.forEach(function (s) {
        if (s.endIdx <= cursor && s.end.slice(0, 4) === String(y)) { if (s.outcome === 'goal') goals++; else ruins++; }
      });
      out.push({ year: y, start: prev, end: cur, growth: (cur - prev) / prev * 100, draws: draws, goals: goals, ruins: ruins });
      prev = cur;
    }
    return out;
  }

  function summary(rp, cursor) {
    var st = stateAt(rp, cursor);
    var goalsDraws = st.closedSessions.filter(function (s) { return s.outcome === 'goal'; }).map(function (s) { return s.draws; });
    var sorted = goalsDraws.slice().sort(function (a, b) { return a - b; });
    var n = sorted.length;
    var median = n ? (n % 2 ? sorted[(n - 1) / 2] : (sorted[n / 2 - 1] + sorted[n / 2]) / 2) : 0;
    return {
      goals: st.goals, ruins: st.ruins, wealth: st.wealth, pocket: st.pocket,
      avg: n ? goalsDraws.reduce(function (a, b) { return a + b; }, 0) / n : 0,
      median: median, max: n ? sorted[n - 1] : 0
    };
  }

  var api = { PRIZES: PRIZES, pyRound: pyRound, boldStake: boldStake, surviveDraws: surviveDraws,
    replay: replay, stateAt: stateAt, yearsTo: yearsTo, summary: summary };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.LeidsaEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
