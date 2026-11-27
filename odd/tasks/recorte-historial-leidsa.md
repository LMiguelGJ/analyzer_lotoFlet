# Recorte del historial Leidsa (datos corruptos)

Elimina del historial de la Quiniela Leidsa los años con sorteos corruptos (copiados del respaldo miresultadoloteria.com) y vuelve a correr los laboratorios Leidsa.
Evidencia: bloque repetido cada 5 sorteos 2011-01-25 → 2011-09-16 (~230 sorteos); repeticiones exactas a 1–2 sorteos (feriados sin sorteo rellenados con datos anteriores) en 2010–2019, la última 2019-04-18/19. Desde 2020 no hay repeticiones (la de 2026-02-27, a 53 sorteos, es azar normal).

## Specs
- S1 "elimina el todos lo años que esten corrutos y solo deja lo questan bien de hay para arriba": `datos/leidsa_quiniela_history.json` conserva solo sorteos desde 2020-01-01 (último año corrupto: 2019). Copia del archivo previo en `.tmp/leidsa-busquedas/respaldo-historial/`.
- S2 El descargador no vuelve a traer sorteos anteriores a 2020-01-01 (ni con `--backfill`); la ayuda y la documentación lo dicen.
- S3 Los tests del backend pasan con el historial recortado; Loteka Chance Express sigue byte-idéntico (`HISTORY_SHA256` intacto).
- S4 "y luego haz los laborarios otra vez": se vuelven a correr todos los laboratorios Leidsa de la app real vía API; los que quedan sin sorteos en su ventana se informan, no se borran.

## Tasks
- T1 S1–S3 · worker + padre · commit: ver git log (fix(leidsa): drop corrupt pre-2020 history)
- T2 S4 · padre (API de la app real) · sin commit · hecho: 84 de 86 re-corridos, 2 sin sorteos (CRECER 2019 y CRECER 75% 2019), 37 rentables (antes 54)

## Log
- L1 (usuario, verbatim): "elimina el todos lo años que esten corrutos y solo deja lo questan bien de hay para arriba y luego haz los laborarios otra vez"
- L2 Corte decidido: 2020-01-01 (2019 tiene repeticiones el 18 y 19 de abril).
- L3 Verificación T1: historial 2.390 sorteos (2020-01-02 → 2026-11-24, último 62·93·96); sin repeticiones salvo 2026-02-27 (lag 53). Tests Leidsa: 455 pasan; `test_history_store.py::test_v13_database_upgrades_in_place` falla igual en HEAD 2686cd8 (preexistente, ajeno). Valores fijados nuevos: Decaimiento 300 10000/10500 desde 2019 → −5.773 con 2 quiebras (réplica independiente idéntica); Frec. reciente 5000/5100 → −1.400.
