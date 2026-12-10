# Preguntas · Top 10 · Plana en Loteka Chance Express

> Análisis de solo lectura (scripts y resultados en `.tmp/leidsa-busquedas/preguntas/`). No cambia la app.

## Veredicto

**NO PASA.** Ninguna forma de «preguntarle al número por su pasado» logra elegir un top 10 que salga 1.º más que el azar en el examen (52.713 sorteos, del 2025-12-13 al 2026-09-25).

| Medida | Meta | Modelo completo | Azar (100 semillas) |
|---|---|---|---|
| Sorteos en que algún número del top 10 sale 1.º | ≥ 10,5 % (azar 10 %) | **9,64 %** (IC 95 %: 9,39 % a 9,90 %) | media 9,97 %; rango 9,58 % a 10,35 % |
| Devuelve por peso (Plana, RD$ 1 por número por sorteo) | > 1,00 (azar ≈ 0,95) | **0,9219** | media 0,9471; rango 0,9183 a 0,9758 |
| Valor p (¿mejor que 10 %?) | < 0,05 tras corrección | 0,9971 (sin corregir); Holm 1,000 | — |
| Log-loss frente al 1 % uniforme | mejor | -1,4e-06 nats por sorteo (≈ igual; p = 0,860) | — |

Ninguno de los **17 candidatos** (8 sistemas existentes, 7 familias de preguntas solas, modelo completo y su variante poco regularizada) llega a 10,5 %, ni siquiera sin corregir: el mejor es `familia__atraso` con 10,16 %. Ninguno devuelve más de 1,00 por peso (el mejor: 0,9628), y el azar puro nunca lo logra (0 de 100 semillas).

## Qué se hizo, en palabras llanas

Para cada sorteo y cada número del 00 al 99 se le hicieron 33 «preguntas» sobre su pasado, agrupadas en 7 familias, usando **solo sorteos anteriores** (se comprobó cambiando sorteos futuros: las respuestas no se mueven). Una regresión logística aprendió, con la primera mitad de la historia (sorteos 500 a 52.712), cuánto pesa cada respuesta para que el número salga 1.º. Luego se **congeló** y se examinó en la segunda mitad (52.713 sorteos), sorteo por sorteo, eligiendo el top 10 con lo que ya había pasado. Se apostó RD$ 1 a cada número del top 10 en cada sorteo (Plana, premios 80/8/4/2/1 según la posición).

El azar acierta el 1.º con un top 10 el 10 % de las veces. Con 52.713 sorteos, la incertidumbre del porcentaje es de unos ±0,26 puntos (IC 95 %), así que 10,5 % queda a unos 3,8 errores estándar del azar: un efecto real de ese tamaño se vería.

## Comparación principal (examen)

| Candidato | Top 10 sale 1.º | p (¿> 10 %?) | p Holm | Devuelve por peso | p Holm (¿> 1,00?) | ¿Pasa? |
|---|---|---|---|---|---|---|
| Sistema cold | 10,08 % | 0,274 | 1,000 | 0,9558 | 1,000 | no |
| Sistema freq_hist | 9,90 % | 0,769 | 1,000 | 0,9436 | 1,000 | no |
| Sistema freq_recent | 10,11 % | 0,203 | 1,000 | 0,9580 | 1,000 | no |
| Sistema decay | 9,88 % | 0,827 | 1,000 | 0,9413 | 1,000 | no |
| Sistema transition | 9,99 % | 0,544 | 1,000 | 0,9488 | 1,000 | no |
| Sistema overdue | 10,07 % | 0,299 | 1,000 | 0,9551 | 1,000 | no |
| Sistema digits | 9,93 % | 0,698 | 1,000 | 0,9450 | 1,000 | no |
| Sistema ensemble | 9,98 % | 0,556 | 1,000 | 0,9491 | 1,000 | no |
| Familia frecuencia | 9,98 % | 0,556 | 1,000 | 0,9481 | 1,000 | no |
| Familia atraso | 10,16 % | 0,106 | 1,000 | 0,9628 | 1,000 | no |
| Familia ritmo | 10,09 % | 0,242 | 1,000 | 0,9582 | 1,000 | no |
| Familia rachas | 9,82 % | 0,918 | 1,000 | 0,9348 | 1,000 | no |
| Familia vecindad | 9,97 % | 0,607 | 1,000 | 0,9494 | 1,000 | no |
| Familia grupo | 9,89 % | 0,795 | 1,000 | 0,9417 | 1,000 | no |
| Familia calendario | 9,85 % | 0,871 | 1,000 | 0,9390 | 1,000 | no |
| **Modelo completo** | 9,64 % | 0,997 | 1,000 | 0,9219 | 1,000 | no |
| Modelo completo (λ = 1e-5) | 9,72 % | 0,985 | 1,000 | 0,9281 | 1,000 | no |
| Azar (media de 100 semillas) | 9,97 % | — | — | 0,9471 | — | — |

*Holm* corrige por mirar 17 candidatos a la vez (Bonferroni daría el mismo veredicto). «Pasa» exige ≥ 10,5 % **y** p Holm < 0,05. Los p son de una cola (¿mejor que 10 %?); ningún p corregido baja de 1,00.

### Por qué el modelo completo queda un poco por debajo del azar

El modelo completo acierta 9,64 %, 0,36 puntos **por debajo** de 10 % (p de dos colas 0,0062; con corrección Holm de dos colas 0,11, no concluyente). Su variante poco regularizada también queda por debajo (9,72 %) y es **peor que el 1 % uniforme** en log-loss (-3,3e-04 nats; p = 0,0003 de ser peor). Lectura sencilla: lo que parecía patrón en la primera mitad no se repite en la segunda (sobreajuste); no apareció ninguna ventaja que sobreviva al examen.

Ajuste del modelo: λ elegido por validación interna (80 %/20 % dentro del entrenamiento) = **1.0** (el más fuerte de la rejilla 1e-5 … 1: en el borde, y aun así mejor es no aprender nada). Log-loss de validación por sorteo:

| λ | 1e-05 | 0.0001 | 0.001 | 0.01 | 0.1 | 1.0 |
|---|---|---|---|---|---|---|
| log-loss | 5,600510 | 5,600490 | 5,600414 | 5,600222 | 5,600158 | 5,600154 |

Referencia uniforme (1 % para cada número): 5,600153 nats por sorteo. Cuanto más se regulariza, mejor: el modelo converge a «todos valen 1 %», es decir, no hay señal que aprender.

Calibración en el examen (deciles de probabilidad predicha; el modelo casi no se separa del 1 %):

| Decil | Prob. predicha | Frecuencia real |
|---|---|---|
| 1 | 0,9994 % | 0,9950 % |
| 2 | 0,9998 % | 1,0218 % |
| 3 | 0,9999 % | 0,9891 % |
| 4 | 0,9999 % | 1,0202 % |
| 5 | 1,0000 % | 0,9726 % |
| 6 | 1,0001 % | 0,9977 % |
| 7 | 1,0001 % | 1,0125 % |
| 8 | 1,0002 % | 1,0229 % |
| 9 | 1,0003 % | 1,0081 % |
| 10 | 1,0005 % | 0,9601 % |

## Pregunta por pregunta: ¿aporta algo?

### Por familia (modelo logístico con solo esa familia)

| Familia | Preguntas | Top 10 sale 1.º | p Holm (hit) | Devuelve | Ganancia log-loss (nats/sorteo) | p Holm (log-loss) | ¿Aporta información? | ¿Sirve para el top 10? |
|---|---|---|---|---|---|---|---|---|
| Frecuencia | 7 | 9,98 % | 1,000 | 0,9481 | -3,3e-07 | 1,000 | no | no |
| Atraso | 4 | 10,16 % | 1,000 | 0,9628 | +2,4e-07 | 0,213 | no | no |
| Ritmo | 4 | 10,09 % | 1,000 | 0,9582 | +2,0e-07 | 1,000 | no | no |
| Rachas | 5 | 9,82 % | 1,000 | 0,9348 | -6,5e-05 | 1,000 | no | no |
| Vecindad | 5 | 9,97 % | 1,000 | 0,9494 | -5,5e-05 | 1,000 | no | no |
| Grupo | 6 | 9,89 % | 1,000 | 0,9417 | -7,1e-07 | 1,000 | no | no |
| Calendario | 2 | 9,85 % | 1,000 | 0,9390 | -1,1e-07 | 1,000 | no | no |

«Aporta información» exige log-loss mejor que 1 % uniforme con p Holm < 0,05 **y** una ganancia de al menos 1e-04 nats por sorteo (menos que eso no tiene importancia práctica). Las ganancias de las familias son del orden de 1e-7 (nada); rachas y vecindad incluso empeoran el log-loss (≈ −6e-5).

### Por cada pregunta sola (exploratorio; Holm entre 33)

| Pregunta | Familia | Top 10 sale 1.º | p Holm (hit) | Devuelve | Ganancia log-loss | p Holm (log-loss) | Veredicto |
|---|---|---|---|---|---|---|---|
| ¿Cuántas veces salió 1.º en los últimos 10 sorteos? (`f_1ro_10`) | Frecuencia | 9,87 % | 1,000 | 0,9392 | -9,4e-06 | 1,000 | no aporta |
| …en los últimos 30? (`f_1ro_30`) | Frecuencia | 9,91 % | 1,000 | 0,9436 | +4,6e-08 | 0,030 | detectable pero diminuta |
| …en los últimos 100? (`f_1ro_100`) | Frecuencia | 9,87 % | 1,000 | 0,9415 | -9,1e-08 | 1,000 | no aporta |
| …en los últimos 500? (`f_1ro_500`) | Frecuencia | 9,97 % | 1,000 | 0,9470 | -2,5e-06 | 1,000 | no aporta |
| ¿Cuántas veces salió en cualquier premio en los últimos 100? (`f_cualquier_100`) | Frecuencia | 9,94 % | 1,000 | 0,9446 | -3,5e-05 | 1,000 | no aporta |
| …en los últimos 500? (`f_cualquier_500`) | Frecuencia | 10,00 % | 1,000 | 0,9506 | -5,3e-06 | 1,000 | no aporta |
| ¿Cuánto se desvía de su 1 % esperado en toda la historia? (`f_desvio_historico`) | Frecuencia | 9,92 % | 1,000 | 0,9444 | +1,3e-08 | 1,000 | no aporta |
| ¿Cuántos sorteos lleva sin salir 1.º? (`a_log_atraso`) | Atraso | 10,08 % | 1,000 | 0,9558 | +1,1e-07 | 0,559 | no aporta |
| ¿Cuánto atraso lleva comparado con su espera media? (`a_atraso_vs_media`) | Atraso | 10,07 % | 1,000 | 0,9548 | +1,1e-05 | 1,000 | no aporta |
| ¿Qué tan cerca está de su espera máxima? (`a_atraso_vs_maximo`) | Atraso | 10,19 % | 1,000 | 0,9650 | +1,4e-08 | 0,152 | no aporta |
| ¿Cuántos sorteos lleva sin salir en ningún premio? (`a_log_atraso_cualquier`) | Atraso | 10,04 % | 1,000 | 0,9552 | +3,0e-09 | 1,000 | no aporta |
| ¿Cuál es su espera media entre salidas 1.º? (`r_log_media`) | Ritmo | 9,93 % | 1,000 | 0,9459 | +3,0e-08 | 1,000 | no aporta |
| ¿Cuál es su espera mediana? (`r_log_mediana`) | Ritmo | 10,04 % | 1,000 | 0,9533 | +8,1e-08 | 1,000 | no aporta |
| ¿«Le toca» según su ritmo (atraso / mediana)? (`r_atraso_vs_mediana`) | Ritmo | 10,09 % | 1,000 | 0,9563 | +1,3e-05 | 1,000 | no aporta |
| ¿Qué tan irregular es su ritmo (variación de sus esperas)? (`r_irregularidad`) | Ritmo | 9,97 % | 1,000 | 0,9489 | -5,3e-08 | 1,000 | no aporta |
| ¿Salió 1.º en el sorteo anterior? (`k_salio_1`) | Rachas | 9,82 % | 1,000 | 0,9348 | -1,6e-05 | 1,000 | no aporta |
| ¿Salió 1.º hace 2 sorteos? (`k_salio_2`) | Rachas | 9,86 % | 1,000 | 0,9381 | -3,2e-05 | 1,000 | no aporta |
| ¿Salió 1.º hace 3 sorteos? (`k_salio_3`) | Rachas | 9,87 % | 1,000 | 0,9391 | -7,6e-09 | 1,000 | no aporta |
| ¿Salió en cualquier premio en el sorteo anterior? (`k_cualquier_1`) | Rachas | 9,85 % | 1,000 | 0,9376 | -3,3e-05 | 1,000 | no aporta |
| ¿Suele repetir pronto (esperas ≤ 3)? (`k_repite_pronto`) | Rachas | 9,87 % | 1,000 | 0,9393 | -5,7e-09 | 1,000 | no aporta |
| ¿Cuánto sale tras el 1.º del sorteo anterior (transición)? (`v_transicion`) | Vecindad | 10,01 % | 1,000 | 0,9511 | -1,3e-05 | 1,000 | no aporta |
| ¿Está en la misma decena que el 1.º anterior? (`v_misma_decena`) | Vecindad | 9,77 % | 1,000 | 0,9337 | -4,6e-07 | 1,000 | no aporta |
| ¿Termina igual que el 1.º anterior? (`v_misma_terminacion`) | Vecindad | 9,88 % | 1,000 | 0,9412 | -6,9e-05 | 1,000 | no aporta |
| ¿Salió 2.º–5.º en los últimos 5 sorteos? (`v_2a5_ult5`) | Vecindad | 9,90 % | 1,000 | 0,9417 | +1,0e-07 | < 0,0001 | detectable pero diminuta |
| ¿Salió 2.º–5.º en los últimos 20 sorteos? (`v_2a5_ult20`) | Vecindad | 9,99 % | 1,000 | 0,9494 | -7,1e-08 | 1,000 | no aporta |
| ¿Su decena está atrasada? (`g_dec_log_atraso`) | Grupo | 9,77 % | 1,000 | 0,9337 | -2,8e-07 | 1,000 | no aporta |
| ¿Su decena está caliente (últimos 100)? (`g_dec_caliente_100`) | Grupo | 10,12 % | 1,000 | 0,9587 | -2,6e-07 | 1,000 | no aporta |
| ¿Su decena está caliente (últimos 500)? (`g_dec_caliente_500`) | Grupo | 10,19 % | 1,000 | 0,9648 | -4,5e-06 | 1,000 | no aporta |
| ¿Su terminación está atrasada? (`g_ter_log_atraso`) | Grupo | 9,82 % | 1,000 | 0,9357 | -2,6e-05 | 1,000 | no aporta |
| ¿Su terminación está caliente (últimos 100)? (`g_ter_caliente_100`) | Grupo | 10,04 % | 1,000 | 0,9539 | -2,2e-06 | 1,000 | no aporta |
| ¿Su terminación está caliente (últimos 500)? (`g_ter_caliente_500`) | Grupo | 9,78 % | 1,000 | 0,9311 | -3,8e-08 | 1,000 | no aporta |
| ¿Le va bien a esta hora del día? (`c_hora_del_dia`) | Calendario | 10,07 % | 1,000 | 0,9545 | -1,6e-08 | 1,000 | no aporta |
| ¿Le va bien este día de la semana? (`c_dia_semana`) | Calendario | 9,86 % | 1,000 | 0,9390 | -9,3e-08 | 1,000 | no aporta |

Ninguna pregunta sola logra 10,5 % ni mejora de forma útil el log-loss. Dos (`f_1ro_30`, `v_2a5_ult5`) salen «estadísticamente detectables» en log-loss (ganancia ≈ 1e-7 nats por sorteo: unos 2 cienmillonésimos del error total, es decir, nada), pero sus top 10 no pasan de 9,91 % y devuelven ≤ 0,9436 por peso: no se pueden aprovechar.
La mejor pregunta en acierto es `a_atraso_vs_maximo` con 10,19 % (p sin corregir 0,069; Holm 1,000).

## Contra el azar y contra los sistemas existentes

- **Azar:** 100 top 10 aleatorios con semillas fijas dan 9,97 % de media (desviación 0,145 %; 0 de 100 llegan a 10,5 %) y devuelven 0,9471 por peso (esperado teórico 0,95). El modelo completo (9,64 %) cae en el percentil 1 del azar: indistinguible o algo peor.
- **Sistemas existentes** (`laboratorio.engine.causal_rankings`, parámetros por defecto: cold, freq_hist, freq_recent, decay, transition, overdue, digits, ensemble): todos entre 9,88 % y 10,11 %; ninguno bate al azar. Mismo resultado que el modelo de preguntas: **no hay ventaja medible**.
- **Cota por azar en retrospectiva:** si se hubiera fijado, mirando el examen, el mejor top 10 fijo, habría salido 1.º el 10,62 % de los sorteos (es sesgo de mirar el futuro: solo muestra que 10,5 % se alcanza «por suerte» con información que no se tiene).

### Estabilidad por tercios del examen (modelo completo)

| Tercio 1 | Tercio 2 | Tercio 3 |
|---|---|---|
| 9,53 % | 9,85 % | 9,56 % |

## Control positivo (¿el método detectaría una señal real?)

Se repitió **exactamente el mismo método** sobre una historia **sintética** donde 10 números tienen 1,25 % de salir 1.º en vez de ~0,97 % (tope teórico del top 10 = 12,5 %). Resultado: top 10 acierta **12,54 %** y devuelve **1,1539** por peso (con la regularización fuerte elegida; con λ = 0,01: 12,54 %). O sea: si hubiera una ventaja de ese tamaño en Loteka, el método la habría encontrado. Que no la encuentre significa que no existe (al menos en este tipo de pregunta).

## Cómo se evitó hacer trampa

- **Causalidad:** las características de la fila t solo usan sorteos < t. Prueba automática: se reemplazaron al azar los sorteos ≥ 3.000 de un prefijo y las características de todas las filas ≤ 3.000 salieron idénticas. Los 8 sistemas existentes también pasaron la prueba de prefijo (`stage2_systems_random.json`).
- **Entrenar / examinar:** modelo ajustado solo con los sorteos 500 a 52.712; media y desvío para estandarizar, λ y pesos quedan congelados; el examen (sorteos 52.713 a 105.425) se usó una sola vez.
- **Pruebas múltiples:** Holm entre los 17 candidatos (también Bonferroni, mismo veredicto); entre las 33 preguntas sueltas, Holm aparte; log-loss, Holm entre los 9 con probabilidades.
- **Empates** en los rankings se rompen con un orden aleatorio fijo (semilla), sin mirar resultados.

## Límites

- Las pruebas de p asumen sorteos independientes y la hipótesis nula de 10 % exacto; con la distribución real del examen hay una pequeña desviación (el mejor top 10 fijo en retrospectiva sería 10,6 %), así que el 10 % es una referencia razonable, no exacta.
- Solo se probó un modelo lineal (logística con L2) sobre 33 características; un modelo no lineal o preguntas distintas no están descartados, pero los 8 sistemas del repositorio y las 33 preguntas por separado tampoco muestran nada.
- El retorno usa premios 80/8/4/2/1 por peso; no incluye impuestos ni comisiones.
- Una sola ventana de examen (2025-03 a 2026-09 en total, segunda mitad).

## Archivos

- Scripts: `.tmp/leidsa-busquedas/preguntas/common.py` (características + modelo), `01_fit.py` (ajuste), `02_systems.py` (sistemas y azar), `03_evaluate.py` (estadística), `04_control_positivo.py`, `05_report.py` (este informe).
- Resultados: `results.json`, `stage1_*.json/.npz`, `stage2_systems_random.*`, `control_positivo.json`.
