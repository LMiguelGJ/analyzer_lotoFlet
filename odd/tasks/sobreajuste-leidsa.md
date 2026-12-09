# Análisis de sobreajuste (PBO) de estrategias Leidsa

Mide qué probabilidad hay de que la estrategia "ganadora" de los laboratorios Leidsa sea solo suerte, con validación cruzada combinatoria (CSCV, Bailey y López de Prado) y un grupo de control que elige números al azar. Solo análisis: no cambia código de la app ni la base real.

## Specs
- S1 Grilla de ~324 estrategias sobre el MISMO periodo (historial limpio, 2021-08-09 → 2026-11-24): sistemas Leidsa disponibles × cobertura 1/3/5 × 4 estilos (bold, flat, fibonacci, martingale) × metas +2%/+5%/+10%, capital 10.000. Corridas con el motor real en una app aislada (TestClient, data_dir temporal); nunca tocar %LOCALAPPDATA%.
- S2 Serie mensual por estrategia: resultado realizado de cada sesión (final_balance − capital) asignado al mes en que cierra; la sesión abierta al final, al último mes; dividido por el capital → % mensual. Una quiebra cuenta como −100% de ese colchón.
- S3 CSCV: 16 bloques de ~4 meses; las 12.870 divisiones 8/8 práctica/examen; métrica = suma de % en los bloques. PBO = % de divisiones donde la mejor de práctica queda bajo la mediana en examen. También: degradación (pendiente práctica→examen) y probabilidad de pérdida en examen.
- S4 Grupo de control: 100 estrategias que eligen un número al azar por sorteo (semillas fijas), estilo Audaz, cobertura 1, metas +2/+5/+10%. Réplica propia verificada idéntica al motor en al menos un caso (Decaimiento 300 · 1 · Audaz · +5%).
- S5 Informe en `odd/reports/sobreajuste-leidsa.md` en español llano, comparado con la predicción previa (PBO ≥ 50%, ganadora cae a negativo, sin diferencia contra el azar, martingala/fibonacci peores).

## Tasks
- T1 S1–S5 · worker · sin commit de código (scripts en .tmp)

## Log
- L1 (usuario, verbatim): "diem como lo harías el tema del sobre ajuste quiero sabes el porque y los resultados antes de"
- L2 (usuario, verbatim): "+" (aprobación del plan propuesto)
- L3 (worker, T1 S1–S5): hecho. Informe `odd/reports/sobreajuste-leidsa.md`; scripts/datos en `.tmp/leidsa-busquedas/sobreajuste/`. Desvíos: Paridad rechazada por el motor con cobertura 1/3/5 (288 estrategias, 8 sistemas); Plana degenerada (1 sesión abierta); control = 100 semillas × 3 metas; se añadió control emparejado y remuestreos de azar. PBO 68,6 % (todas), 44,7 % (Audaz), 69,2 % (cobertura 1); azar puro con la misma grilla 72 %.
