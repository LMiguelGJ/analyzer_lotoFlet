# Seguimiento: «¿Mejor que el azar?» (campo `control`)

`GET /api/v1/seguimientos/{id}` agrega el campo `control` junto a `results` y `today`.

## Forma

```json
"control": null
```

Mientras no haya sorteos medidos después del inicio (o el historial no permita medir), es `null`. Con al menos un sorteo nuevo:

```json
"control": {
  "n": 100,
  "percentile": 63.5,
  "control_median_net": -12,
  "control_p5_net": -310,
  "control_p95_net": 240,
  "seed_base": 2874619203
}
```

- `percentile` (0–100): porcentaje de los 100 controles cuyo neto es estrictamente menor que el neto del seguimiento (`results.total_net`); los empates cuentan la mitad. 100 = superó a todos.
- `control_median_net`, `control_p5_net`, `control_p95_net`: neto mediano y percentiles 5 y 95 de los controles (enteros).
- `seed_base`: las semillas fijas son `seed_base + 0..99`; salen del id del seguimiento, así que el resultado es el mismo en cada lectura.

## Cómo se calculan los controles

Cada control elige números uniformemente al azar en cada sorteo y se reproduce con el mismo motor (`run_reference_lab`) con la misma cobertura, estilo y reglas de apuesta, capital, meta, premios, topes y la misma ventana (solo sorteos posteriores al inicio). Solo cambia el ranking. Los 100 netos se guardan en memoria por (seguimiento, historial); si el historial cambia se recalculan. El listado `GET /api/v1/seguimientos` no incluye `control`.

El percentil compara contra el azar solo sobre sorteos futuros; con pocos sorteos es muy ruidoso y no garantiza resultados futuros.
