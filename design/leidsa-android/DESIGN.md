# DESIGN.md — Rótulo v2 (prototipo Android de Leidsa)

Superficie: app móvil en modo **Operate** (412 × 915 dp de referencia). Identidad «Rótulo»: letrero pintado de colmado
(cobalto, amarillo sol, tinta), estructura Material 3. La v2 cambia **densidad y jerarquía**, no la identidad.

## Principios
1. **Una pregunta por pantalla.** Hoy: ¿qué juego y cuánto? · Resultado: ¿salió? · Rendimiento: ¿cómo voy? · Ajustes: ¿cómo lo configuro?
2. **Ícono + 1–3 palabras + número.** Las frases largas van detrás de un toque (ⓘ → hoja inferior).
3. **Listas y divisores antes que tarjetas.** Nunca tarjetas anidadas. Máximo una superficie por grupo.
4. **El signo y la flecha llevan el significado; el color solo lo refuerza.** (▲ +RD$ / ▼ −RD$, ✓/✕ dibujados, estados con ícono + palabra.)
5. Voseo rioplatense, español con tildes. Se describe el pasado; nunca se promete el futuro.

## Tokens (CSS custom properties en `css/app.css`)
- **Color (claro / oscuro):** `--bg #edf1fa / #080d29`, `--surface #fff / #111a45`, `--surface-2/3` (tonales), `--ink #0b1437 / #f2f4ff`,
  `--ink-2` (texto secundario, AA), `--outline`, `--hairline`, `--primary #1b3fd0 / #a3b5ff`, `--plate` (rótulo: cobalto / sol),
  `--sun #ffc61a / #ffd23f` (acción principal y destino activo), `--gain`, `--loss`, `--warn` con sus `-bg`.
  Dos acentos de marca (cobalto, sol); verde/rojo/ámbar solo para estado, siempre con signo o ícono.
- **Espaciado (base 8, 4 para lo muy junto):** `--s1 4 · --s2 8 · --s3 12 · --s4 16 · --s5 24 · --s6 32`. Margen de pantalla 16, separación entre bloques 16.
- **Forma:** `--r-s 12`, `--r-m 16`, `--r-l 20` (listas, tarjetas-botón), `--r-xl 24` (rótulo), botones 24 (píldora), hoja 28.
- **Movimiento:** `--ease cubic-bezier(.16,1,.3,1)`; 120–260 ms; entrada de pantalla 180 ms; el número del rótulo «rueda» solo al cambiar.
  `prefers-reduced-motion` anula todas las animaciones y transiciones.
- **Tema:** claro y oscuro son esquemas de primera clase; «Automático» pasa a oscuro entre las 19 y las 6 h.

## Escala tipográfica (Archivo; Archivo Narrow solo para el rótulo)
| Rol | Tamaño / peso | Uso |
|---|---|---|
| Display | 96 / 900 | el número jugado (única pieza gigante) |
| Hero | 36 / 900 | apuesta en el rótulo, patrimonio, resultado del día |
| Screen title | 22 / 700 | título de pantalla (barra superior) |
| Title | 18 / 700 | título de hoja, valor de tarjeta-botón |
| Body | 16 / 400–700 | filas de lista, botones, valores |
| Small | 14 / 400–700 | fechas, notas, chips |
| Label | 12–13 / 700 | rótulos, nombres de destino, pie |
Cifras tabulares siempre. Pesos usados: 400, 700, 900 (900 solo en cifras héroe). Medida de lectura ≤ 62ch en notas.

## Íconos
- Un solo set de **trazo**: viewBox 24, `stroke-width 2`, puntas y uniones redondas, `currentColor`, dibujado en línea (objeto `IC` en `js/app.js`, helper `ico(nombre, tamaño)`). Sin CDN, sin emoji, sin glifos Unicode.
- Tamaños: 24 en filas y navegación, 20 en tarjetas/botones, 18 en chips y rótulos, 14 en subtítulos.
- Excepción documentada: el delta (▲ ▼ −) es un triángulo relleno de 12 px, porque es un indicador de variación, no un ícono.
- Todo ícono es decorativo (`aria-hidden`) y va acompañado de texto o de `aria-label` en el botón.
- Objetivo táctil mínimo **48 × 48** (el ícono puede ser menor; el botón no). Margen negativo para el ⓘ.

## Patrones de componentes
- **Rótulo (Hoy):** una sola pieza cobalto/sol con el número (Display) y la apuesta (Hero) separados por un filete; ⓘ abre «Cómo se calcula».
- **Franja (`.strip`):** 2–3 celdas con valor + etiqueta corta (si sale / si no sale; metas · quiebras · días).
- **Tarjeta-botón (`.tile`):** ícono + etiqueta, valor, medidor de 6 px; abre una hoja con el detalle. Máximo dos por fila.
- **Lista (`.list` / `.li`):** ícono 24 · título 16 · subtítulo 13 · valor a la derecha (stepper, switch, chevron o cifra). Mín. 56 px, divisores de 1 px.
- **Grupo de Ajustes:** título 13 px en `--primary` + ⓘ, lista debajo. Filas que abren hoja llevan chevron.
- **Control segmentado:** 48 px; la opción activa se rellena y lleva barra inferior (no solo color).
- **Chip:** 36 px visibles dentro de 48 px de toque; ícono + 1–2 palabras.
- **Hoja inferior:** título + cerrar (✕), filas clave–valor, notas de ≤ 2 líneas; foco atrapado, Esc cierra, devuelve el foco al origen.
- **Avisos:** fila compacta (`.alertrow`) con ícono y 3–5 palabras; el detalle vive en la hoja de Riesgo.
- **Snackbar:** transitorio, acción «Deshacer» cuando se puede revertir; diálogo solo para restablecer.
- **Navegación:** barra inferior de 4 destinos, píldora sol en el activo, etiqueta siempre visible.

## Qué se movió detrás de un toque
Cómo se calcula la apuesta, detalle de sesión (saldo, capital, meta), riesgo y límites, ganancia y estadísticas finas, el peor momento histórico,
explicación de estrategia y límites, texto de juego responsable, origen del número.

## No hacer
Tarjetas apiladas o anidadas · párrafos de más de dos líneas en pantalla principal · color como única señal · íconos de más de un estilo ·
objetivos táctiles < 48 px · cifras gigantes que no sean el número jugado · animaciones decorativas.
