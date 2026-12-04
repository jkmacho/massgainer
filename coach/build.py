#!/usr/bin/env python3
"""Genera index.html (Massgainer Coach, la app principal) a partir de la app clásica (old/index.html).

Coach usa el mismo motor, los mismos datos y el mismo formato que la clásica; solo cambia la experiencia
(pantalla Hoy, modo guiado, logros). Cada parche comprueba que el texto que cambia existe una sola vez:
si la clásica cambia y un parche deja de encajar, el script falla en vez de generar algo roto.

La versión de Coach sale de VERSION en sw.js (raíz). Los service workers (sw.js y old/sw.js) se mantienen a mano.

Uso, desde la raíz del repositorio:  python3 -I coach/build.py
"""
import os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)

src = open(os.path.join(ROOT, 'old', 'index.html'), encoding='utf-8').read()
js = open(os.path.join(HERE, 'coach.js'), encoding='utf-8').read()
css = open(os.path.join(HERE, 'coach.css'), encoding='utf-8').read()
m = re.search(r"const VERSION = '([^']+)';", open(os.path.join(ROOT, 'sw.js'), encoding='utf-8').read())
if not m: sys.exit('No encuentro VERSION en sw.js')
VERSION = m.group(1)

def rep(old, new, count=1):
    global src
    n = src.count(old)
    if n != count:
        sys.exit('El parche no encaja (%d veces en vez de %d): %r' % (n, count, old[:90]))
    src = src.replace(old, new)

def rep_re(pattern, new):
    global src
    found = re.findall(pattern, src)
    if len(found) != 1:
        sys.exit('El parche no encaja (%d veces): %r' % (len(found), pattern))
    src = re.sub(pattern, new, src)

# Rutas: la clásica vive en /old/ (rutas con ../); Coach está en la raíz
rep('<title>Diario de fuerza</title>', '<title>Massgainer Coach</title>')
rep('<link rel="icon" href="../icon-192.png"', '<link rel="icon" href="icon-192.png"')
rep('<script src="../ejercicios.js"></script>', '<script src="ejercicios.js"></script>')
rep("const exImg = (id, n) => '../ex/'", "const exImg = (id, n) => 'ex/'")
rep_re(r"const APP_VERSION = '[^']+';", "const APP_VERSION = '%s';" % VERSION)
rep("Diario de fuerza (clásica) · versión '", "Massgainer Coach · versión '")
rep(" +\n    '<p class=\"small\" style=\"text-align:center\"><a href=\"../\">Abrir Massgainer Coach</a></p>'", "")

# CSS nuevo al final del de la clásica
rep('</style>', css + '\n</style>')

# Pestañas: Hoy, Entrenar, Historial, Progreso, Logros y Más (Guía, Pruebas, RM y Ajustes van dentro de Más)
rep_re(r"const TABS = \[\[[^\n]*\]\];",
       "const TABS = [['hoy', 'Hoy'], ['train', 'Entrenar'], ['history', 'Historial'], ['progress', 'Progreso'], ['logros', 'Logros'], ['mas', 'Más']];")
rep("'<button data-act=\"tab\" data-v=\"' + t[0] + '\"' + (S.tab === t[0] ? ' aria-current=\"page\"' : '')",
    "'<button data-act=\"tab\" data-v=\"' + t[0] + '\"' + (S.tab === t[0] || (t[0] === 'mas' && ['tests', 'rm', 'plan', 'guia'].indexOf(S.tab) >= 0) ? ' aria-current=\"page\"' : '')")
rep("const body = { train:viewTrain, history:viewHistory, progress:viewProgress, tests:viewTests, rm:viewRM, plan:viewPlan }[S.tab]();",
    "const body = ({ hoy:viewHoy, train:viewTrain, history:viewHistory, progress:viewProgress, logros:viewLogros, mas:viewMas, guia:viewGuia, tests:viewTests, rm:viewRM, plan:viewPlan }[S.tab] || viewHoy)();")
rep("PROFILE = id; S.tab = 'train'; rememberProfile();", "PROFILE = id; S.tab = 'hoy'; rememberProfile();")

# Funciones de la clásica que la capa nueva envuelve
rep('function viewTrain(){', 'function viewTrainList(){')
rep('function paintRest(){', 'function paintRest0(){')
rep('function onClick(act, ds){', 'function onClick0(act, ds){')
# Al marcar una serie, el modo guiado pasa a la siguiente
rep("  if (!d.startedAt) d.startedAt = Date.now();\n  saveDrafts();\n  const pr = draftProgress(d);",
    "  if (!d.startedAt) d.startedAt = Date.now();\n  fzAfterDone(d, Number(i), s);\n  saveDrafts();\n  const pr = draftProgress(d);")
# Guardar: cómo venía (si se dijo) y, al acabar, celebración en Hoy
rep("  if (d.startedAt) { rec.startedAt = d.startedAt;", "  if (d.mood) rec.mood = d.mood;\n  if (d.startedAt) { rec.startedAt = d.startedAt;")
rep("  const before = computeRecords();\n  S.saving = true; render();",
    "  const before = computeRecords(), badgesBefore = earnedIds();\n  S.saving = true; render();")
rep("    S.active = null; S.tab = 'history'; S.confirmDiscard = false; stopRest();",
    "    S.active = null; S.hoyKey = null; S.tab = 'hoy'; S.confirmDiscard = false; stopRest();")
rep("    let n = 0; for (const id of Object.keys(after)) if (!before[id]) n += Object.keys(after[id]).length;",
    "    let n = 0; for (const id of Object.keys(after)) if (!before[id]) n += Object.keys(after[id]).length;\n    coachSaved(rec, badgesBefore, n);")

# La capa nueva, dentro del mismo ámbito que el motor, justo antes del arranque
rep("{ const lp = lastProfile(); if (lp) chooseProfile(lp); else render(); }", js + "\n{ const lp = lastProfile(); if (lp) chooseProfile(lp); else render(); }")

out = os.path.join(ROOT, 'index.html')
open(out, 'w', encoding='utf-8').write(src)
print('index.html generado (%d líneas), versión %s' % (src.count('\n'), VERSION))
