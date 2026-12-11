/* Rótulo v2 — prototipo interactivo. Sin dependencias. Todo se calcula con js/engine.js sobre data.js (datos reales). */
(function () {
  'use strict';
  var D = window.LEIDSA_DATA, E = window.LeidsaEngine;
  var DEFAULTS = { capital: 10000, goalPct: 0.05, reinvest: true, weekLimit: 2000, monthLimit: 6000, alertOn: true, alertDays: 150 };
  var MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  var DAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  var TITLES = { hoy: 'Hoy', resultado: 'Resultado', rendimiento: 'Rendimiento', ajustes: 'Ajustes' };
  var $ = function (s, r) { return (r || document).querySelector(s); };
  /* Todo el HTML se arma acá con números propios y texto escapado (esc). Se parsea en un documento inerte
   * y se mueven los nodos: sin asignar innerHTML y sin ejecutar scripts. */
  function setHTML(el, html) {
    el.replaceChildren.apply(el, Array.prototype.slice.call(new DOMParser().parseFromString(html, 'text/html').body.childNodes));
  }

  /* ---------- Almacenamiento (tolera file:// y modo privado) ---------- */
  function load(k, fb) { try { var v = localStorage.getItem('rotulo.' + k); return v ? JSON.parse(v) : fb; } catch { return fb; } }
  function save(k, v) { try { localStorage.setItem('rotulo.' + k, JSON.stringify(v)); } catch { /* sin almacenamiento */ } }

  var S = {
    tab: 'hoy', cursor: D.draws.length - 1, rendTab: 'anos', histFilter: 'all', histQ: '', histShown: 40,
    settings: Object.assign({}, DEFAULTS, load('settings', {})), themePref: load('theme', 'auto'), log: load('log', {}),
    dirty: {}, lastPick: null
  };
  var rp, lastIdx = D.draws.length - 1;

  /* ---------- Formato ---------- */
  function int(n) { return String(Math.round(Math.abs(n))).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function money(n) { return (n < 0 ? '−' : '') + 'RD$ ' + int(n); }
  function arrow(n) {
    if (n > 0) return '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M6 1.5 11 10H1z" fill="currentColor"/></svg>';
    if (n < 0) return '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M6 10.5 1 2h10z" fill="currentColor"/></svg>';
    return '<svg viewBox="0 0 12 12" aria-hidden="true"><rect x="1.5" y="5" width="9" height="2.2" rx="1" fill="currentColor"/></svg>';
  }
  function sm(n, cls) { /* dinero con signo + flecha + color (el color nunca es la única señal) */
    var c = n > 0 ? 'gain' : n < 0 ? 'loss' : '';
    return '<span class="signed num ' + c + ' ' + (cls || '') + '">' + arrow(n) + (n > 0 ? '+' : n < 0 ? '−' : '') + 'RD$ ' + int(n) + '</span>';
  }
  function pct(v, d) { var s = Math.abs(v).toFixed(d || 0).replace('.', ','); return (v > 0 ? '+' : v < 0 ? '−' : '') + s + ' %'; }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function parse(iso) { var p = iso.split('-'); return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])); }
  function cap1(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function longDate(iso) { var d = parse(iso); return cap1(DAYS[d.getUTCDay()]) + ' ' + d.getUTCDate() + ' de ' + MONTHS[d.getUTCMonth()]; }
  function dmy(iso) { var p = iso.split('-'); return p[2] + '/' + p[1] + '/' + p[0]; }
  function ord(h) { return h + '.º'; }
  function nextDateAfter(cursor) { return cursor >= lastIdx ? D.current.next_date : rp.rows[cursor + 1].date; }
  function closeTime(iso) { return parse(iso).getUTCDay() === 0 ? '3:50 PM' : '8:50 PM'; }
  function daysAgo(iso, n) { var d = parse(iso); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  /* ---------- Cálculo ---------- */
  var engineOk = null;
  function recompute() {
    rp = E.replay(D.draws, S.settings, D.current.pick);
    S.cursor = Math.max(0, Math.min(S.cursor, rp.rows.length - 1));
    S.dirty = { hoy: 1, resultado: 1, rendimiento: 1 };
  }
  function verifyEngine() {
    var r = E.replay(D.draws, { capital: D.meta.capital0, goalPct: D.meta.goal_pct, reinvest: true }, D.current.pick), bad = 0;
    for (var i = 0; i < D.draws.length; i++) {
      var d = D.draws[i], j = r.rows[i];
      if (j.stake !== d[5] || j.prize !== d[6] || j.balance !== d[7] || j.session !== d[8]) bad++;
    }
    return { ok: bad === 0, n: D.draws.length };
  }
  function isDefault() { var s = S.settings; return s.capital === DEFAULTS.capital && s.goalPct === DEFAULTS.goalPct && s.reinvest === DEFAULTS.reinvest; }
  function st() { return E.stateAt(rp, S.cursor); }
  function lossWindow(days) {
    var from = daysAgo(rp.rows[S.cursor].date, days - 1), sum = 0;
    for (var i = S.cursor; i >= 0 && rp.rows[i].date >= from; i--) sum += rp.rows[i].net;
    return Math.max(0, -sum);
  }

  /* ---------- Tema ---------- */
  function resolvedTheme() {
    if (S.themePref === 'light' || S.themePref === 'dark') return S.themePref;
    var h = new Date().getHours();
    return h >= 19 || h < 6 ? 'dark' : 'light';
  }
  function applyTheme() {
    var t = resolvedTheme();
    document.documentElement.setAttribute('data-theme', t);
    var b = $('#theme-btn');
    b.setAttribute('aria-label', t === 'dark' ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro');
    var m = document.querySelector('meta[name="color-scheme"]');
    if (m) m.content = t;
  }

  /* ---------- Íconos: un solo set de trazo (24 px, 2 px, puntas redondas), dibujado en línea ---------- */
  var IC = {
    calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M8 3v4M16 3v4M3.5 10h17"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.2M12 7.9v.1"/>',
    chev: '<path d="m9.5 6 6 6-6 6"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    x: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
    checkc: '<circle cx="12" cy="12" r="8.5"/><path d="m8.5 12.2 2.4 2.4 4.6-5"/>',
    xc: '<circle cx="12" cy="12" r="8.5"/><path d="m9 9 6 6M15 9l-6 6"/>',
    alertc: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.8v5M12 16.2v.1"/>',
    warn: '<path d="M12 3 2.5 20h19z"/><path d="M12 10v4.5M12 17.4v.1"/>',
    flag: '<path d="M6 21V4"/><path d="M6 4.5h11l-2.5 4 2.5 4H6"/>',
    shield: '<path d="M12 3 5 6v5.5c0 4.3 2.9 7.6 7 9.5 4.1-1.9 7-5.2 7-9.5V6z"/>',
    trend: '<path d="M3.5 17 9 11.5l3.5 3.5L20.5 7"/><path d="M15 7h5.5v5.5"/>',
    wallet: '<rect x="3.5" y="6.5" width="17" height="13" rx="3"/><path d="M3.5 10.5h17M16 15h1.5"/>',
    target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><path d="M12 12v.01"/>',
    repeat: '<path d="M4.5 11V9.5a3 3 0 0 1 3-3H19"/><path d="m16.5 4 2.5 2.5L16.5 9"/><path d="M19.5 13v1.5a3 3 0 0 1-3 3H5"/><path d="m7.5 15-2.5 2.5L7.5 20"/>',
    bell: '<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15z"/><path d="M10 21h4"/>',
    hourglass: '<path d="M7 3.5h10M7 20.5h10M8 3.5c0 4 4 5 4 8.5s-4 4.5-4 8.5M16 3.5c0 4-4 5-4 8.5s4 4.5 4 8.5"/>',
    week: '<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M8 3v4M16 3v4M3.5 10h17M8 15h.01M12 15h.01M16 15h.01"/>',
    month: '<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M8 3v4M16 3v4M3.5 10h17M8 13.5h.01M12 13.5h.01M16 13.5h.01M8 17h.01M12 17h.01"/>',
    help: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3.6"/><path d="m6 6 3.4 3.4M18 6l-3.4 3.4M6 18l3.4-3.4M18 18l-3.4-3.4"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M19.1 4.9l-1.8 1.8M6.7 17.3l-1.8 1.8"/>',
    moon: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/>',
    auto: '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="currentColor"/>',
    db: '<ellipse cx="12" cy="6" rx="7.5" ry="2.8"/><path d="M4.5 6v6c0 1.6 3.4 2.8 7.5 2.8s7.5-1.2 7.5-2.8V6M4.5 12v6c0 1.6 3.4 2.8 7.5 2.8s7.5-1.2 7.5-2.8v-6"/>',
    refresh: '<path d="M19.5 12a7.5 7.5 0 1 1-2.4-5.5"/><path d="M19.5 4.5V9H15"/>',
    next: '<path d="M6 5.5v13l9-6.5z"/><path d="M18.5 5.5v13"/>',
    prev: '<path d="M18 5.5v13L9 12z"/><path d="M5.5 5.5v13"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/>',
    phone: '<path d="M6.5 4h3L11 8l-2 1.3a10 10 0 0 0 5.7 5.7L16 13l4 1.5v3a2 2 0 0 1-2 2A14 14 0 0 1 4.5 6a2 2 0 0 1 2-2z"/>',
    timer: '<circle cx="12" cy="13.5" r="7"/><path d="M12 10v3.7l2.2 1.3M9.5 3h5"/>',
    star: '<path d="m12 4 2.4 5 5.4.7-4 3.8 1 5.4L12 16.3 7.2 19l1-5.4-4-3.8 5.4-.7z"/>',
    minus: '<path d="M7 12h10"/>',
    plus: '<path d="M12 7v10M7 12h10"/>',
    history: '<path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1"/><path d="M3.5 4.5V9H8M12 7.5V12l3 2"/>',
    ticket: '<path d="M4 8.5A1.5 1.5 0 0 1 5.5 7h13A1.5 1.5 0 0 1 20 8.5V10a2 2 0 0 0 0 4v1.5a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 15.5V14a2 2 0 0 0 0-4z"/>'
  };
  function ico(name, size, extra) {
    return '<svg class="ico' + (extra ? ' ' + extra : '') + '" viewBox="0 0 24 24" width="' + (size || 24) + '" height="' + (size || 24) + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + IC[name] + '</svg>';
  }
  function clamp01(v) { return Math.max(0, Math.min(1, v)); }
  function meter(p, o) {
    o = o || {};
    return '<div class="meter' + (o.risk ? ' risk ' + o.risk : '') + '" role="img" aria-label="' + esc(o.label || '') + '"><div class="meter-fill' + (o.gain ? ' gainf' : '') + '" style="width:' + (clamp01(p) * 100).toFixed(1) + '%"></div>' + (o.tick != null ? '<div class="meter-tick" style="left:' + (clamp01(o.tick) * 100).toFixed(1) + '%"></div>' : '') + '</div>';
  }
  function chip(label, icon, attrs) { return '<button class="chip" type="button" ' + attrs + '><span>' + (icon ? ico(icon, 18) : '') + label + '</span></button>'; }
  function infoBtn(sheet, label) { return '<button class="info-btn" type="button" data-action="sheet" data-sheet="' + sheet + '" aria-label="' + esc(label) + '">' + ico('info', 20) + '</button>'; }
  function kv(l, v) { return '<div class="kv"><span>' + l + '</span><span class="num">' + v + '</span></div>'; }

  /* ---------- Pantallas ---------- */
  function digits(n) { var s = pad2(n); return '<span class="d">' + s[0] + '</span><span class="d">' + s[1] + '</span>'; }
  function levelOf(s) {
    var set = S.settings;
    return !set.alertOn ? (s.daysInSession >= s.marginTotal * 0.8 ? 'alert' : 'ok')
      : s.daysInSession >= set.alertDays ? 'alert' : s.daysInSession >= set.alertDays * 0.75 ? 'warn' : 'ok';
  }
  var LEVEL = { ok: ['Tranquilo', 'checkc'], warn: ['Atención', 'alertc'], alert: ['Alerta', 'warn'] };
  function limitRow(lbl, lost, lim) {
    var p = Math.min(1, lost / lim), cls = lost >= lim ? 'alert' : p > 0.7 ? 'warn' : 'ok';
    return '<div class="kvm"><div class="kv"><span>Perdido en ' + lbl + '</span><span class="num">' + money(lost) + ' de ' + money(lim) + '</span></div>' + meter(p, { risk: cls, label: 'Perdido en ' + lbl + ': ' + money(lost) + ' de ' + money(lim) }) + '</div>';
  }
  function breachInfo(s) {
    var set = S.settings, wk = lossWindow(7), mo = lossWindow(30), out = { wk: wk, mo: mo, week: false, month: false };
    out.week = set.weekLimit > 0 && wk + s.stake > set.weekLimit;
    out.month = set.monthLimit > 0 && mo + s.stake > set.monthLimit;
    return out;
  }

  function renderHoy() {
    var s = st(), isToday = S.cursor >= lastIdx, date = nextDateAfter(S.cursor);
    var logged = S.log[date], set = S.settings;
    var gap = s.goal - s.cap, lo = s.cap - 2 * gap, span = s.goal - lo;
    var pos = clamp01((s.balance - lo) / span), capPos = (s.cap - lo) / span;
    var daysPct = Math.min(1, s.daysInSession / Math.max(1, s.marginTotal));
    var alertPos = Math.min(1, set.alertDays / Math.max(1, s.marginTotal));
    var level = levelOf(s), br = breachInfo(s), longSess = set.alertOn && s.daysInSession >= set.alertDays;
    var played = logged && logged.played, skipped = logged && logged.played === false;

    var h = '<div class="datebar"><span>' + ico('calendar', 18) + '<b>' + longDate(date) + '</b></span><span>' + ico('clock', 18) + 'Cierra ' + closeTime(date) + '</span></div>';

    h += '<div class="plate" role="group" aria-label="Jugada del día"><div class="plate-num"><p class="plate-lab">' + (isToday ? 'Jugá el' : 'Jugabas el') + '</p>';
    h += '<div class="plate-digits num" id="digits" aria-label="' + s.nextPick + '">' + digits(s.nextPick) + '</div></div><div class="plate-sep" aria-hidden="true"></div>';
    h += '<div class="plate-stake"><p class="plate-lab">Apostá' + infoBtn('stake', 'Cómo se calcula la apuesta') + '</p><p class="plate-money num"><span class="cur">RD$</span>' + int(s.stake) + '</p></div></div>';

    h += '<div class="strip" role="group" aria-label="Qué pasa con esta apuesta"><div class="cell"><span class="cell-v">' + sm(s.stake * 59) + '</span><span class="cell-l">si sale el 1.º</span></div>';
    h += '<div class="cell"><span class="cell-v">' + sm(-s.stake) + '</span><span class="cell-l">si no sale</span></div></div>';

    if (br.week || br.month) h += '<button class="alertrow alert" type="button" data-action="sheet" data-sheet="risk">' + ico('warn', 22) + '<span>' + (br.week && br.month ? 'Pasa tus límites de pérdida' : br.week ? 'Pasa tu límite semanal' : 'Pasa tu límite mensual') + '</span>' + ico('chev', 20) + '</button>';
    if (longSess) h += '<button class="alertrow alert" type="button" data-action="sheet" data-sheet="risk">' + ico('hourglass', 22) + '<span>Sesión larga: ' + s.daysInSession + ' días</span>' + ico('chev', 20) + '</button>';

    if (isToday) {
      h += '<div class="btn-row"><button class="btn ' + (played ? 'filled pressed' : 'sun') + '" data-action="played" type="button" aria-pressed="' + !!played + '">' + ico('check', 20) + (played ? 'Apostado' : 'Ya aposté') + '</button>';
      h += '<button class="btn outlined' + (skipped ? ' pressed' : '') + '" data-action="skipped" type="button" aria-pressed="' + !!skipped + '">' + ico('x', 20) + (skipped ? 'No jugaste' : 'Hoy no jugué') + '</button></div>';
    }

    h += '<div class="tiles">';
    h += '<button class="tile" type="button" data-action="sheet" data-sheet="session"><span class="tile-h">' + ico('flag', 20) + 'Sesión ' + s.session + ico('chev', 18) + '</span>';
    h += '<span class="tile-v num">Faltan ' + money(Math.max(0, s.goal - s.balance)) + '</span>';
    h += meter(pos, { gain: s.balance >= s.cap, tick: capPos, label: 'Saldo ' + money(s.balance) + ' de una meta de ' + money(s.goal) + '. Empezaste con ' + money(s.cap) + '.' }) + '</button>';
    h += '<button class="tile" type="button" data-action="sheet" data-sheet="risk"><span class="tile-h">' + ico('shield', 20) + 'Riesgo' + ico('chev', 18) + '</span>';
    h += '<span class="tile-v"><span class="status ' + level + '">' + ico(LEVEL[level][1], 20) + LEVEL[level][0] + '</span></span>';
    h += meter(daysPct, { risk: level, tick: set.alertOn ? alertPos : null, label: s.daysInSession + ' días en la sesión de unos ' + s.marginTotal + ' que aguanta el capital sin acertar el 1.º' }) + '</button></div>';

    h += '<p class="foot">Repasa el pasado, no garantiza el futuro.<br><a class="linkbtn" href="tel:8092001400">' + ico('phone', 18) + 'Línea de Leidsa 809-200-1400</a></p>';
    setHTML($('#screen-hoy'), h);
    var dg = $('#digits');
    if (dg && S.lastPick !== null && S.lastPick !== s.nextPick) dg.classList.add('roll');
    S.lastPick = s.nextPick;
  }

  function renderResultado() {
    var c = S.cursor, r = rp.rows[c], s = st();
    var closedSess = r.closed ? rp.sessions.filter(function (x) { return x.endIdx === c; })[0] : null;
    var h = '<div class="datebar"><span>' + ico('calendar', 18) + '<b>' + longDate(r.date) + '</b></span>' + (c >= lastIdx ? '<span>' + ico('history', 18) + 'Último sorteo</span>' : '') + '</div>';
    h += '<div class="balls" role="list" aria-label="Números que salieron">';
    for (var i = 0; i < 3; i++) {
      var mine = r.n[i] === r.pick;
      h += '<div class="ball' + (mine ? ' mine' : '') + '" role="listitem"' + (mine ? ' aria-label="' + pad2(r.n[i]) + ', tu número"' : '') + '><div class="ball-c num">' + pad2(r.n[i]) + (mine ? '<span class="ball-badge">' + ico('star', 16) + '</span>' : '') + '</div><span class="ball-pos">' + ord(i + 1) + '</span></div>';
    }
    h += '</div>';
    h += '<div class="hero-block"><div class="verdict' + (r.hit ? ' ok' : '') + '" role="status">' + ico(r.hit ? 'checkc' : 'xc', 22) + (r.hit ? 'Ganaste · ' + ord(r.hit) : 'No salió') + '</div>';
    h += '<p class="small muted">Tu número: <b class="num" style="color:var(--ink)">' + pad2(r.pick) + '</b></p>';
    h += '<p class="hero-money num">' + sm(r.net) + '</p>';
    h += '<p class="small muted">Apostaste ' + money(r.stake) + ' · Cobraste ' + money(r.prize) + '</p></div>';

    h += '<div class="list">';
    if (closedSess) {
      var goal = closedSess.outcome === 'goal';
      h += '<div class="li hl"><span class="li-lead">' + ico('flag', 24) + '</span><div class="li-main"><span class="li-t"><b>Sesión ' + closedSess.id + ' cerrada</b></span><span class="li-s">' + (goal ? 'Meta cumplida' : 'Sesión perdida') + ' · ' + closedSess.draws + ' sorteos</span></div><span class="li-end">' + sm(closedSess.net) + '</span></div>';
      h += '<div class="li"><span class="li-lead">' + ico('wallet', 24) + '</span><div class="li-main"><span class="li-t">Patrimonio</span><span class="li-s">Arranca la sesión ' + s.session + '</span></div><span class="li-end num">' + money(s.wealth) + '</span></div>';
    } else {
      var gap = s.goal - s.cap, lo = s.cap - 2 * gap, pos = clamp01((s.balance - lo) / (s.goal - lo));
      h += '<div class="li"><span class="li-lead">' + ico('flag', 24) + '</span><div class="li-main"><span class="li-t">Sesión ' + s.session + ' · día ' + s.daysInSession + '</span><span class="li-s">Faltan ' + money(Math.max(0, s.goal - s.balance)) + ' para la meta</span>' + meter(pos, { gain: s.balance >= s.cap, tick: (s.cap - lo) / (s.goal - lo), label: 'Saldo ' + money(s.balance) + ' de una meta de ' + money(s.goal) }) + '</div><span class="li-end num">' + money(s.balance) + '</span></div>';
    }
    var lg = S.log[r.date];
    h += '<div class="li"><span class="li-lead">' + ico(lg ? (lg.played ? 'checkc' : 'xc') : 'ticket', 24) + '</span><div class="li-main"><span class="li-t">Tu registro</span></div><span class="li-end">' + (lg ? (lg.played ? 'Apostaste ' + money(lg.stake) : 'No jugaste') : '<span class="muted" style="font-weight:400">Sin anotar</span>') + '</span></div>';
    h += '</div>';

    h += '<div class="travel"><div class="travel-h"><h2 class="lab lab-row" style="font-size:13px;gap:8px">' + ico('history', 18) + 'Viajar en el tiempo</h2>' + infoBtn('travel', 'Cómo funciona viajar en el tiempo') + '</div>';
    h += '<div class="scrub-row"><button class="icon-btn" data-action="sim-prev" type="button" aria-label="Sorteo anterior"' + (c <= 0 ? ' disabled' : '') + '>' + ico('prev', 24) + '</button>';
    h += '<input id="scrub" type="range" min="0" max="' + lastIdx + '" value="' + c + '" aria-label="Sorteo del ' + dmy(r.date) + '" aria-valuetext="' + longDate(r.date) + ', sorteo ' + (c + 1) + ' de ' + (lastIdx + 1) + '">';
    h += '<button class="fab" data-action="sim-next" type="button" aria-label="Simular siguiente sorteo"' + (c >= lastIdx ? ' disabled' : '') + '>' + ico('next', 24) + '</button></div>';
    h += '<p class="small muted centered" id="scrub-date">' + dmy(r.date) + ' · sorteo ' + (c + 1) + ' de ' + (lastIdx + 1) + '</p>';
    h += '<div class="chips" style="justify-content:center">' + chip('Meta cumplida', 'flag', 'data-action="jump-goal"') + chip('Sesión larga', 'hourglass', 'data-action="jump-long"') + (c < lastIdx ? chip('Hoy', 'calendar', 'data-action="back-today"') : '') + '</div></div>';
    setHTML($('#screen-resultado'), h);
  }

  /* ----- Rendimiento ----- */
  function sparkSvg() {
    var rows = rp.rows, n = rows.length, c = S.cursor, W = 360, H = 112, T = 8, B = 22, X0 = 4, X1 = W - 4;
    var t0 = parse(rows[0].date).getTime(), t1 = parse(rows[n - 1].date).getTime(), ymax = 0, i;
    for (i = 0; i < n; i++) if (rows[i].wealth > ymax) ymax = rows[i].wealth;
    var top = ymax * 1.05 || 1;
    var x = function (k) { return X0 + (parse(rows[k].date).getTime() - t0) / (t1 - t0) * (X1 - X0); };
    var y = function (v) { return T + (1 - v / top) * (H - T - B); };
    var stride = Math.max(1, Math.floor(n / 500)), solid = '', faint = '';
    for (i = 0; i < n; i += stride) {
      var p = x(i).toFixed(1) + ' ' + y(rows[i].wealth).toFixed(1);
      if (i <= c) solid += (solid ? 'L' : 'M') + p; else faint += (faint ? 'L' : 'M') + p;
    }
    var cx = x(c), cy = y(rows[c].wealth);
    solid += (solid ? 'L' : 'M') + cx.toFixed(1) + ' ' + cy.toFixed(1);
    if (c < n - 1) faint = 'M' + cx.toFixed(1) + ' ' + cy.toFixed(1) + 'L' + faint.slice(1);
    var x0 = x(0).toFixed(1), base = y(0).toFixed(1);
    var area = solid + 'L' + cx.toFixed(1) + ' ' + base + 'L' + x0 + ' ' + base + 'Z';
    var y0 = rows[0].date.slice(0, 4), y1 = rows[n - 1].date.slice(0, 4);
    var sum = 'Patrimonio de ' + money(rp.post[0].pocket) + ' a ' + money(rows[c].wealth) + ' entre ' + dmy(rows[0].date) + ' y ' + dmy(rows[c].date) + '.';
    return '<svg class="spark" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + sum + '"><line class="base" x1="' + X0 + '" x2="' + X1 + '" y1="' + base + '" y2="' + base + '"/>' +
      '<path class="area" d="' + area + '"/><path class="line-f" d="' + faint + '"/><path class="line-w" d="' + solid + '"/><circle class="cur" cx="' + cx.toFixed(1) + '" cy="' + cy.toFixed(1) + '" r="5.5"/>' +
      '<text x="' + X0 + '" y="' + (H - 4) + '">' + y0 + '</text><text x="' + X1 + '" y="' + (H - 4) + '" text-anchor="end">' + y1 + '</text></svg>';
  }

  function renderRendimiento() {
    var s = st(), sum = E.summary(rp, S.cursor), gain = s.wealth - s.pocket, g = pct(gain / s.pocket * 100);
    var h = '<div class="hero"><div class="lab-row lab"><span>Patrimonio histórico</span>' + infoBtn('perf', 'Detalle del rendimiento') + '</div>';
    h += '<p class="hero-fig num">' + money(s.wealth) + '</p>';
    h += '<div class="delta"><span class="pill ' + (gain >= 0 ? 'gain' : 'loss') + '">' + arrow(gain) + g + '</span><span>sobre tus ' + money(s.pocket) + '</span></div></div>';
    h += sparkSvg();
    h += '<div class="strip stats" role="group" aria-label="Resumen de sesiones"><div class="cell">' + ico('flag', 20) + '<span class="cell-v num">' + sum.goals + '</span><span class="cell-l">metas</span></div>';
    h += '<div class="cell">' + ico('shield', 20) + '<span class="cell-v num">' + sum.ruins + '</span><span class="cell-l">quiebras</span></div>';
    h += '<div class="cell">' + ico('timer', 20) + '<span class="cell-v num">' + Math.round(sum.avg) + '</span><span class="cell-l">días por meta</span></div></div>';

    h += '<div class="seg" role="tablist" aria-label="Detalle">';
    [['anos', 'Años'], ['sesiones', 'Sesiones'], ['historial', 'Historial']].forEach(function (t) { h += '<button role="tab" type="button" data-action="rtab" data-v="' + t[0] + '" aria-selected="' + (S.rendTab === t[0]) + '">' + t[1] + '</button>'; });
    h += '</div><div id="rend-detail" role="tabpanel"></div>';
    setHTML($('#screen-rendimiento'), h);
    renderDetail();
  }

  function renderDetail() {
    var el = $('#rend-detail'), h = '', i;
    if (!el) return;
    if (S.rendTab === 'anos') {
      var ys = E.yearsTo(rp, S.cursor), cy = rp.rows[S.cursor].date.slice(0, 4);
      h = '<ul class="list" aria-label="Patrimonio al cierre de cada año">';
      for (i = ys.length - 1; i >= 0; i--) {
        var y = ys[i];
        h += '<li class="li"><div class="li-main"><span class="li-t"><b>' + y.year + '</b>' + (String(y.year) === cy && S.cursor >= lastIdx ? '<span class="tag dim">en curso</span>' : '') + '</span><span class="li-s num">' + money(y.end) + (y.goals ? ' · ' + y.goals + (y.goals === 1 ? ' meta' : ' metas') : '') + '</span></div>';
        h += '<span class="li-end"><span class="signed ' + (y.growth >= 0 ? 'gain' : 'loss') + '">' + arrow(y.growth) + pct(y.growth) + '</span></span></li>';
      }
      h += '</ul>';
    } else if (S.rendTab === 'sesiones') {
      var s = st(), list = rp.sessions.filter(function (x) { return x.endIdx <= S.cursor; });
      h = '<ul class="list" aria-label="Una fila por sesión">';
      if (s.openSession) h += '<li class="li hl"><span class="li-lead">' + ico('flag', 24) + '</span><div class="li-main"><span class="li-t"><b>Sesión ' + s.session + '</b><span class="tag dim">en curso</span></span><span class="li-s">' + s.daysInSession + ' días</span></div><span class="li-end">' + sm(s.balance - s.cap) + '</span></li>';
      for (i = list.length - 1; i >= 0; i--) {
        var x = list[i];
        h += '<li class="li"><span class="li-lead">' + ico(x.outcome === 'ruin' ? 'xc' : 'checkc', 24) + '</span><div class="li-main"><span class="li-t"><b>Sesión ' + x.id + '</b>' + (x.outcome === 'ruin' ? '<span class="tag">quiebra</span>' : '') + '</span><span class="li-s num">' + dmy(x.end) + ' · ' + x.draws + ' días</span></div><span class="li-end">' + sm(x.net) + '</span></li>';
      }
      h += '</ul>';
    } else {
      h = '<div style="display:flex;flex-direction:column;gap:8px"><label class="field">' + ico('search', 22) + '<span class="sr">Buscar en el historial</span><input id="hq" type="search" inputmode="search" autocomplete="off" placeholder="Fecha, número o «meta»" value="' + esc(S.histQ) + '"></label>';
      h += '<div class="chips" role="group" aria-label="Filtro">';
      [['all', 'Todos', 'history'], ['prize', 'Con premio', 'star'], ['goal', 'Metas', 'flag']].forEach(function (f) { h += '<button class="chip" type="button" data-action="hfilter" data-v="' + f[0] + '" aria-pressed="' + (S.histFilter === f[0]) + '"><span>' + ico(f[2], 18) + f[1] + '</span></button>'; });
      h += '</div><p class="small muted" id="hcount" role="status" style="padding:0 4px"></p><ul class="list hist" id="hlist"></ul><button class="btn tonal block" id="hmore" data-action="hmore" type="button" hidden>Ver más</button></div>';
    }
    setHTML(el, h);
    if (S.rendTab === 'historial') renderHist();
  }

  function renderHist() {
    var q = S.histQ.trim().toLowerCase().split(/\s+/).filter(Boolean), out = [], i;
    for (i = S.cursor; i >= 0; i--) {
      var r = rp.rows[i];
      if (S.histFilter === 'prize' && !r.hit) continue;
      if (S.histFilter === 'goal' && r.closed !== 'goal') continue;
      if (q.length) {
        var d = parse(r.date), hay = [r.date, dmy(r.date), MONTHS[d.getUTCMonth()], DAYS[d.getUTCDay()], r.n.map(pad2).join(' '), pad2(r.pick), r.hit ? 'premio acerté ' + ord(r.hit) + ' ' + r.hit + 'er' : 'sin premio no salió', r.closed ? 'meta cierre cumplida' : '', 'sesión ' + r.session].join(' ').toLowerCase();
        var ok = true;
        for (var k = 0; k < q.length; k++) if (hay.indexOf(q[k]) < 0) { ok = false; break; }
        if (!ok) continue;
      }
      out.push(r);
    }
    var shown = out.slice(0, S.histShown), h = '';
    shown.forEach(function (r) {
      var d = parse(r.date);
      h += '<li class="li"><span class="dt"><b>' + d.getUTCDate() + '</b>' + MONTHS[d.getUTCMonth()].slice(0, 3) + ' ' + String(d.getUTCFullYear()).slice(2) + '</span>';
      h += '<div class="li-main"><span class="li-t num"><b>' + r.n.map(pad2).join(' · ') + '</b>' + (r.closed ? '<span class="tag">' + (r.closed === 'goal' ? 'meta' : 'quiebra') + '</span>' : '') + '</span>';
      h += '<span class="li-s" style="display:flex;align-items:center;gap:4px">' + ico(r.hit ? 'checkc' : 'xc', 14) + (r.hit ? 'Ganaste · ' + ord(r.hit) : 'No salió') + ' · tu ' + pad2(r.pick) + '</span></div>';
      h += '<span class="li-end">' + sm(r.net) + '</span></li>';
    });
    setHTML($('#hlist'), h || '<li class="empty">' + ico('search', 28) + 'No hay sorteos así. Probá con otra fecha o número.</li>');
    $('#hcount').textContent = out.length + ' sorteos' + (q.length || S.histFilter !== 'all' ? '' : ' desde ' + dmy(rp.rows[0].date));
    $('#hmore').hidden = out.length <= shown.length;
    $('#hmore').textContent = 'Ver más (' + (out.length - shown.length) + ')';
  }

  /* ----- Ajustes ----- */
  function stepper(key, icon, label, sub, val) {
    return '<div class="li" data-row="' + key + '"><span class="li-lead">' + ico(icon, 24) + '</span><div class="li-main"><span class="li-t" id="l-' + key + '">' + label + '</span>' + (sub ? '<span class="li-s">' + sub + '</span>' : '') + '</div><div class="stepper"><button type="button" data-action="step" data-k="' + key + '" data-d="-1" aria-label="Bajar ' + label + '"><span>' + ico('minus', 18) + '</span></button><input type="text" inputmode="decimal" data-input="' + key + '" aria-labelledby="l-' + key + '" value="' + val + '"><button type="button" data-action="step" data-k="' + key + '" data-d="1" aria-label="Subir ' + label + '"><span>' + ico('plus', 18) + '</span></button></div></div>';
  }
  function sw(key, icon, label, on) {
    return '<div class="li" data-row="' + key + '"><span class="li-lead">' + ico(icon, 24) + '</span><div class="li-main"><span class="li-t" id="l-' + key + '">' + label + '</span></div><button class="switch" role="switch" type="button" aria-checked="' + on + '" aria-labelledby="l-' + key + '" data-action="switch" data-k="' + key + '"><svg class="sw-check" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3 8.5 3.2 3L13 4.5"/></svg></button></div>';
  }
  function navRow(icon, label, sub, action, extra) {
    return '<button class="li" type="button" data-action="' + action + '" ' + (extra || '') + '><span class="li-lead">' + ico(icon, 24) + '</span><div class="li-main"><span class="li-t">' + label + '</span>' + (sub ? '<span class="li-s">' + sub + '</span>' : '') + '</div><span class="li-end">' + ico('chev', 20) + '</span></button>';
  }
  function gfmt(g) { return (g * 100).toFixed(1).replace('.', ',').replace(',0', ''); }
  function renderAjustes() {
    var s = S.settings, h = '';
    h += '<div class="group"><div class="g-head"><h2>Estrategia</h2>' + infoBtn('strategy', 'Cómo funciona la estrategia') + '</div><div class="list">';
    h += stepper('capital', 'wallet', 'Capital inicial', 'Desde enero de 2019', int(s.capital));
    h += stepper('goalPct', 'target', 'Meta por sesión', '', gfmt(s.goalPct) + ' %');
    h += sw('reinvest', 'repeat', 'Reinvertir todo', s.reinvest);
    h += '<div class="li" id="preview" role="status" aria-live="polite"></div></div><div id="goal-warn"></div></div>';

    h += '<div class="group"><div class="g-head"><h2>Cuidate</h2>' + infoBtn('care', 'Cómo funcionan los límites') + '</div><div class="list">';
    h += stepper('weekLimit', 'week', 'Límite semanal', 'RD$ · 0 = sin límite', int(s.weekLimit));
    h += stepper('monthLimit', 'month', 'Límite mensual', 'RD$ · 0 = sin límite', int(s.monthLimit));
    h += sw('alertOn', 'bell', 'Alerta de sesión larga', s.alertOn);
    h += stepper('alertDays', 'hourglass', 'Días de alerta', '', s.alertDays);
    h += navRow('help', 'Juego responsable', 'Ayuda 809-200-1400', 'sheet', 'data-sheet="resp"');
    h += '</div></div>';

    h += '<div class="group"><div class="g-head"><h2>Apariencia</h2></div><div class="list"><div class="li"><span class="li-lead">' + ico('sun', 24) + '</span><div class="li-main"><span class="li-t">Tema</span></div><div class="seg icons" role="radiogroup" aria-label="Tema">';
    [['auto', 'auto', 'Automático'], ['light', 'sun', 'Claro'], ['dark', 'moon', 'Oscuro']].forEach(function (t) { h += '<button type="button" role="radio" aria-checked="' + (S.themePref === t[0]) + '" aria-label="' + t[2] + '" data-action="theme" data-v="' + t[0] + '">' + ico(t[1], 22) + '</button>'; });
    h += '</div></div></div></div>';

    h += '<div class="group"><div class="g-head"><h2>Datos</h2></div><div class="list">';
    h += navRow('db', 'Sorteos reales', D.draws.length.toLocaleString('en-US') + ' · desde ' + dmy(D.meta.first_draw), 'sheet', 'data-sheet="number"');
    h += '<div class="li"><span class="li-lead" id="engine-ico"></span><div class="li-main"><span class="li-t">Motor verificado</span><span class="li-s" id="engine-ok"></span></div></div>';
    h += '<button class="li" type="button" data-action="reset"><span class="li-lead">' + ico('refresh', 24) + '</span><div class="li-main"><span class="li-t">Restablecer ajustes</span></div></button></div></div>';
    h += '<p class="foot">Repasa el pasado, no garantiza el futuro.</p>';
    setHTML($('#screen-ajustes'), h);
    updateAjustesLive();
  }
  function updateAjustesLive() {
    var el = $('#preview'); if (!el) return;
    var sum = E.summary(rp, rp.rows.length - 1), s = S.settings, def = isDefault();
    setHTML(el, '<span class="li-lead">' + ico('trend', 24) + '</span><div class="li-main"><span class="li-t">Resultado con estos ajustes</span><span class="li-s">' + sum.goals + ' metas · ' + sum.ruins + ' quiebras' + (sum.ruins ? ' · puesto ' + money(rp.pocket) : '') + '</span><span class="li-s" style="display:flex;align-items:center;gap:4px;color:' + (def ? 'var(--gain)' : 'var(--warn)') + '">' + ico(def ? 'checkc' : 'alertc', 14) + (def ? 'Verificado' : 'Distinto de lo verificado') + '</span></div><span class="li-end num">' + money(rp.finalWealth) + '</span>');
    var w = '';
    if (s.goalPct > 0.05) w = '<div class="callout warn compact" role="alert">' + ico('warn', 20) + 'Más de 5 % trae quiebras.</div>';
    else if (s.goalPct === 0.05) w = '<div class="callout compact">' + ico('info', 20) + '5 % es el borde: más trae quiebras.</div>';
    setHTML($('#goal-warn'), w);
    var ar = document.querySelector('[data-row="alertDays"]'); if (ar) ar.hidden = !s.alertOn;
    if (engineOk) {
      setHTML($('#engine-ico'), ico(engineOk.ok ? 'checkc' : 'xc', 24));
      $('#engine-ok').textContent = (engineOk.ok ? 'Coincide con Python' : 'No coincide con Python') + ' · ' + engineOk.n.toLocaleString('en-US') + ' sorteos';
    }
  }

  /* ---------- Detalle en hojas ---------- */
  function sheetHtml(k) {
    var s = st(), set = S.settings, br, h = '';
    if (k === 'stake') {
      return kv('Si sale 1.º (×60)', sm(s.stake * 59)) + kv('Si sale 2.º (×8)', sm(s.stake * 7)) + kv('Si sale 3.º (×4)', sm(s.stake * 3)) + kv('Si no sale', sm(-s.stake)) +
        '<ol><li>Meta de la sesión: <b>' + money(s.goal) + '</b> (capital × ' + (1 + set.goalPct).toFixed(3).replace(/0+$/, '').replace('.', ',') + ').</li>' +
        '<li>Apostás lo justo para llegar a la meta si sale el 1.º: (meta − saldo) ÷ 59.</li>' +
        '<li>Si no sale nada, la apuesta crece. El capital aguanta unos <b>' + s.marginTotal + '</b> sorteos sin 1.º.</li>' +
        '<li>Al cerrar la meta, ' + (set.reinvest ? 'la próxima sesión arranca con todo tu patrimonio' : 'la próxima sesión vuelve al capital fijo') + '.</li></ol>';
    }
    if (k === 'session') {
      var diff = s.balance - s.cap;
      return kv('Saldo', money(s.balance)) + kv('Capital', money(s.cap)) + kv('Meta (+' + gfmt(set.goalPct) + ' %)', money(s.goal)) + kv('Faltan', money(Math.max(0, s.goal - s.balance))) + kv('Frente al capital', diff === 0 ? 'Sesión nueva' : sm(diff)) +
        '<p class="note">' + (diff < 0 ? 'Es normal estar por debajo del capital mientras no sale el 1.º.' : 'Cada sorteo suma un día a la sesión.') + '</p>';
    }
    if (k === 'risk') {
      br = breachInfo(s);
      if (br.week) h += '<div class="callout alert">' + ico('warn', 20) + '<div>Esta apuesta pasa tu límite semanal de ' + money(set.weekLimit) + '.</div></div>';
      if (br.month) h += '<div class="callout alert">' + ico('warn', 20) + '<div>Esta apuesta pasa tu límite mensual de ' + money(set.monthLimit) + '.</div></div>';
      if (set.alertOn && s.daysInSession >= set.alertDays) h += '<div class="callout alert">' + ico('hourglass', 20) + '<div>La sesión lleva ' + s.daysInSession + ' días; tu alerta es de ' + set.alertDays + '.</div></div>';
      h += kv('Días en la sesión', s.daysInSession + ' de ~' + s.marginTotal) + (set.alertOn ? kv('Tu alerta', set.alertDays + ' días') : '') + kv('Margen sin 1.º', '~' + s.marginLeft + ' sorteos');
      if (set.weekLimit > 0) h += limitRow('7 días', br.wk, set.weekLimit);
      if (set.monthLimit > 0) h += limitRow('30 días', br.mo, set.monthLimit);
      return h + '<p class="note">Decidís vos si jugás: la app te avisa, no te frena.</p>';
    }
    if (k === 'perf') {
      var sum = E.summary(rp, S.cursor), gain = s.wealth - s.pocket, worst = null;
      for (var wi = 0; wi <= S.cursor; wi++) { var wr = rp.rows[wi], q = wr.balance / wr.cap; if (!worst || q < worst.q) worst = { q: q, r: wr }; }
      h = kv('Plata tuya puesta', money(s.pocket)) + kv('Ganancia', sm(gain) + ' · ×' + (s.wealth / s.pocket).toFixed(2).replace('.', ',')) + (s.openSession ? kv('Sesión abierta', sm(s.balance - s.cap)) : '') +
        kv('Días por meta (prom.)', sum.avg.toFixed(1).replace('.', ',')) + kv('Mediana · máximo', sum.median + ' · ' + sum.max + ' días');
      if (worst && worst.q < 0.5) h += '<div class="callout warn">' + ico('alertc', 20) + '<div>Peor momento: ' + dmy(worst.r.date) + '. La sesión ' + worst.r.session + ' llegó a ' + money(worst.r.balance) + ' (' + Math.round(worst.q * 100) + ' % de su capital) antes de cerrar la meta.</div></div>';
      return h + '<p class="note">Es lo que habría pasado, no una promesa.</p>';
    }
    if (k === 'travel') return '<p class="note">Cada paso es un sorteo real de Leidsa. <b>Todas las pantallas se mueven con vos.</b> Tocá el botón de siguiente para simular el próximo sorteo.</p>';
    if (k === 'strategy') return '<ol><li><b>Capital</b>: con cuánto empezás el 1 de enero de 2019.</li><li><b>Meta</b>: cuánto tiene que crecer el saldo para cerrar la sesión.</li><li><b>Reinvertir</b>: al cerrar una meta, la próxima sesión arranca con todo tu patrimonio.</li></ol><p class="note">Con una meta de 5,5 % la estrategia pasó de cero quiebras a una.</p>';
    if (k === 'care') return '<ol><li><b>Límites</b>: te avisan en «Hoy» si la apuesta pasa lo que elegiste perder en 7 o 30 días.</li><li><b>Alerta</b>: se enciende cuando la sesión pasa los días que elegís. Por defecto 150.</li></ol>';
    if (k === 'resp') return '<p class="note">Esta app <b>repasa el pasado</b>. No garantiza nada para el futuro.</p>' + kv('El juego devuelve', 'RD$ 0,72 por peso') + kv('Entre 2011 y 2018', '1 quiebra') +
      '<p class="note">Jugá solo plata que podés perder. Si el juego deja de ser un juego, hablar ayuda.</p><a class="btn filled block" href="tel:8092001400">' + ico('phone', 20) + 'Llamar al 809-200-1400</a>';
    if (k === 'number') return kv('Sorteos', D.draws.length.toLocaleString('en-US')) + kv('Desde', dmy(D.meta.first_draw)) + kv('Hasta', dmy(D.meta.last_draw)) + kv('Paga', '60 / 8 / 4 por peso') +
      '<p class="note">El número es el de más 1.º puestos, con memoria decreciente (vida media ' + D.meta.half_life + ' sorteos). Es un repaso del pasado, no una predicción.</p>';
    return '';
  }
  var SHEET_TITLES = { stake: 'Cómo se calcula', session: 'Sesión', risk: 'Riesgo', perf: 'Rendimiento', travel: 'Viajar en el tiempo', strategy: 'Estrategia', care: 'Cuidate', resp: 'Juego responsable', number: 'Datos y número' };

  /* ---------- Navegación y cursor ---------- */
  function show(tab, push) {
    if (!TITLES[tab]) tab = 'hoy';
    S.tab = tab;
    document.querySelectorAll('.screen').forEach(function (el) { el.hidden = el.dataset.screen !== tab; });
    document.querySelectorAll('.nav-item').forEach(function (b) { if (b.dataset.go === tab) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    $('#screen-title').textContent = TITLES[tab];
    if (S.dirty[tab]) { ({ hoy: renderHoy, resultado: renderResultado, rendimiento: renderRendimiento })[tab](); S.dirty[tab] = 0; }
    $('#main').scrollTop = 0;
    if (push && location.hash !== '#' + tab) { try { history.pushState(null, '', '#' + tab); } catch { location.hash = tab; } }
  }
  function setCursor(c) {
    S.cursor = Math.max(0, Math.min(lastIdx, c));
    S.dirty = { hoy: 1, resultado: 1, rendimiento: 1 };
    var past = S.cursor < lastIdx, tb = $('#timebar');
    tb.hidden = !past;
    $('#timebar-text').textContent = past ? 'Viendo el ' + dmy(rp.rows[S.cursor].date) : '';
    show(S.tab, false);
  }
  function jump(kind) {
    var c = S.cursor, goals = rp.sessions.filter(function (x) { return x.outcome === 'goal'; }), t = null, i;
    if (kind === 'goal') {
      for (i = 0; i < goals.length; i++) if (goals[i].endIdx - 1 > c) { t = goals[i].endIdx - 1; break; }
      if (t === null && goals.length) t = goals[0].endIdx - 1;
    } else {
      var best = null;
      rp.sessions.forEach(function (x) { if (x.outcome === 'goal' && (!best || x.draws > best.draws)) best = x; });
      if (best) t = best.startIdx + Math.min(best.draws - 2, S.settings.alertDays - 1);
    }
    if (t !== null) { setCursor(t); toast(kind === 'goal' ? 'Tocá siguiente y mirá cómo se cumple la meta.' : 'Mirá la alerta en «Hoy».'); }
  }

  /* ---------- Feedback ---------- */
  var snackTimer = null, snackFn = null;
  function toast(text, actionLabel, fn) {
    $('#snack-text').textContent = text;
    var a = $('#snack-action'); a.hidden = !actionLabel; if (actionLabel) a.textContent = actionLabel;
    snackFn = fn || null; $('#snackbar').hidden = false;
    clearTimeout(snackTimer); snackTimer = setTimeout(function () { $('#snackbar').hidden = true; }, 5200);
  }
  var sheetOpener = null;
  function openSheet(key, opener) {
    $('#sheet-title').textContent = SHEET_TITLES[key] || ''; setHTML($('#sheet-body'), sheetHtml(key));
    $('#sheet').hidden = false; $('#scrim').hidden = false; sheetOpener = opener || null; $('#sheet-close').focus();
  }
  function closeSheet() { $('#sheet').hidden = true; $('#scrim').hidden = true; if (sheetOpener && document.contains(sheetOpener) && sheetOpener.focus) sheetOpener.focus(); sheetOpener = null; }

  /* ---------- Eventos ---------- */
  function applySetting(k, v) {
    var s = S.settings;
    if (k === 'capital') s.capital = Math.max(1000, Math.round(v));
    else if (k === 'goalPct') s.goalPct = Math.max(0.01, Math.min(0.1, Math.round(v * 1000) / 1000));
    else if (k === 'weekLimit' || k === 'monthLimit') s[k] = Math.max(0, Math.round(v));
    else if (k === 'alertDays') s.alertDays = Math.max(10, Math.round(v));
    else s[k] = !!v;
    save('settings', s); recompute(); refreshInputs(); updateAjustesLive(); setCursor(S.cursor);
  }
  function refreshInputs() {
    var s = S.settings;
    document.querySelectorAll('[data-input]').forEach(function (i) {
      var k = i.dataset.input; i.value = k === 'goalPct' ? gfmt(s.goalPct) + ' %' : int(s[k]);
    });
  }
  var STEPS = { capital: 1000, goalPct: 0.005, weekLimit: 500, monthLimit: 1000, alertDays: 10 };
  function parseNum(t) { var v = parseFloat(String(t).replace(/[^\d,.-]/g, '').replace(/,(?=\d{3}\b)/g, '').replace(',', '.')); return isNaN(v) ? null : v; }

  document.addEventListener('click', function (ev) {
    var b = ev.target.closest('[data-action],[data-go]'); if (!b) { if (ev.target.id === 'scrim') closeSheet(); return; }
    if (b.dataset.go) { show(b.dataset.go, true); return; }
    var a = b.dataset.action, s = S.settings, date, prev;
    if (a === 'played' || a === 'skipped') {
      date = nextDateAfter(S.cursor); prev = S.log[date];
      if (prev && (a === 'played') === prev.played) { delete S.log[date]; } else S.log[date] = a === 'played' ? { played: true, stake: st().stake, pick: st().nextPick } : { played: false };
      save('log', S.log); S.dirty = { hoy: 1, resultado: 1, rendimiento: 1 }; renderHoy(); S.dirty.hoy = 0;
      var nowLog = S.log[date];
      toast(nowLog ? (nowLog.played ? 'Anotado: ' + money(nowLog.stake) + ' al ' + pad2(nowLog.pick) + '.' : 'Anotado: hoy no jugaste.') : 'Anotación borrada.', nowLog ? 'Deshacer' : null, function () { if (prev) S.log[date] = prev; else delete S.log[date]; save('log', S.log); S.dirty = { hoy: 1, resultado: 1, rendimiento: 1 }; show('hoy', false); });
      var f = $('[data-action="' + a + '"]'); if (f) f.focus();
    }
    else if (a === 'sim-next') { setCursor(S.cursor + 1); var nb = $('[data-action="sim-next"]'); if (nb && !nb.disabled) nb.focus(); }
    else if (a === 'sim-prev') { setCursor(S.cursor - 1); var pb = $('[data-action="sim-prev"]'); if (pb && !pb.disabled) pb.focus(); }
    else if (a === 'jump-goal' || a === 'jump-long') jump(a === 'jump-goal' ? 'goal' : 'long');
    else if (a === 'back-today') setCursor(lastIdx);
    else if (a === 'sheet') openSheet(b.dataset.sheet, b);
    else if (a === 'rtab') { S.rendTab = b.dataset.v; document.querySelectorAll('[data-action="rtab"]').forEach(function (t) { t.setAttribute('aria-selected', t === b); }); renderDetail(); }
    else if (a === 'hfilter') { S.histFilter = b.dataset.v; S.histShown = 40; document.querySelectorAll('[data-action="hfilter"]').forEach(function (t) { t.setAttribute('aria-pressed', t === b); }); renderHist(); }
    else if (a === 'hmore') { S.histShown += 60; renderHist(); }
    else if (a === 'step') { var k = b.dataset.k; applySetting(k, (k === 'goalPct' ? s.goalPct : s[k]) + STEPS[k] * +b.dataset.d); }
    else if (a === 'switch') { applySetting(b.dataset.k, !s[b.dataset.k]); b.setAttribute('aria-checked', s[b.dataset.k]); }
    else if (a === 'theme') { S.themePref = b.dataset.v; save('theme', S.themePref); applyTheme(); document.querySelectorAll('[data-action="theme"]').forEach(function (t) { t.setAttribute('aria-checked', t === b); }); }
    else if (a === 'reset') { $('#dialog').showModal(); }
  });
  document.addEventListener('change', function (ev) {
    var i = ev.target.closest('[data-input]'); if (!i) return;
    var v = parseNum(i.value), k = i.dataset.input;
    if (v === null) { refreshInputs(); return; }
    applySetting(k, k === 'goalPct' ? v / 100 : v);
  });
  document.addEventListener('input', function (ev) {
    if (ev.target.id === 'scrub') {
      var c = +ev.target.value; S.cursor = c; S.dirty = { hoy: 1, resultado: 0, rendimiento: 1 };
      $('#timebar').hidden = c >= lastIdx; $('#timebar-text').textContent = 'Viendo el ' + dmy(rp.rows[c].date);
      var lab = $('#scrub-date'); if (lab) lab.textContent = dmy(rp.rows[c].date) + ' · sorteo ' + (c + 1) + ' de ' + (lastIdx + 1);
      ev.target.setAttribute('aria-label', 'Sorteo del ' + dmy(rp.rows[c].date));
      ev.target.setAttribute('aria-valuetext', longDate(rp.rows[c].date) + ', sorteo ' + (c + 1) + ' de ' + (lastIdx + 1));
      clearTimeout(S.scrubT); S.scrubT = setTimeout(function () { S.dirty.resultado = 1; var f = document.activeElement === ev.target; renderResultado(); S.dirty.resultado = 0; var n = $('#scrub'); if (f && n) n.focus(); }, 140);
    } else if (ev.target.id === 'hq') { S.histQ = ev.target.value; S.histShown = 40; renderHist(); }
  });
  $('#theme-btn').addEventListener('click', function () { S.themePref = resolvedTheme() === 'dark' ? 'light' : 'dark'; save('theme', S.themePref); applyTheme(); if (S.tab === 'ajustes') renderAjustes(); });
  $('#timebar-back').addEventListener('click', function () { setCursor(lastIdx); });
  $('#snack-action').addEventListener('click', function () { if (snackFn) snackFn(); $('#snackbar').hidden = true; });
  $('#sheet-close').addEventListener('click', closeSheet);
  $('#dialog-no').addEventListener('click', function () { $('#dialog').close(); });
  $('#dialog-yes').addEventListener('click', function () { $('#dialog').close(); S.settings = Object.assign({}, DEFAULTS); save('settings', S.settings); recompute(); renderAjustes(); setCursor(S.cursor); toast('Ajustes restablecidos.'); });
  document.addEventListener('keydown', function (ev) {
    if ($('#sheet').hidden) return;
    if (ev.key === 'Escape') { closeSheet(); return; }
    if (ev.key === 'Tab') { /* el foco se queda dentro de la hoja mientras está abierta */
      var f = Array.prototype.slice.call($('#sheet').querySelectorAll('button, a[href], input')).filter(function (e) { return !e.disabled; });
      if (!f.length) return;
      var first = f[0], last = f[f.length - 1];
      if (ev.shiftKey && document.activeElement === first) { ev.preventDefault(); last.focus(); }
      else if (!ev.shiftKey && document.activeElement === last) { ev.preventDefault(); first.focus(); }
    }
  });
  window.addEventListener('popstate', function () { show((location.hash || '#hoy').slice(1), false); });
  window.addEventListener('hashchange', function () { show((location.hash || '#hoy').slice(1), false); });

  function tick() { var d = new Date(), h = d.getHours() % 12 || 12; $('#clock').textContent = h + ':' + pad2(d.getMinutes()); }

  /* ---------- Arranque ---------- */
  engineOk = verifyEngine();
  recompute();
  renderAjustes();
  applyTheme(); tick(); setInterval(tick, 30000);
  setInterval(function () { if (S.themePref === 'auto') applyTheme(); }, 60000);
  var qs = new URLSearchParams(location.search);
  if (qs.get('c')) S.cursor = Math.max(0, Math.min(lastIdx, +qs.get('c')));
  if (qs.get('theme')) { S.themePref = qs.get('theme'); applyTheme(); }
  if (qs.get('rtab')) S.rendTab = qs.get('rtab');
  setCursor(S.cursor);
  show(((location.hash || '#hoy').slice(1)), false);
  window.__rotulo = { S: S, jump: jump, setCursor: setCursor, rp: function () { return rp; } };
})();
