# Sistema «Categoría» en los laboratorios

Agrega a los laboratorios un sistema que apuesta a todos los números de una categoría (Factoriales, Pentagonales, etc.), con la opción de entrar solo cuando la categoría está atrasada, para que el usuario vea en la app las estrategias «menos dañinas» del análisis `.tmp/leidsa-busquedas/ciclos/menos_daninas.py`.

## Specs
- S1 Sistema nuevo «Categoría» (`category`): el laboratorio elige una categoría de un catálogo fijo de conjuntos de 00–99 tomado de `.tmp/leidsa-busquedas/ciclos/categorias_def.py` (las categorías no vacías, distintas de «todos los números»; nombres en español). Como mínimo incluye: Potencias de 10 (01, 10), Factoriales (01, 02, 06, 24), Pentagonales (01, 05, 12, 22, 35, 51, 70, 92), Fibonacci (00, 01, 02, 03, 05, 08, 13, 21, 34, 55, 89) y Cuadrados perfectos (00, 01, 04, 09, 16, 25, 36, 49, 64, 81). Cada sorteo apuesta a todos los números de la categoría; la cobertura es la cantidad de números de la categoría.
- S2 Regla de entrada «cuando esté atrasada»: parámetro opcional `entry_after` (sorteos seguidos sin que ningún número de la categoría salga en el 1.er premio). Con 0 o ausente juega siempre. Con N, mientras la racha sin salir sea menor que N no apuesta ni avanza la sesión; al llegar a N empieza una sesión, y cuando la sesión cierra (meta, quiebra o tope de sorteos) vuelve a esperar. Por defecto en la app: la espera que se supera 1 de cada 10 veces, ceil(ln 0,1 / ln(1 − m/100)).
- S3 Funciona en Quiniela Leidsa y en Loteka Chance Express, con sus premios. Todo lo existente de Chance Express sigue idéntico byte a byte (HISTORY_SHA256 y golden tests sin cambios); los laboratorios y corridas existentes no cambian.
- S4 Combina con lo que ya existe: estilo de apuesta (Audaz incluido), capital, meta, `max_session_draws` (tope de sorteos por sesión), `max_stake_per_number`, ventana y `stake_rules`.
- S5 El formulario de laboratorio permite elegir «Categoría», la categoría (mostrando sus números) y «Entrar solo cuando esté atrasada (N sorteos)», con ayuda en español llano y la advertencia de que a la larga devuelve lo mismo que paga la lotería.
- S6 Tests por la API pública: selección de números, cobertura, la regla de entrada (sin apuestas mientras espera), tope de sesión, rechazo de categorías desconocidas con mensaje claro, y que Chance/Leidsa existentes no cambian.

## Tasks
- T1 S1–S6 backend + frontend · worker · commits: b4cc1a9 (catálogo), 1d40b79 (motor y API), 2f77711 (formulario), f2fca8c (docs)
- T2 Crear en la app real los 5 laboratorios del análisis (Loteka y Leidsa; Audaz, capital 5.000, meta 5.100, tope 10 sorteos, entrar atrasada) y correrlos · padre
- T3 Verificación (Risk: item 3) · el verificador se cayó dos veces por el host; corrida por el padre: backend 1476 passed (test_v13 preexistente excluido), golden Loteka 15/15, frontend 182 passed + typecheck; Leidsa igual al análisis independiente

## Log
- L1 (usuario, verbatim): "vamos creala en el laborarorio para yo verla y si tienes que hacer un desarrollo para eso pues hazlo" — refiriéndose a la tabla: Potencias de 10 (01, 10), Factoriales (01, 02, 06, 24), Pentagonales (01, 05, 12, 22, 35, 51, 70, 92), Fibonacci (11 números), Cuadrados perfectos (10 números), entrando «atrasada», tope de 10 sorteos, meta +100 por sesión.
