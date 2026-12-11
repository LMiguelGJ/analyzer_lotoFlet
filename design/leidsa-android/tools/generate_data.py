"""Genera design/leidsa-android/data.js reproduciendo la estrategia (solo lectura de datos).

Estrategia: Leidsa Quiniela, 1 número por sorteo = el de mayor conteo de 1.º puesto con decaimiento
exponencial (vida media 300 sorteos, ``causal_ranking("decay", ...)[t][0]``), apuesta audaz
``ceil((meta - saldo) / 59)`` limitada al saldo, meta = capital x 1.05, reinversión total al cierre.

Uso (desde la raíz del repo):
    PYTHONPATH=webapp/backend py -3 -B design/leidsa-android/tools/generate_data.py

Lee ``datos/leidsa_quiniela_history.json`` (solo lectura) y escribe ``design/leidsa-android/data.js``.
"""

from __future__ import annotations

import json
import math
import statistics
import sys
from datetime import date, timedelta
from pathlib import Path

import numpy as np  # noqa: I001  (resuelto con el entorno de py -3 y PYTHONPATH=webapp/backend)
from laboratorio.engine.adapter import parse_history
from laboratorio.engine.causal_rankings import causal_ranking

ROOT = Path(__file__).resolve().parents[3]
HISTORY = ROOT / "datos" / "leidsa_quiniela_history.json"
OUT = ROOT / "design" / "leidsa-android" / "data.js"
REFERENCE = ROOT / ".tmp" / "leidsa-busquedas" / "crecimiento" / "results_decay300_P1.jsonl"

START = "2019-01-01"
CAPITAL0 = 10_000
GOAL_PCT = 0.05
PRIZES = (60, 8, 4)
HALF_LIFE = 300
WEEKDAYS = ["lun", "mar", "mié", "jue", "vie", "sáb", "dom"]


def bold_stake(balance: int, goal: int) -> int:
    """Apuesta audaz por número (cobertura 1): lo justo para que un 1.º puesto llegue a la meta."""
    return min(-(-(goal - balance) // (PRIZES[0] - 1)), balance)


def survive_draws(balance: int, goal: int) -> int:
    """Sorteos que aguanta ``balance`` sin ningún acierto (la apuesta audaz va creciendo)."""
    n = 0
    while balance >= 1:
        stake = bold_stake(balance, goal)
        if stake < 1:
            break
        balance -= stake
        n += 1
    return n


def replay(labels, nums, picks, start_idx):
    """Reproduce la estrategia fila a fila. Devuelve filas, sesiones y estado final."""
    wealth = CAPITAL0
    pocket = CAPITAL0
    rows, sessions = [], []
    cap = goal = balance = 0
    sid = 0
    sess: dict = {}

    def open_session(idx):
        nonlocal cap, goal, balance, sid, sess
        cap = max(1000, math.floor(wealth))
        goal = round(cap * (1 + GOAL_PCT))  # round() de Python (mitad al par), igual que el laboratorio
        if goal <= cap:
            goal = cap + 1
        balance = cap
        sid += 1
        sess = {"id": sid, "start": labels[idx][:10], "start_idx": idx, "cap": cap, "goal": goal, "draws": 0}

    open_session(start_idx)
    for idx in range(start_idx, len(labels)):
        stake = bold_stake(balance, goal)
        n1, n2, n3 = (int(x) for x in nums[idx][:3])
        pick = int(picks[idx])
        hit = 1 if pick == n1 else 2 if pick == n2 else 3 if pick == n3 else 0
        prize = stake * PRIZES[hit - 1] if hit else 0
        balance += prize - stake
        sess["draws"] += 1
        rows.append([labels[idx][:10], n1, n2, n3, pick, stake, prize, balance, sess["id"]])
        outcome = "goal" if balance >= goal else ("ruin" if balance < 1 else None)
        if outcome:
            wealth = wealth - cap + balance
            sess.update(end=labels[idx][:10], end_idx=idx, final=balance, outcome=outcome, wealth_after=wealth)
            sessions.append(sess)
            if wealth < 1000:  # recarga de bolsillo, igual que m6.py
                pocket += CAPITAL0 - max(wealth, 0)
                wealth = CAPITAL0
            if idx + 1 < len(labels):
                open_session(idx + 1)
            else:
                sess = {}
                break
    open_sess = None
    if sess and sess["draws"] > 0:
        open_sess = dict(sess, end=rows[-1][0], end_idx=len(labels) - 1, final=balance, outcome="open")
        open_sess["wealth_after"] = wealth - cap + balance
        sessions.append(open_sess)
    final_wealth = wealth - cap + balance if open_sess else wealth
    return rows, sessions, {"pocket": pocket, "final_wealth": final_wealth, "open": open_sess, "balance": balance, "cap": cap, "goal": goal}


def main() -> int:
    raw = HISTORY.read_bytes()
    history = parse_history(raw, positions=3)
    labels = list(history.labels)
    nums = np.asarray(history.nums)
    n = len(labels)

    # Fila extra ficticia al final: la fila n del ranking sale solo de sorteos < n (el de "hoy").
    ext = np.vstack([nums, np.zeros((1, nums.shape[1]), dtype=nums.dtype)])
    ranks = causal_ranking("decay", ext, {"half_life": HALF_LIFE})
    picks = ranks[:, 0]
    top5_today = [int(x) for x in ranks[n][:5]]
    today_pick = int(picks[n])

    start_idx = next(i for i, lab in enumerate(labels) if lab[:10] >= START)
    rows, sessions, end = replay(labels, nums, picks, start_idx)
    closed = [s for s in sessions if s["outcome"] != "open"]
    goals = [s for s in closed if s["outcome"] == "goal"]
    ruins = [s for s in closed if s["outcome"] == "ruin"]
    open_s = end["open"]
    draws_to_goal = [s["draws"] for s in goals]

    # Resumen por año: patrimonio de cierre de año = sesiones cerradas (+ la abierta valuada a mercado al final).
    last_date = rows[-1][0]
    eq_pts = [(START, CAPITAL0)] + [(s["end"], s["wealth_after"]) for s in sessions]
    years = []
    prev = CAPITAL0
    wealth_by_idx = []
    sess_by_id = {s["id"]: s for s in sessions}
    prior_wealth = {}
    w = CAPITAL0
    for s in sessions:
        prior_wealth[s["id"]] = w
        w = s["wealth_after"]
    for r in rows:
        s = sess_by_id[r[8]]
        wealth_by_idx.append(prior_wealth[s["id"]] - s["cap"] + r[7])
    for y in range(int(START[:4]), int(last_date[:4]) + 1):
        ye = f"{y}-12-31"
        cur = CAPITAL0
        for d, v in eq_pts:
            if d <= ye:
                cur = v
        yr_rows = [i for i, r in enumerate(rows) if r[0][:4] == str(y)]
        m_end = wealth_by_idx[yr_rows[-1]] if yr_rows else prev
        ys = [s for s in closed if s["end"][:4] == str(y)]
        years.append({
            "year": y, "start": prev, "end": cur, "growth": (cur - prev) / prev * 100,
            "end_mtm": m_end, "draws": len(yr_rows),
            "goals": sum(s["outcome"] == "goal" for s in ys), "ruins": sum(s["outcome"] == "ruin" for s in ys),
        })
        prev = cur
    # Valuación a mercado del año en curso: el último punto es la sesión abierta.
    mtm_prev = CAPITAL0
    for yr in years:
        yr["growth_mtm"] = (yr["end_mtm"] - mtm_prev) / mtm_prev * 100
        mtm_prev = yr["end_mtm"]

    # Estado actual (próximo sorteo)
    last_dt = date.fromisoformat(last_date)
    nxt = last_dt + timedelta(days=1)
    bal = end["balance"]
    goal = end["goal"]
    cur = {
        "last_date": last_date, "last_numbers": rows[-1][1:4], "next_date": nxt.isoformat(),
        "next_weekday": WEEKDAYS[nxt.weekday()], "pick": today_pick, "pick_top5": top5_today,
        "stake": bold_stake(bal, goal), "balance": bal, "goal": goal, "cap": end["cap"],
        "session_id": open_s["id"], "days_in_session": open_s["draws"],
        "margin_total": survive_draws(end["cap"], goal), "margin_left": survive_draws(bal, goal),
        "final_wealth": end["final_wealth"], "pocket": end["pocket"],
        "float_pl": bal - end["cap"],
    }

    # ---- Verificación contra lo conocido ----
    known_growth = {2019: 17, 2020: 17, 2021: 29, 2022: 29, 2023: 22, 2024: 16, 2025: 35, 2026: 17}
    checks = []

    def check(name, got, want, ok=None):
        good = (got == want) if ok is None else ok
        checks.append(good)
        print(f"  [{'OK' if good else 'NO'}] {name}: obtenido {got} | esperado {want}")

    print(f"Verificación (2019-01-01 -> {last_date}):")
    check("metas cumplidas", len(goals), 33)
    check("quiebras", len(ruins), 0)
    check("patrimonio final", end["final_wealth"], 50170)
    check("capital de la sesión abierta", open_s["cap"], 52397)
    check("resultado flotante de la sesión abierta", cur["float_pl"], -2227)
    check("sorteos de la sesión abierta", open_s["draws"], 53)
    avg = sum(draws_to_goal) / len(draws_to_goal)
    check("promedio de sorteos por meta", round(avg, 1), 81.8)
    check("mediana de sorteos por meta", statistics.median(draws_to_goal), 66)
    check("máximo de sorteos por meta", max(draws_to_goal), 210)
    for yr in years:
        check(f"crecimiento {yr['year']} (cierre de sesiones)", round(yr["growth"]), known_growth[yr["year"]])
    check("número de hoy", cur["pick"], 76)
    check("último sorteo", " · ".join(f"{x:02d}" for x in cur["last_numbers"]), "62 · 93 · 96")
    # Informativo (no cuenta para el resultado): el "~177" conocido es aproximado; con la regla exacta
    # (apuesta audaz ceil(brecha/59) limitada al saldo, ruina al llegar a 0) el capital aguanta 181.
    print(f"  [~~] margen del capital sin 1.º puesto: calculado {cur['margin_total']} sorteos | conocido ~177 (aprox.; dif. {cur['margin_total'] - 177:+d})")
    print(f"  (margen calculado: {cur['margin_total']} sorteos desde el inicio de la sesión; {cur['margin_left']} desde el saldo actual)")
    print("  crecimiento por año valuado a mercado (informativo):", {y['year']: round(y['growth_mtm']) for y in years})
    # Cruce sesión por sesión con el laboratorio (si el archivo de referencia está disponible)
    if REFERENCE.exists():
        steps = None
        for line in REFERENCE.read_text(encoding="utf-8").splitlines():
            d = json.loads(line)
            if d["rule"] == "M6f100" and abs(d["pct"] - 0.05) < 1e-9:
                steps = d["steps"]
        if steps:
            mine = [[s["end"], s["cap"], "goal" if s["outcome"] == "goal" else "incomplete" if s["outcome"] == "open" else s["outcome"],
                     s["final"] - s["cap"]] for s in sessions]
            same = mine == steps
            checks.append(same)
            print(f"  [{'OK' if same else 'NO'}] 34 sesiones (fecha de cierre, capital, resultado, neto) idénticas al laboratorio: {same}")
            if not same:
                for a, b in zip(mine, steps, strict=False):
                    if a != b:
                        print("     primera diferencia:", a, b)
                        break
    print(f"  Sesiones: {len(sessions)} ({len(goals)} metas + 1 abierta); sorteos reproducidos: {len(rows)}")
    print("RESULTADO:", "TODO COINCIDE" if all(checks) else "HAY DIFERENCIAS")

    # ---- data.js ----
    payload = {
        "meta": {
            "game": "Leidsa Quiniela", "start": START, "capital0": CAPITAL0, "goal_pct": GOAL_PCT,
            "prizes": list(PRIZES), "half_life": HALF_LIFE, "rtp": 0.72,
            "source": "datos/leidsa_quiniela_history.json", "first_draw": rows[0][0], "last_draw": last_date,
            "columns": ["date", "n1", "n2", "n3", "pick", "stake", "prize", "balance", "session"],
        },
        "draws": rows,
        "sessions": [
            {k: s[k] for k in ("id", "start", "end", "cap", "goal", "draws", "final", "outcome", "wealth_after")}
            for s in sessions
        ],
        "years": years,
        "current": cur,
        "summary": {
            "goals": len(goals), "ruins": len(ruins), "final_wealth": end["final_wealth"], "pocket": end["pocket"],
            "avg_draws_to_goal": round(avg, 1), "median_draws_to_goal": statistics.median(draws_to_goal),
            "max_draws_to_goal": max(draws_to_goal), "open_cap": open_s["cap"], "open_float": cur["float_pl"],
            "open_draws": open_s["draws"],
        },
    }
    OUT.write_text(
        "/* Generado por tools/generate_data.py. No editar a mano. */\nwindow.LEIDSA_DATA = "
        + json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + ";\n",
        encoding="utf-8",
    )
    print(f"Escrito {OUT.relative_to(ROOT)} ({OUT.stat().st_size / 1024:.0f} KB)")
    # Pistas para el verificador de JS: el JSON de referencia con los valores por defecto.
    (OUT.parent / "tools" / "python_reference.json").write_text(
        json.dumps({"final_wealth": end["final_wealth"], "sessions": [[s["id"], s["end"], s["cap"], s["goal"], s["final"], s["draws"], s["outcome"]] for s in sessions],
                    "rows": rows}, separators=(",", ":")), encoding="utf-8")
    return 0 if all(checks) else 1


if __name__ == "__main__":
    sys.exit(main())
