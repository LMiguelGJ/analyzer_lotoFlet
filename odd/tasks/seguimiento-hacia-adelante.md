# Seguimiento hacia adelante (modo "solo anotar")

Agrega a la webapp una forma de fijar HOY una estrategia y medirla solo con sorteos que salgan DESPUÉS, sin plata real, para que la suerte del pasado no la contamine.
El motor de cálculo no cambia (verificado 36/36 contra réplica); lo que cambia es el flujo: elegir por backtest ya no basta, la prueba válida es hacia adelante.

## Specs
- S1 "fijar hoy" una estrategia: se crea un seguimiento con nombre y la configuración de un laboratorio (Leidsa; sistema, cobertura, estilo, capital, meta, premios, ranking_params, stake_rules, topes). Al crearlo se congela: el inicio es el primer sorteo con etiqueta posterior al último sorteo del historial en ese momento (se guarda esa etiqueta y la fecha de creación). Configuración e inicio no se pueden editar nunca; solo renombrar o borrar.
- S2 "Hoy jugá": para el próximo sorteo, el seguimiento muestra el/los número(s) y la apuesta, calculados por el motor con solo sorteos anteriores (causal), y el estado de la sesión (saldo, meta, sorteos jugados).
- S3 "medirla solo con sorteos que todavía no salieron": los resultados (sesiones, neto, metas, quiebras, días promedio por meta, neto por mes) usan únicamente sorteos posteriores al inicio. Antes de que salga el primer sorteo nuevo, el seguimiento muestra "esperando el primer sorteo" y cero resultados.
- S4 Cuando el historial se actualiza (descarga nueva), los resultados se recalculan al leer; nunca se reescribe el inicio ni se usan sorteos anteriores. Si el historial cambia de forma que los sorteos ya medidos no coinciden, se informa en vez de recalcular en silencio.
- S5 "¿Mejor que el azar?": junto a los resultados, el percentil del neto del seguimiento contra 100 estrategias de control que eligen números al azar (semillas fijas) con la misma regla de apuesta, capital, meta y ventana.
- S6 Pantalla "Seguimiento" en la webapp (lista + detalle + crear desde un laboratorio existente), en español llano, con la nota "Repasa el pasado, no garantiza el futuro" y ayuda/documentación actualizadas.
- S7 Los laboratorios existentes, sus corridas guardadas y Loteka Chance Express siguen idénticos (HISTORY_SHA256 intacto; golden tests sin cambios).

## Tasks
- T1 S1–S4 backend (tabla + migración + API + tests por API) · worker · commits: 1c4b0ee, e034d96, 2c4a97c
- T2 S5 control al azar · worker · commit: 0f82d7c
- T3 S6 frontend + docs · worker · commits: d759cc6, 4392528
- T4 S7 verificación independiente (Risk: item 1, migración de base de datos) · gentle-ai-verify · sin commit · S1–S7 PASS (doc gap arreglado en 23751b8)

## Log
- L1 (usuario, verbatim): "perfecto pues corrige el core de mi programa ya que vemos esta mal vamos a plicar esto ahora Es la única prueba que la suerte del pasado no puede contaminar."
- L2 Contexto: informe odd/reports/sobreajuste-leidsa.md (PBO 68,6 %, ganadora de práctica cae a −1.210 % en examen). Recomendación previa: fijar hoy "Frecuencia reciente · 1 · Audaz · +5%" y medirla solo con sorteos futuros, sin plata.
- L3 Interpretación: "corregir el core" = el flujo de decisión (elegir por backtest), no la aritmética del motor, que está verificada.
- L4 Seguimiento real creado 2026-12-10: "Frec. reciente · 1 · Audaz · +5%" (id de86e722), inicio después de 2026-12-09 20:50, tras actualizar el historial; respaldo de la base en laboratorio-backup-20261210-pre-seguimiento.db.
