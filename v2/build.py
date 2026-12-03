#!/usr/bin/env python3
"""Monta v2/index.html (Massgainer Coach) a partir de la app clásica (../index.html).

La v2 usa el mismo motor, los mismos datos y el mismo formato que la clásica; solo cambia la experiencia
(pantalla Hoy, modo guiado, logros). Cada parche comprueba que el texto que cambia existe una sola vez:
si la clásica cambia y un parche deja de encajar, el script falla en vez de generar algo roto.

Uso: python3 -I v2/build.py   (desde la raíz del repositorio)
"""
import os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
COACH_VERSION = 'c1'

src = open(os.path.join(ROOT, 'index.html'), encoding='utf-8').read()
js = open(os.path.join(HERE, 'coach.js'), encoding='utf-8').read()
css = open(os.path.join(HERE, 'coach.css'), encoding='utf-8').read()

def rep(old, new, count=1):
    global src
    n = src.count(old)
    if n != count:
        sys.exit('El parche no encaja (%d veces en vez de %d): %r' % (n, count, old[:90]))
    src = src.replace(old, new)

def rep_re(pattern, new):
    import re
    global src
    m = re.findall(pattern, src)
    if len(m) != 1:
        sys.exit('El parche no encaja (%d veces): %r' % (len(m), pattern))
    src = re.sub(pattern, new, src)

# Rutas: la v2 vive en /v2/ y comparte ejercicios, fotos e iconos con la clásica
rep('<title>Diario de fuerza</title>', '<title>Massgainer Coach</title>')
rep('<link rel="icon" href="icon-192.png"', '<link rel="icon" href="../icon-192.png"')
rep('<script src="ejercicios.js"></script>', '<script src="../ejercicios.js"></script>')
rep("const exImg = (id, n) => 'ex/'", "const exImg = (id, n) => '../ex/'")
rep_re(r"const APP_VERSION = '[^']+';", "const APP_VERSION = '%s';" % COACH_VERSION)
rep("'<p class=\"small muted\" style=\"text-align:center;margin:18px 0 4px\">Diario de fuerza · versión '",
    "'<p class=\"small muted\" style=\"text-align:center;margin:18px 0 4px\">Massgainer Coach · versión '")

# CSS nuevo al final del de la clásica
rep('</style>', css + '\n</style>')

# Pestañas: Hoy, Entrenar, Historial, Progreso, Logros y Más (Pruebas, RM y Ajustes van dentro de Más)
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

out = os.path.join(HERE, 'index.html')
open(out, 'w', encoding='utf-8').write(src)
print('v2/index.html generado (%d líneas)' % src.count('\n'))

# Service worker propio de la v2 (alcance /v2/), sacado del de la clásica
sw = open(os.path.join(ROOT, 'sw.js'), encoding='utf-8').read()
def swrep(old, new):
    global sw
    if sw.count(old) != 1:
        sys.exit('El parche del service worker no encaja: %r' % old[:90])
    sw = sw.replace(old, new)
swrep('// Service worker del diario: funciona sin conexión.', '// Service worker de Massgainer Coach (v2): funciona sin conexión. Generado por v2/build.py a partir de ../sw.js.')
import re
sw, n = re.subn(r"const VERSION = '[^']+';", "const VERSION = '%s';" % COACH_VERSION, sw)
if n != 1: sys.exit('VERSION no encaja en sw.js')
swrep("const CACHE = 'diario-eric-' + VERSION;", "const CACHE = 'coach-' + VERSION;")
swrep("const SHELL = ['./', 'index.html', 'ejercicios.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png'];",
      "const SHELL = ['./', 'index.html', '../ejercicios.js', 'manifest.webmanifest', '../icon-192.png', '../icon-512.png', '../icon-maskable-512.png'];")
swrep("try { importScripts('ejercicios.js'); } catch (e) {}", "try { importScripts('../ejercicios.js'); } catch (e) {}")
swrep("'ex/' + encodeURIComponent(x.id)", "'../ex/' + encodeURIComponent(x.id)")
swrep("keys.filter(k => k.startsWith('diario-eric-') && k !== CACHE)", "keys.filter(k => k.startsWith('coach-') && k !== CACHE)")
swrep("  // La v2 (Massgainer Coach, carpeta v2/) tiene su propio service worker: aquí no se toca ni se guarda\n  if (url.pathname.includes('/v2/')) return;\n", "")
open(os.path.join(HERE, 'sw.js'), 'w', encoding='utf-8').write(sw)
print('v2/sw.js generado')
