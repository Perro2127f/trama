# TRAMA — Duelo de estrategia con peones y muros

**TRAMA** es un juego web de estrategia abstracta para 1 o 2 jugadores construido con React, TypeScript, Vite y un motor puro 100% testeable con Vitest. Funciona en móvil (táctil) y en escritorio.

## Reglas del Juego
- Tablero de **9×9 celdas** (81 posiciones), con perspectiva tipo arena: **tú siempre juegas abajo y el enemigo arriba**.
- Cada jugador empieza con un peón en su base (columna central) y dispone de **muros de 2 celdas** (horizontales o verticales).
- En cada turno se hace **una sola acción**: mover el peón una casilla en ortogonal (con salto recto o salto diagonal si el rival está bloqueado detrás) o colocar un muro.
- Los muros no pueden solaparse ni cruzarse, y la **regla anti-encierro** (validada con BFS) prohíbe dejar a cualquier jugador sin camino libre hacia su meta.
- Cada jugador tiene su propio reloj con incremento por jugada; si se agota, pierde.

### Variantes
| Variante | Objetivo | Muros | Ritmo |
| --- | --- | --- | --- |
| **Clásico 9×9** | Lleva tu peón a la fila del rival | 10 | 5:00 + 3 s |
| **Caza de la Corona** | Toma la corona de E5 y vuelve a tu base | 8 | 5:00 + 3 s |
| **Rey de la Colina** | Suma 3 turnos terminando sobre E5 | 8 | 5:00 + 3 s |
| **Carrera al Centro** | Sé el primero en llegar a E5 | 6 | 3:00 + 2 s |
| **Sprint Sin Muros** | Cruza el tablero sin muros | 0 | 3:00 + 1 s |
| **2 vs 2 por Equipos** | Un peón de tu equipo llega a la fila rival | 5 por jugador | 6:00 + 3 s |

### Modos de juego
- **Local · Hotseat**: dos jugadores en el mismo dispositivo, sin conexión.
- **Práctica vs IA**: tres dificultades (Fácil, Medio, Difícil con alfa-beta).
- **Multijugador online**: salas privadas por código y partidas rankeadas con ELO (requiere Firebase).

## Interfaz y experiencia
- **Diseño mobile-first**: en el móvil la partida cabe completa en pantalla (sin scroll): HUD del enemigo arriba, tablero en el centro, tu HUD y la barra de acciones abajo. En horizontal el tablero pasa a la izquierda y los paneles a la derecha.
- **Controles táctiles para muros**: toca un hueco para ver la vista previa (verde = legal, rojo = ilegal) y confirma con **Colocar** o **Girar**; tocar dos veces el mismo hueco también confirma. Los modos **Peón / Muro H / Muro V** permiten tocar cualquier casilla sin precisión milimétrica.
- **En escritorio**: vista previa del muro al pasar el ratón, clic para colocar y panel lateral con objetivo, historial de jugadas y dificultad de la IA.
- **Guía «Cómo jugar»**: cuatro pestañas (Básicos, Muros, Variantes, Controles) accesible desde el inicio y desde la partida (pausa el reloj).
- **Reportar bugs**: formulario con tipo, título, descripción, contacto y contexto técnico; los reportes se guardan en el dispositivo y se envían a Firebase (`reports/{id}`) si está configurado. Se pueden copiar o descargar en `.txt`.
- **Ajustes**: sonido, animaciones/confeti y coordenadas del tablero (se guardan en `localStorage`).
- **Tienda y perfil**: títulos animados, iconos, temas de tablero y efectos; ligas, ELO, monedas e historial.
- **Tema visual**: superficies índigo/violeta profundas con acentos dorados; tú = azul zafiro, enemigo = carmesí. Incluye 4 paletas de tablero desbloqueables.

## Estructura del Proyecto
```text
src/
  engine/       # Motor puro (GameState, getLegalMoves, applyMove, isGameOver, BFS, ELO)
  ai/           # IA en 3 niveles (Fácil ponderado, Medio minimax, Difícil alfa-beta + heurísticas)
  multiplayer/  # Firebase Realtime Database + Auth anónima + perfiles, ranking, tienda y reportes
  ui/           # Componentes React, tablero interactivo, modales, guía, ajustes, Web Audio y confeti
tests/          # Suite de tests unitarios con Vitest
```

## Instalación y Uso Local

1. Instala las dependencias:
```bash
npm install
```

2. (Opcional, solo para modo online) Crea tu archivo `.env` a partir de `.env.example` y completa las credenciales de tu proyecto Firebase:
```bash
cp .env.example .env
```

3. Comandos disponibles:
```bash
npm run dev      # Servidor de desarrollo en Vite
npm run build    # Compilación TypeScript + bundle de producción
npm test         # Ejecuta los tests unitarios con Vitest
```

## Configuración de Firebase (Modo Online)
1. Crea un proyecto en [Firebase Console](https://console.firebase.google.com/).
2. Activa **Authentication -> Sign-in method -> Anónimo**.
3. Crea una **Realtime Database** y copia tus claves en `.env` (`VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_DATABASE_URL`, etc.).
4. Sin Firebase, la app funciona en modo local (local, IA y reportes guardados en el navegador).

## Despliegue

### Cloudflare Pages
- Build command: `npm run build`
- Build output directory: `dist`
- Agrega las variables `VITE_FIREBASE_*` en **Settings -> Environment variables**.

### Vercel
- Framework Preset: `Vite`
- Build Command: `npm run build`
- Output Directory: `dist`
- Agrega las variables `VITE_FIREBASE_*` en **Project Settings -> Environment Variables**.
