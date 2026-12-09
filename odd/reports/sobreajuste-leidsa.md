# ¿Es suerte la estrategia ganadora de Leidsa? Análisis de sobreajuste (PBO)

Spec: `odd/tasks/sobreajuste-leidsa.md` (T1, S1–S5). Solo análisis: no se tocó `webapp/`, `datos/`, `design/` ni `%LOCALAPPDATA%`; no hay commits.
Scripts y datos crudos: `.tmp/leidsa-busquedas/sobreajuste/` (ver al final).

## Resumen en cinco líneas

1. **Elegir "la mejor de la grilla" no funciona.** Con 288 estrategias, la mejor de un período rinde **+3.784 %** (suma de resultados, ver "Cómo leer los %") y en el período siguiente rinde **−1.210 %**; pierde en el **70 %** de las divisiones. Con solo Audaz: de **+132 % a −194 %**, pierde en el **75 %**.
2. **PBO (probabilidad de sobreajuste) = 68,6 %** en toda la grilla; **44,7 %** solo Audaz; **69,2 %** solo cobertura 1. Pero el **azar puro con la misma forma de grilla da 72 %** de media (rango 38–97 %): el PBO real **no se distingue del azar** (en ningún subconjunto).
3. **Contra el azar:** las estrategias reales quedan en promedio en el **percentil 66** de su control (el azar daría 50 ± 6). **33 de 288 (11,5 %)** superan el percentil 95 del control, contra ~15 esperadas por azar (p ≈ 0,05). Hay una ventaja leve, no estable entre mitades del período y concentrada en pocos sistemas (Fríos, Ciclo vencido); **el 89 % de las estrategias igual pierde plata**.
4. **Ninguna "ganadora" se sostiene con rigor**: la mejor total (Fríos · 1 · Fibonacci · +2 %: +5.171 %) hizo +4.351 % en la primera mitad y +820 % en la segunda; está en el percentil 99 de su control, que es lo esperable de elegir la mejor entre 288.
5. **Decaimiento 300 · 1 · Audaz · +5 %** (el caso original): **−78 %** en los 64 meses; mejor que el 84 % de los azares de su meta, pero **no supera** el percentil 95 (+23 %).

## Cómo leer los %

- Cada sesión arranca siempre con 10.000 (sin reinvertir). Resultado de sesión = `final_balance − 10.000`; una quiebra cuenta **−100 %**.
- El resultado de cada sesión se asigna al mes en que cierra (la sesión abierta al final, al último mes) y se divide por el capital: es el **% mensual**. El total es la **suma de todos los % mensuales** (por eso puede ser +5.171 %: son muchas sesiones sumadas, no un solo capital que crece).
- Mismos 64 meses (2021-08 → 2026-11), 1.890 sorteos, 16 bloques de 4 meses, 12.870 divisiones 8/8 práctica/examen.

## S1 — La grilla

- 288 estrategias = **8 sistemas** (Fríos, Decaimiento, Terminaciones y decenas, Ensamble, Frecuencia histórica, Frecuencia reciente, Ciclo vencido, Transición) × cobertura 1/3/5 × 4 estilos (Audaz, Plana, Fibonacci, Martingala) × metas +2/+5/+10 %, capital 10.000, reglas de apuesta 2, ventana 2021-08-09 → 2026-11-24.
- Todas corridas con el motor real en una app aislada (TestClient, `data_dir` temporal). Suma de `final_balance − capital` coincide con el `total_net` del motor en las 291 corridas (se verifica con `assert`).
- Decaimiento usa su vida media por defecto (sin `ranking_params`). Las 3 corridas con vida media 300 se hicieron aparte (no entran al CSCV).

**Desvíos respecto del spec (S1)**
- El spec pedía ~324 (9 sistemas). **Paridad** figura como disponible pero el motor la rechaza con cobertura 1/3/5 (`422 parity selection requires all 50 numbers`): sus 36 configuraciones quedaron fuera. Quedan **288**. No hubo ningún otro error de corrida.
- **Plana es degenerada**: nunca llega a la meta (apuesta 1 por sorteo y el juego paga 72 % de lo apostado), así que son 72 estrategias con **una sola sesión abierta**; por la regla S2 toda su pérdida cae en el último mes y las tres metas dan series idénticas. En total hay 237 series distintas de 288. Por eso informo también "sin Plana".

## S2/S3 — CSCV: PBO, degradación y pérdida fuera de muestra

PBO = % de divisiones donde la mejor de la práctica queda en la mitad de abajo del examen. "Azar puro" = 300 grillas de 288 estrategias al azar con la misma composición (estilo/cobertura/meta, y 8 "sistemas" que comparten números como en la grilla real).

| Subconjunto | N | **PBO real** | PBO con azar puro (media; p5–p95) | Mejor práctica → su examen | Prob. de pérdida en examen | Pendiente práctica→examen | Ranking mediano de la ganadora en examen* |
|---|---|---|---|---|---|---|---|
| **Todas** | 288 | **68,6 %** | 72,1 % (37,9–96,5) | +3.784 % → **−1.210 %** | **69,9 %** | −0,53 | percentil 19 |
| **Solo Audaz** | 72 | **44,7 %** | 34,0 % (12,6–57,8) | +132 % → **−194 %** | **74,7 %** | −2,06 | percentil 53 |
| **Solo cobertura 1** | 96 | **69,2 %** | 77,5 % (45,0–98,0) | +3.768 % → **−1.200 %** | 69,4 % | −0,52 | percentil 16 |
| Audaz y cobertura 1 | 24 | 40,5 % | 58,5 % (19,0–87,7) | +89 % → −57 % | 40,5 % | −2,96 | percentil 88 |
| Sin Plana | 216 | 64,7 % | 64,2 % (31,5–88,7) | +3.784 % → −1.210 % | 69,9 % | −0,53 | percentil 25 |
| Solo Fibonacci | 72 | 35,0 % | — | +3.217 % → +131 % | 51,0 % | −0,19 | percentil 77 |
| Solo Martingala | 72 | 60,8 % | — | +2.907 % → −2.054 % | 90,8 % | −0,82 | percentil 41 |

\* Percentil mediano que ocupa, en el examen, la estrategia elegida por ser la mejor en la práctica (50 = justo en la mediana, <50 = peor que la mitad).

Lectura:
- **Degradación:** en toda variante la pendiente es negativa (correlación práctica↔examen de la ganadora: −0,32 en todas, −0,63 en Audaz). Es decir, **ser el mejor en la práctica no predice un buen examen; si algo, lo contrario**. Ojo: el azar puro da la misma pendiente (−0,54 en la grilla completa), así que esa pendiente negativa es en parte un efecto de la propia técnica (práctica y examen suman el total) y no prueba habilidad ni su ausencia.
- **Dónde caen las mejores de la práctica (toda la grilla):** en el examen quedan por encima de la mediana en solo el **31 %** de las divisiones; en el 10 % superior en el 27 %; pero en el **25 % inferior en el 56 %** y en el 10 % inferior en el 35 %. La distribución es bimodal: o repiten o se desploman. Se eligen 32 estrategias distintas; la más frecuente (Fríos · 1 · Fibonacci · +2 %) gana la práctica en el 33 % de las divisiones.
- **Solo Audaz** es más "parejo" (PBO 45 %, 55 % de las veces la ganadora queda sobre la mediana, 6 % en el 10 % inferior), pero **en plata igual se hunde** (−194 %, pierde en 75 % de las divisiones): casi todas las Audaz pierden, así que "estar sobre la mediana" es estar entre perdedoras. La más elegida en práctica (Frecuencia reciente · 1 · Audaz · +5 %, 25 % de las divisiones; 60 % dentro de "Audaz y cobertura 1") es justamente la única Audaz positiva y estable (ver más abajo).
- **El PBO real no se distingue del azar**: la fracción de grillas de azar con PBO ≥ al real es 64 % (todas), 25 % (Audaz; el real incluso queda *más alto* que el azar en ese subconjunto: azar medio 34 %), 73 % (cobertura 1). Nada es significativo.
- **Cuidado con la escala del PBO:** el PBO de "puro azar" **no es 50 %** en este juego, porque los resultados son muy desparejos (muchos +2/+5 % chicos y quiebras de −100 %): según la familia da entre 15 % y 100 % (`cscv_control_por_meta.json`; p. ej. 100 estrategias Audaz · 1 al azar dan 35 %/32 %/42 % para metas 2/5/10 %; las 300 mezcladas, 68 %). Por eso comparé siempre contra el azar de la misma composición, no contra 50 %.

## S4 — Grupo de control (azar) y comparación

**Control del spec:** 100 semillas fijas (1–100) × metas +2/+5/+10 % = **300 estrategias Audaz · cobertura 1** que eligen un número al azar por sorteo (en el spec "100 estrategias" era ambiguo: lo tomé como 100 semillas por meta). Resultado total (suma de %, 64 meses):

| Meta | Media | Mediana | Percentil 95 | Máximo | % de controles con total > 0 |
|---|---|---|---|---|---|
| +2 % | −107 % | −96 % | +54 % | +63 % | 18 % |
| +5 % | −199 % | −201 % | +23 % | +144 % | 9 % |
| +10 % | −274 % | −294 % | +39 % | +180 % | 10 % |

**Réplica verificada:** la réplica propia (port de `reference_labs.run_reference_lab` con las clases de progresión del motor) da **sesiones idénticas** (inicio, fin, saldo final, resultado) a las del motor en **36 de 36 casos**: Decaimiento 300 · {1,3,5} · {Audaz, Plana, Fibonacci, Martingala} · {+2,+5,+10 %}, incluido el pedido Decaimiento 300 · 1 · Audaz · +5 % (27 sesiones). Se comprobó también que `end_index` indexa la ventana 2021-08-09 20:50 → 2026-11-24 20:50 (sesión 0: índice 7 = 2021-08-17). Ver `verify_replica.json`.

**Extensión (no pedida, para comparar parejo):** como Fibonacci/Martingala/cobertura 3–5 apuestan mucho más que Audaz·1, compararlas contra un control Audaz·1 las castiga de entrada. Armé además un **control emparejado**: 100 semillas × cada una de las 36 combinaciones estilo×cobertura×meta (3.600 estrategias de azar, mismas reglas).

Resultados (cada estrategia real contra el control de su misma meta —o su misma combinación, en "emparejado"—):

| | N | Superan el p95 del control del spec (Audaz·1) | Superan el p95 del control emparejado | Percentil medio en el control emparejado |
|---|---|---|---|---|
| Todas | 288 | 28 | **33** (11,5 %) | **0,66** |
| Sin Plana | 216 | — | **24** (11,1 %) | 0,63 |
| Solo Audaz | 72 | 4 | 8 | 0,66 |
| Audaz · cobertura 1 | 24 | **3** (12,5 %; esperado 1,2) | 3 | 0,65 |
| Plana | 72 | 0 | 9 | 0,75 |
| Fibonacci | 72 | 10 | 9 | 0,62 |
| Martingala | 72 | 14 | 7 | 0,60 |

- **Esperado por azar:** 5 % (14,4 de 288). En 300 remuestreos de azar con esta misma estructura, el número de estrategias que superan el p95 tiene media 14,9, desviación 9,7 y p95 = 32; el real (33) cae justo en el borde (**p ≈ 0,05**; sin Plana: 24 contra media 11,3, p ≈ 0,06). El **percentil medio** real (0,66) contra 0,50 ± 0,06 del azar da **p ≈ 0,01** (sin Plana: 0,63, p ≈ 0,02). Las 9 "ganadoras" Planas son un artefacto (3 clones por meta con pérdidas de 0,1–7 %).
- **Efecto efectivo chico:** las 288 no son independientes (8 sistemas; las tres metas casi calcan la misma serie), así que "33 de 288" equivale a mucho menos evidencia de lo que parece. Por sistema (percentil medio en el control emparejado): Fríos **0,89**, Ciclo vencido 0,80, Decaimiento 0,74, Frecuencia histórica/reciente 0,63, Terminaciones 0,60, Transición 0,51, Ensamble 0,47. Solo Fríos tiene 15 de 36 sobre el p95.
- **Aun así la plata es negativa:** el total real medio es −1.142 % (mediana −468 %); solo **31 de 288 (10,8 %)** terminan en positivo (el control emparejado: 5,6 %). Por estilo, total medio / % positivo: Audaz −439 % / 7 %, Plana −13 % / 0 %, Fibonacci −1.409 % / 15 %, Martingala −2.708 % / 21 %.
- **Estabilidad:** correlación de rangos entre primera y segunda mitad (32 meses cada una) de los totales: **0,22** (sin Plana 0,10), contra 0,50 ± 0,11 en el azar de la misma estructura. Es decir, las posiciones **no se mantienen** de una mitad a la otra (incluso menos que por azar, p ≈ 0,01): consistente con sobreajuste/suerte y no con habilidad persistente.
- **Mezcla real + control:** Audaz·1 real (24) + control Audaz·1 (300): la mejor de la práctica es una estrategia real en el **6,4 %** de las divisiones; si no hubiera diferencia, 7,4 % (24/324). Ni una ventaja ni una desventaja.

**Casos puntuales**

| Estrategia | Total | Mitad 1 / Mitad 2 | Percentil en su control |
|---|---|---|---|
| Fríos · 1 · Fibonacci · +2 % (mejor total) | +5.171 % | +4.351 / +820 | 0,99 (emparejado) |
| Fríos · 1 · Fibonacci · +5 % | +4.647 % | +4.241 / +407 | 0,99 |
| Terminaciones · 1 · Fibonacci · +5 % | +1.785 % | −402 / +2.187 | 0,95 |
| Fríos · 1 · Martingala · +2 % | +1.608 % | −2.541 / +4.149 | 0,89 |
| Frecuencia reciente · 1 · Audaz · +5 % | +139 % | +70 / +69 | 0,99 (control del spec) |
| Decaimiento 300 · 1 · Audaz · +5 % | −78 % | — | 0,84 (no supera el p95: +23 %) |
| Decaimiento (vida media por defecto) · 1 · Audaz · +5 % | −93 % | — | 0,77 |
| Peor total: Ensamble · 1 · Martingala · +10 % | −7.542 % | — | — |

Las ganadoras en total (Fibonacci/Martingala) dependen de unos pocos golpes enormes en una mitad (ver cómo el resultado de cada mitad cambia de signo); **Frecuencia reciente · 1 · Audaz · +5 %** es la única positiva en las dos mitades (+70 % y +69 %) y superó el percentil 95 del control, pero entre 288 estrategias es normal que aparezca 1 o 2 así.

## S5 — Comparación con la predicción previa

| Predicción previa | Resultado | Veredicto |
|---|---|---|
| PBO ≥ 50 % | Todas **68,6 %**, solo cobertura 1 **69,2 %**; pero solo Audaz **44,7 %** (y Audaz·cobertura 1: 40,5 %). El azar puro con esta grilla da 72 % (38–97 %), así que el PBO por sí solo no distingue | **Se cumple en la grilla completa, no en Audaz**; y no es significativo contra el azar |
| La ganadora cae a negativo | Práctica **+3.784 % → examen −1.210 %** (pierde en 70 % de las divisiones); Audaz **+132 % → −194 %** (75 %); Audaz·cobertura 1: +89 % → −57 % | **Confirmada** |
| Sin diferencia contra el azar | Percentil medio 0,66 contra 0,50 del azar (p ≈ 0,01); 33 de 288 superan el p95 contra ~15 esperadas (p ≈ 0,05); Fríos y Ciclo vencido por encima; Audaz·1: 3 de 24 (esperado 1,2); Decaimiento 300·1·Audaz·+5 % no supera el p95. Pero 89 % igual pierde, las posiciones no se repiten entre mitades y la mejor práctica real gana la práctica casi tanto como un azar | **Parcialmente refutada**: hay una ventaja leve, difícil de separar del azar y sin estabilidad; **no alcanza para ganar plata** |
| Martingala/Fibonacci peores | Totales medios: Martingala −2.708 %, Fibonacci −1.409 % contra Audaz −439 % (Plana −13 %), con 104 y 60 quiebras medias contra 8. Contra su propio control emparejado **no** son peores (percentil 0,60/0,62 vs 0,66 de Audaz): pierden más por apostar más, no por elegir peor los números. Son también los extremos (+5.171 % y −7.542 %) y los que más a menudo terminan en positivo (21 %/15 % vs 7 % Audaz) | **Confirmada en plata**, por el estilo y no por el sistema |

## Honestidad: límites y desvíos

- **Parity excluido** (288 en vez de ~324 estrategias, 8 sistemas en vez de 9) y **Plana degenerada** (ver S1).
- **Control interpretado** como 100 semillas × 3 metas = 300 (el spec decía "100 estrategias"). Se agregó el control emparejado (3.600) y los remuestreos de azar (300), que no estaban en el spec, porque sin ellos el PBO y los conteos de "superan el p95" no se pueden interpretar (el PBO de puro azar no es 50 %).
- La métrica del spec (suma de % mensuales con sesiones de capital fijo) pondera mucho a las estrategias con muchas sesiones chicas (Fibonacci/Martingala): dominan los extremos de la tabla. No se calculó una variante a valor de mercado mensual (el endpoint de sesiones no da saldos intermedios de la sesión abierta).
- Las 288 estrategias comparten los mismos 1.890 sorteos y 8 sistemas: los p-valores empíricos ya lo tienen en cuenta (el azar de referencia replica esa estructura), pero con 8 "sistemas" el tamaño efectivo de muestra es chico. Los p ≈ 0,01–0,06 son **orientativos**, no una prueba.
- En quiebras con cobertura > 1 el motor deja un saldo residual de 0..k−1; se trató como −100 % exacto (diferencia ≤ 0,05 %).
- La corrida usa el historial activo del motor (1.890 sorteos en la ventana); las etiquetas de fecha salen de `datos/leidsa_quiniela_history.json` con el mismo parser que `generate_data.py` y se alinearon con los índices del motor (verificado por la identidad de sesiones de la réplica).

## Archivos (`.tmp/leidsa-busquedas/sobreajuste/`)

- `run_grid.py` → `grid_runs.jsonl`: corrida de la grilla con el motor real (todas las sesiones por estrategia; 288 + 3 extras Decaimiento 300).
- `lib.py`, `verify_replica.py` → `verify_replica.json`: réplica y su verificación (36/36 idénticas).
- `build_matrices.py` → `matrix_real.csv` (64 meses × 288), `matrix_real_extra_decay300.csv`, `matrix_control_k1_bold.csv` (64 × 300, control del spec), `matrix_control_matched.csv` (64 × 3.600), `meta_real.json`, `meta_control.json`.
- `analyze_cscv.py` → **`cscv_results.json`** (PBO, degradación, pérdida, ranking, subconjuntos, control), `real_vs_control.csv` (percentil de cada estrategia real), `cscv_splits_todas.csv` (12.870 divisiones).
- `null_pbo.py` → `null_pbo.json`; `null_extra.py` → `null_extra.json`; `null_sin_plana.py` → `null_sin_plana.json`; `cscv_control_goal.py` → `cscv_control_por_meta.json` (remuestreos de azar y calibración del PBO).
- `probe*.py`: sondeos de la API (no forman parte del análisis).

Reproducir (desde la raíz del repo): `cd webapp/backend && PYTHONPATH=. python -B ../../.tmp/leidsa-busquedas/sobreajuste/run_grid.py`, luego `PYTHONPATH=webapp/backend python -B .tmp/leidsa-busquedas/sobreajuste/build_matrices.py` y `python -B …/analyze_cscv.py`, `null_pbo.py`, `null_extra.py`.
