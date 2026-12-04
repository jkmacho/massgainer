# Massgainer Coach (app principal)

Pantalla **Hoy** (qué toca, cuánto dura, cómo viene, consejos, semana y objetivos), **modo guiado** (un ejercicio y una serie cada vez, con descanso a pantalla completa y "¿cómo ha ido?"), resumen y celebración al guardar, **logros** y una **guía** del plan. En Entrenar se puede pasar entre modo guiado y lista.

## Cómo está organizado el repositorio
- `/` (raíz): Coach. `index.html` se **genera**, no se edita a mano. `sw.js` y `manifest.webmanifest` sí se editan.
- `old/`: la app clásica, intacta (con su `sw.js` y manifiesto), por si hace falta. Es la **fuente** de Coach: `index.html` de la raíz sale de `old/index.html`.
- `coach/coach.js` y `coach/coach.css`: lo que añade Coach.
- `v2/`: solo redirige a la raíz y borra el service worker antiguo (de cuando Coach estuvo en `/v2/`).
- Los dos usan el mismo motor, los mismos datos (mismo origen, mismas claves y la misma nube) y el mismo formato de sesión.

## Flujo
- Cambios de Coach: editar `coach/coach.js` o `coach/coach.css` y ejecutar, desde la raíz: `python3 -I coach/build.py`.
- Cambios del motor (algo que valga para las dos): editar `old/index.html` y volver a generar.
- Al publicar: subir `VERSION` en `sw.js` (es la versión de Coach; `build.py` la copia a `APP_VERSION`) y, si se toca la clásica, `VERSION` en `old/sw.js` y `APP_VERSION` en `old/index.html` (tienen que coincidir).
- Si un parche de `build.py` deja de encajar, el script falla y dice cuál.
- Cachés: Coach `massgainer-<ver>`, clásica `old-<ver>`.
