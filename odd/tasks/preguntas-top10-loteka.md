# Laboratorio «Preguntas · Top 10 · Plana» en Loteka Chance Express

Comprueba si responderle preguntas a cada número sobre su pasado permite elegir un top 10 que salga 1.º más que el azar en Loteka Chance Express. Solo análisis (scripts en `.tmp/`, informe en `odd/reports/`); no cambia la app.

## Specs
- S1 Datos: `datos/chance_express_history.json` (105.426 sorteos, 5 posiciones, premios 80/8/4/2/1), solo lectura. Entrenamiento: sorteos 500 a ~52.700 (primera mitad); examen: el resto, avanzando sorteo por sorteo y usando solo sorteos anteriores para cada decisión (causal).
- S2 Las 7 familias de preguntas por número y sorteo: frecuencia (salidas 1.º en últimos 10/30/100/500 y en cualquier premio; desvío del 1 %), atraso (sorteos sin salir 1.º; atraso relativo a sus propias esperas; cercanía a su espera máxima), ritmo (espera media/mediana, «le toca» según su ritmo, irregularidad), rachas (salió en los últimos 1–3 sorteos; repite pronto), vecindad (transición desde el 1.º anterior, misma decena/terminación que el anterior, salió 2.º–5.º hace poco), grupo (decena y terminación atrasadas o calientes), calendario (hora del día, día de la semana).
- S3 Modelo: regresión logística (u otro modelo simple y calibrado) entrenada solo con la primera mitad; da probabilidad de salir 1.º por número; ranking y top 10 por sorteo.
- S4 Comparaciones en el examen: (a) 100 top 10 al azar con semillas fijas; (b) top 10 de los sistemas existentes de `laboratorio.engine.causal_rankings` (cold, freq_hist, freq_recent, decay, transition, overdue, digits, ensemble) sobre los mismos sorteos; (c) cada familia de preguntas sola.
- S5 Métricas: % de sorteos en que alguno del top 10 sale 1.º (azar 10 %; para no perder ≥ 10,5 %); apuesta Plana RD$ 1 por número por sorteo → devuelve por peso (azar ≈ 0,95; ganar > 1,00); log-loss frente a probabilidad uniforme 1 %; prueba binomial y corrección por pruebas múltiples.
- S6 Informe `odd/reports/preguntas-top10-loteka.md` en español llano: pregunta por pregunta si aporta algo, top 10 contra el 10 %, devuelve por peso, veredicto pasa/no pasa.

## Tasks
- T1 S1–S6 · worker · sin commit de código (scripts en .tmp/leidsa-busquedas/preguntas/)

## Log
- L1 (usuario, verbatim): "Loteka Chance Express siii hazlo solo para loteka"
- L2 Plan aprobado: laboratorio «Preguntas · Top 10 · Plana», entrenar con la primera mitad, examinar con la segunda, comparar contra azar y sistemas existentes; umbral Loteka ≥ 10,5 %.
- L3 T1 hecho (worker): S1–S6 cubiertos. Informe `odd/reports/preguntas-top10-loteka.md`; scripts y `results.json` en `.tmp/leidsa-busquedas/preguntas/`. Resultado: NO PASA. Modelo completo 9,64 % (azar 9,97 %, meta 10,5 %), devuelve 0,922 por peso; ninguno de 17 candidatos (8 sistemas, 7 familias, modelo, modelo λ=1e-5) pasa 10,5 % ni con p Holm < 0,05; control positivo sintético sí detecta la señal (12,54 %).
