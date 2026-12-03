# Massgainer Coach (v2)

Otra forma de usar el mismo diario: pantalla **Hoy** (qué toca, cuánto dura, cómo viene, consejos, semana y objetivos), **modo guiado** (un ejercicio y una serie cada vez, con descanso a pantalla completa y "¿cómo ha ido?"), resumen y celebración al guardar, **logros** y una **guía** del plan.

- Usa el mismo motor, los mismos datos y el mismo formato que la app clásica (`../index.html`): se puede pasar de una a otra cuando se quiera.
- `index.html` y `sw.js` se **generan**: no se editan a mano. Se cambian `coach.js` y `coach.css` y se ejecuta, desde la raíz del repositorio:

```
python3 -I v2/build.py
```

- Al publicar una versión nueva de la v2, subir `COACH_VERSION` en `build.py`.
- Si la clásica cambia y algún parche deja de encajar, `build.py` falla y dice cuál.
