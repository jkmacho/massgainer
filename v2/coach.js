/* ======================= Coach (v2) =======================
   Capa nueva sobre el motor de la app clásica (mismos datos y mismo formato):
   - Hoy: qué toca, cuánto dura, cómo viene (ajusta series), consejos, semana, objetivos y próximo logro.
   - Entrenar en modo guiado: un ejercicio y una serie cada vez, con pasos grandes, descanso a pantalla y "¿cómo ha ido?".
   - Resumen al acabar y celebración al guardar.
   - Logros calculados del historial (no se guarda nada nuevo).
   Las sesiones se guardan igual que en la clásica, así que se puede cambiar de una a otra cuando se quiera. */

Object.assign(ICON, {
  hoy: svg('<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>'),
  logros: svg('<circle cx="12" cy="9" r="6"/><path d="M8.5 14L7 22l5-3 5 3-1.5-8"/>'),
  mas: svg('<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>'),
  spark: svg('<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/>'),
  classic: svg('<path d="M4 6h16M4 12h16M4 18h10"/>')
});

const FZ_KEY = 'fzMode';
const fzOn = () => LS.get(FZ_KEY, true) !== false;
const LEG_M = new Set(['cuadriceps', 'isquios', 'gluteo', 'gemelo', 'aductor', 'abductor']);
function musclesOf(id){
  const e = LIB.get(id); if (e && e.m && e.m.length) return e.m;
  for (const k of KEYS) { const t = (S.templates[k] || []).find(x => x.id === id); if (t && Array.isArray(t.m)) return t.m; }
  return [];
}
const isLeg = id => musclesOf(id).some(m => LEG_M.has(m));
const weekGoal = () => isEric() ? 2 : 3;
const capFirst = s => s.charAt(0).toUpperCase() + s.slice(1);
function greet(){ const h = new Date().getHours(); return h < 6 ? 'Buenas noches' : h < 14 ? 'Buenos días' : h < 21 ? 'Buenas tardes' : 'Buenas noches'; }
function ring(frac, size, label, cls){
  const r = size / 2 - 6, c = 2 * Math.PI * r, f = Math.max(0, Math.min(1, frac || 0));
  return '<div class="ring' + (cls ? ' ' + cls : '') + '"><svg viewBox="0 0 ' + size + ' ' + size + '" aria-hidden="true"><circle class="bg" cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + r + '"/>' +
    '<circle class="fg" cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + r + '" stroke-dasharray="' + c.toFixed(1) + '" stroke-dashoffset="' + (c * (1 - f)).toFixed(1) + '"/></svg><b>' + label + '</b></div>';
}

/* ---------- Cálculos sobre la sesión y el historial ---------- */
function estMin(d){
  let sec = 300;
  for (const it of d.items) {
    if (it.skip) continue;
    const n = it.reps.length, side = sideOf(it) ? 2 : 1;
    const w = it.kind === 'time' ? ((num(it.reps[0]) || it.max || 30) * side + 10) : 40 * (side === 2 ? 1.7 : 1);
    sec += n * w + n * (it.rest || S.restSec) + 30;
  }
  return Math.max(10, Math.round(sec / 300) * 5);
}
const pendingSet = it => it.skip ? -1 : it.done.findIndex(x => !x);
function fzNext(d, from){
  const n = d.items.length;
  for (let k = 0; k < n; k++) { const i = ((from || 0) + k) % n, s = pendingSet(d.items[i]); if (s >= 0) return { i, s }; }
  return null;
}
function fzState(d){
  if (!d.fz || typeof d.fz !== 'object') d.fz = { i:0, s:0, ask:null };
  const f = d.fz;
  if (f.ask != null && !d.items[f.ask]) f.ask = null;
  const it = d.items[f.i];
  if (!it || it.skip || f.s >= it.reps.length || it.done[f.s]) {
    const nx = fzNext(d, it ? f.i : 0);
    if (nx) { f.i = nx.i; f.s = nx.s; }
  }
  return f;
}
/* Tras marcar una serie (a mano, con ✓ o con el temporizador): a qué serie pasa el modo guiado */
function fzAfterDone(d, i, s){
  const f = fzState(d), it = d.items[i]; if (!it) return;
  const nx = d.items[i + 1], pv = d.items[i - 1];
  if (it.ss && nx && !nx.skip && s < nx.reps.length && !nx.done[s]) { f.i = i + 1; f.s = s; return; }
  if (pv && pv.ss && !pv.skip) { const ps = pendingSet(pv); if (ps >= 0) { f.i = i - 1; f.s = ps; return; } }
  const ps = pendingSet(it);
  if (ps >= 0) { f.i = i; f.s = ps; return; }
  if (!it.effort) f.ask = i;
  const n2 = fzNext(d, i + 1); if (n2) { f.i = n2.i; f.s = n2.s; }
}
/* Objetivo de reps (o segundos) de una serie: lo escrito; si no, lo de la serie anterior de hoy; si no, la última vez + 1 */
function fzTarget(it, s, last){
  const typed = num(it.reps[s]); if (typed != null) return typed;
  for (let j = s - 1; j >= 0; j--) if (it.done[j]) { const r = num(it.reps[j]); if (r != null) return r; }
  const p = prevSet(last, s);
  if (!p) return it.min;
  const w = num(it.setW[s]);
  if (w != null && p.w != null && w > p.w + 1e-9) return it.min;
  if (w != null && p.w != null && w < p.w - 1e-9) return p.r;
  if (it.effort === 'duro') return p.r;
  const inc = it.kind === 'time' ? 5 : 1;
  return p.r >= it.max ? p.r : Math.min(it.max, p.r + inc);
}
function stepW(it, s, dir){
  const w = num(it.setW[s]) != null ? num(it.setW[s]) : (num(it.weight) || 0), step = Number(it.step) || 0;
  const l = gearList(eqOf(it.id));
  let nw;
  if (l.length) {
    if (dir > 0) { const g = nextGear(it.id, w, step); nw = g == null ? w : g; }
    else { const dn = l.filter(g => g < w - 1e-9), ok = dn.filter(g => g <= w - step + 1e-9); nw = ok.length ? ok[ok.length - 1] : dn.length ? dn[dn.length - 1] : 0; }
  } else nw = Math.max(0, Math.round((w + dir * (step || 1)) * 100) / 100);
  setSetW(it, s, fmtNum(nw));
}
function stepR(it, s, dir, last){
  const base = num(it.reps[s]) != null ? num(it.reps[s]) : fzTarget(it, s, last);
  const nv = Math.max(0, base + dir * (it.kind === 'time' ? 5 : 1));
  if (!Array.isArray(it.repAuto)) it.repAuto = it.reps.map(() => false);
  it.reps[s] = fmtNum(nv); it.repAuto[s] = false;
}
function volumeOf(items){
  let v = 0;
  for (const it of items) { const ws = setWeights(it); (it.sets || []).forEach((r, j) => { const w = ws[j]; if (w > 0 && r > 0 && it.kind !== 'time') v += w * r; }); }
  return Math.round(v);
}
/* Volumen de lo hecho hoy en el borrador (series marcadas) */
function draftVolume(d){
  let v = 0;
  for (const it of d.items) if (!it.skip && it.kind !== 'time') it.done.forEach((ok, j) => { const w = num(it.setW[j]), r = num(it.reps[j]); if (ok && w > 0 && r > 0) v += w * r; });
  return Math.round(v);
}
function bestOf(id, before){
  let b = null;
  for (const s of sortedAsc()) {
    if (before && s.date > before) continue;
    for (const it of (s.items || [])) if (it.id === id) {
      const w = it.weight || 0, top = topAtW(it);
      if (!b || w > b.w || (w === b.w && top > b.top)) b = { w, top, date:s.date };
    }
  }
  return b;
}
const bestSet = id => { let m = 0; for (const s of S.sessions) for (const it of (s.items || [])) if (it.id === id) for (const r of (it.sets || [])) if (r > m) m = r; return m; };
function draftRecords(d){
  const out = [];
  for (const it of d.items) {
    if (it.skip) continue;
    const idx = it.done.map((ok, j) => ok ? j : -1).filter(j => j >= 0); if (!idx.length) continue;
    const ws = idx.map(j => num(it.setW[j]) || 0), w = Math.max(...ws);
    const top = Math.max(0, ...idx.filter(j => (num(it.setW[j]) || 0) === w).map(j => num(it.reps[j]) || 0));
    const b = bestOf(it.id); if (!b) continue;
    if (w > b.w) out.push(it.name + ': ' + fmtNum(w) + ' kg');
    else if (w === b.w && top > b.top) out.push(it.name + ': ' + fmtNum(top) + (it.kind === 'time' ? ' s' : ' reps') + (w ? ' con ' + fmtNum(w) + ' kg' : ''));
  }
  return out;
}
function lastSameSession(k){ return sortedDesc().find(s => s.session === k) || null; }

/* ---------- Cómo viene hoy: ajusta las series antes de empezar ---------- */
const MOODS = [['ganas', '🔥', 'Con ganas'], ['normal', '🙂', 'Normal'], ['cansado', '😴', 'Cansado'], ['agujetas', '🦵', 'Agujetas']];
const MOOD_TXT = {
  ganas: 'Día bueno: si el primer ejercicio sale fácil, que pruebe a subir.',
  normal: 'Sesión tal cual está en el plan.',
  cansado: 'Una serie menos en los ejercicios de 3 o más series, y sin subir peso.',
  agujetas: 'Una serie menos en los ejercicios de pierna, con el peso de la última vez. Moverse ayuda a que se pasen.'
};
/* Al preparar la sesión (antes de la primera serie): el peso propuesto ya puesto en las series */
function applySug(d){
  for (const it of d.items) {
    if (it.done.some(Boolean) || !showWeight(it)) continue;
    const sg = suggest(it, lastEntry(it.id));
    if (sg.weight != null) { const v = fmtNum(sg.weight); it.weight = v; it.setW = it.setW.map((w, j) => it.done[j] ? w : v); }
  }
}
function prepDraft(d){
  if (d.sugApplied || d.items.some(it => it.done.some(Boolean))) return;
  applySug(d); applyMood(d); d.sugApplied = true; saveDrafts();
}
function applyMood(d){
  for (const it of d.items) {
    if (it.done.some(Boolean)) continue;
    const hold = d.mood === 'cansado' || (d.mood === 'agujetas' && isLeg(it.id)), l = hold ? lastEntry(it.id) : null;
    if (l && l.item.weight != null) { const lw = l.item.weight; it.setW = it.setW.map((w, j) => !it.done[j] && num(w) > lw ? fmtNum(lw) : w); if (num(it.weight) > lw) it.weight = fmtNum(lw); }
    let n = it.n || it.reps.length;
    if (d.mood === 'cansado' && n >= 3) n--;
    if (d.mood === 'agujetas' && isLeg(it.id) && n >= 2) n--;
    while (it.reps.length > n) { it.reps.pop(); it.setW.pop(); it.done.pop(); if (Array.isArray(it.repAuto)) it.repAuto.pop(); }
    while (it.reps.length < n) { it.reps.push(''); it.setW.push(it.setW.length ? it.setW[it.setW.length - 1] : it.weight); it.done.push(false); if (Array.isArray(it.repAuto)) it.repAuto.push(false); }
  }
}

/* ---------- Consejos del día ---------- */
function coachTips(d, k, nk){
  const out = [], t = todayISO(), lastS = sortedDesc()[0], started = !!d.startedAt, wk = weekCount(), goal = weekGoal();
  if (staleDraft(d)) out.push({ ic:'⚠️', cls:'warn', t:'La sesión ' + k + ' del ' + fmtDate(d.date || d.created) + ' no se guardó. Se puede terminar y guardar con su fecha, o descartar.' });
  if (!started && lastS && lastS.date === t) {
    const gapDays = isEric() ? 2 : 1, nd = addDays(t, gapDays + 1);
    out.push({ ic:'🛌', cls:'warn', t:'Hoy ya ha entrenado: toca descansar. Próxima sesión (' + nextSessionKey() + '): a partir del ' + fmtLong(nd) + '.' });
  }
  else if (!started && lastS && lastS.date === addDays(t, -1)) out.push({ ic:'🛌', cls:'warn', t:'Ayer ya entrenó. Mejor dejar A y B para mañana, o la Libre suave.' });
  if (!started && lastS && lastS.date < t) {
    const gap = Math.round((parseISO(t) - parseISO(lastS.date)) / 864e5);
    if (gap >= (isEric() ? 5 : 4)) out.push({ ic:'⏰', cls:'warn', t:'Han pasado ' + gap + ' días desde la última sesión. ¡Toca volver!' });
    const lastAB = sortedDesc().find(x => x.session === 'A' || x.session === 'B');
    if ((k === 'A' || k === 'B') && lastAB && lastAB.session === k && nk !== k)
      out.push({ ic:'🔁', cls:'warn', t:'La última vez (' + fmtDate(lastAB.date) + ') también fue la ' + k + '.', btn:['hoy-key', nk, 'Hacer la ' + nk] });
  }
  if (wk >= goal) out.push({ ic:'✅', cls:'good', t:'Semana cumplida: ' + wk + ' de ' + goal + ' sesiones.' + (isEric() && wk >= 3 ? ' Con 2-3 es suficiente; el descanso también hace crecer.' : '') });
  if (isEric()) {
    const cp = upcomingCp();
    if (cp && cp.date <= t) out.push({ ic:'📋', t:'Tocan las pruebas de ' + cp.label.toLowerCase() + '.', btn:['tab', 'tests', 'Ir a Pruebas'] });
    else if (cp && cp.date <= addDays(t, 14)) out.push({ ic:'📋', t:'Pruebas la semana del ' + fmtDate(cp.date) + '.' });
    const ph = phaseFor(t);
    if (ph) out.push({ ic:'🧭', t: ph.summer ? 'Verano: mantener con 1-2 sesiones, deporte y juego.' : 'Fase ' + ph.n + ' · ' + ph.name + ' (' + ph.reps + ') hasta el ' + fmtDate(ph.end) + '.' });
  }
  if (d.mood && d.mood !== 'normal') out.push({ ic: MOODS.find(m => m[0] === d.mood)[1], t: MOOD_TXT[d.mood] });
  return out;
}
const tipsHtml = l => l.length ? '<ul class="tips">' + l.map(x => '<li class="' + (x.cls || '') + '"><span aria-hidden="true">' + x.ic + '</span><span>' + esc(x.t) +
  (x.btn ? '<button class="btn-text" data-act="' + x.btn[0] + '" data-v="' + esc(x.btn[1]) + '">' + esc(x.btn[2]) + '</button>' : '') + '</span></li>').join('') + '</ul>' : '';

/* ---------- Objetivos ---------- */
function firstPullup(){
  for (const c of allCps()) { const v = S.tests[c.id] && S.tests[c.id].vals; if (v && v.dominadas > 0) return S.tests[c.id].date || c.date; }
  for (const s of sortedAsc()) for (const it of (s.items || [])) if ((it.id === 'dominadas' || it.id === 'dominadas_supinas') && (it.sets || []).some(r => r > 0)) return s.date;
  return null;
}
function viewGoals(){
  const blocks = [], inPlan = id => KEYS.some(k => (S.templates[k] || []).some(x => x.id === id));
  if (inPlan('j_dominada_goma') || inPlan('colgado_arriba') || inPlan('bajadas')) {
    const done1 = firstPullup(), steps = [];
    let sum = 0, cnt = 0;
    if (inPlan('colgado_arriba')) { const h = bestSet('colgado_arriba'); steps.push([h >= 15, 'Aguantar 15 s con la barbilla arriba', fmtNum(h) + ' s']); sum += Math.min(1, h / 15); cnt++; }
    if (inPlan('j_dominada_goma')) {
      const l = lastEntry('j_dominada_goma'), m = l ? Math.min(...l.item.sets) : 0;
      steps.push([m >= 8, '3 × 8 con la goma' + (l && l.item.band ? ' (ahora: ' + l.item.band + ')' : ''), l ? l.item.sets.map(fmtNum).join('·') : '—']); sum += Math.min(1, m / 8); cnt++;
    }
    steps.push([!!done1, 'Primera dominada sin goma', done1 ? fmtDate(done1) : '']);
    const pct = done1 ? 100 : Math.min(95, Math.round(sum / Math.max(1, cnt) * 90));
    blocks.push('<div class="goal"><div class="g-top"><b>' + (done1 ? '🏆 ' : '🎯 ') + 'Primera dominada</b><small>' + pct + ' %</small></div><div class="bar2"><i style="width:' + pct + '%"></i></div>' +
      '<ul class="steps">' + steps.map(s => '<li class="' + (s[0] ? 'ok' : '') + '">' + esc(s[1]) + '<em>' + esc(s[2]) + '</em></li>').join('') + '</ul></div>');
  }
  /* Marcas: peso actual frente al mejor de siempre en los ejercicios con peso del plan */
  const seen = new Set(), marks = [];
  for (const k of ['A', 'B']) for (const t of (S.templates[k] || [])) {
    if (seen.has(t.id) || t.kind === 'time' || !(Number(t.step) > 0)) continue; seen.add(t.id);
    const l = lastEntry(t.id), b = bestOf(t.id); if (!l || !b || !(b.w > 0)) continue;
    marks.push({ name:t.name, cur:l.item.weight || 0, best:b.w, date:b.date });
  }
  const below = marks.filter(m => m.cur < m.best).sort((a, b) => a.cur / a.best - b.cur / b.best).slice(0, 3), atBest = marks.length - marks.filter(m => m.cur < m.best).length;
  if (marks.length) blocks.push('<div class="goal"><div class="g-top"><b>💪 Marcas</b><small>' + atBest + ' de ' + marks.length + ' en su mejor peso</small></div>' +
    (below.length ? '<ul class="steps">' + below.map(m => '<li>' + esc(m.name) + ': ' + fmtNum(m.cur) + ' kg<em>mejor ' + fmtNum(m.best) + ' kg · ' + fmtDate(m.date) + '</em></li>').join('') + '</ul>'
      : '<p class="small muted">Todos los ejercicios con peso están en su mejor marca.</p>') + '</div>');
  const nb = nextBadge();
  if (nb) blocks.push('<div class="goal"><div class="g-top"><b>' + nb.ic + ' Próximo logro: ' + esc(nb.name) + '</b><small>' + Math.round(nb.prog * 100) + ' %</small></div><div class="bar2"><i style="width:' + Math.round(nb.prog * 100) + '%"></i></div>' +
    '<p class="small muted">' + esc(nb.desc) + ' <button class="btn-text" data-act="tab" data-v="logros">Ver logros</button></p></div>');
  return blocks.length ? '<section class="card"><h2 class="section-title" style="margin-top:0">Objetivos</h2>' + blocks.join('') + '</section>' : '';
}

/* ---------- Logros (se calculan del historial; nada nuevo que guardar) ---------- */
function badgeList(){
  const ss = sortedAsc(), out = [];
  const add = (id, ic, name, desc, date, prog) => out.push({ id, ic, name, desc, date: date || null, prog: date ? 1 : Math.max(0, Math.min(0.99, prog || 0)) });
  [1, 5, 10, 25, 50, 100].forEach(n => add('ses' + n, n === 1 ? '🏁' : n >= 50 ? '🏛️' : '🏋️', n === 1 ? 'Primera sesión' : n + ' sesiones', n === 1 ? 'Guardar la primera sesión.' : 'Llegar a ' + n + ' sesiones guardadas.', ss[n - 1] && ss[n - 1].date, ss.length / n));
  /* Rachas: semanas seguidas con al menos 2 sesiones */
  const wk = {}; for (const s of ss) { const w = weekStart(s.date); wk[w] = (wk[w] || 0) + 1; }
  const reach = {}; let run = 0, best = 0;
  if (ss.length) for (let w = weekStart(ss[0].date), end = weekStart(todayISO()); w <= end; w = addDays(w, 7)) {
    if ((wk[w] || 0) >= 2) { run++; if (run > best) best = run; for (const n of [2, 4, 8, 12, 26]) if (run >= n && !reach[n]) reach[n] = addDays(w, 6) > todayISO() ? todayISO() : addDays(w, 6); }
    else if (w !== end) run = 0;
  }
  [2, 4, 8, 12, 26].forEach(n => add('racha' + n, n >= 12 ? '🔥' : '📅', n + ' semanas seguidas', n + ' semanas seguidas con 2 sesiones o más.', reach[n], best / n));
  /* Récords */
  const recs = computeRecords(), recDates = [];
  for (const s of ss) if (recs[s.id]) for (let j = 0; j < Object.keys(recs[s.id]).length; j++) recDates.push(s.date);
  [1, 10, 25, 50, 100].forEach(n => add('rec' + n, n === 1 ? '⭐' : '🌟', n === 1 ? 'Primer récord' : n + ' récords', 'Superar ' + (n === 1 ? 'una marca' : n + ' marcas') + ' (más peso, o más reps con el mismo).', recDates[n - 1], recDates.length / n));
  /* Volumen de una sesión */
  const vols = isEric() ? [500, 1000, 2000] : [2000, 4000, 6000];
  let maxV = 0; const vDate = {};
  for (const s of ss) { const v = volumeOf(s.items || []); if (v > maxV) maxV = v; for (const x of vols) if (v >= x && !vDate[x]) vDate[x] = s.date; }
  vols.forEach(x => add('vol' + x, '🏗️', (x >= 1000 ? fmtNum(x / 1000) + ' t' : x + ' kg') + ' en una sesión', 'Sumar ' + (x === 1000 ? '1 tonelada' : x > 1000 ? fmtNum(x / 1000) + ' toneladas' : x + ' kg') + ' (kg × reps) en una sesión.', vDate[x], maxV / x));
  /* Mes completo */
  const per = {}; let mDate = null, mBest = 0, mGoal = isEric() ? 8 : 12;
  for (const s of ss) { const m = s.date.slice(0, 7); per[m] = (per[m] || 0) + 1; if (per[m] > mBest) mBest = per[m]; if (per[m] >= mGoal && !mDate) mDate = s.date; }
  add('mes', '🗓️', 'Mes de hierro', mGoal + ' sesiones en un mismo mes.', mDate, mBest / mGoal);
  /* Sesión larga */
  let sDate = null, sBest = 0;
  for (const s of ss) { const n = (s.items || []).reduce((a, it) => a + (it.sets || []).length, 0); if (n > sBest) sBest = n; if (n >= 20 && !sDate) sDate = s.date; }
  add('series20', '💯', '20 series', 'Hacer 20 series o más en una sesión.', sDate, sBest / 20);
  /* Dominada */
  const fp = firstPullup();
  add('dominada', '🧗', 'Primera dominada', 'Una dominada sin goma, con la barbilla por encima de la barra.', fp, fp ? 1 : Math.min(0.9, bestSet('colgado_arriba') / 15 * 0.5 + (lastEntry('j_dominada_goma') ? Math.min(...lastEntry('j_dominada_goma').item.sets) / 8 * 0.4 : 0)));
  const bands = []; let bDate = null;
  for (const s of ss) for (const it of (s.items || [])) if (it.band) { const b = bandKey(it.band); if (!bands.includes(b)) { bands.push(b); if (bands.length === 2) bDate = s.date; } }
  if (KEYS.some(k => (S.templates[k] || []).some(x => x.id === 'j_dominada_goma'))) add('goma', '🪢', 'Goma más fina', 'Pasar a una goma más fina en las dominadas.', bDate, bands.length ? 0.5 : 0);
  /* Pruebas y ejercicios de tiempo (Eric) */
  if (isEric()) {
    const testDate = (id, min) => { for (const c of allCps()) { const v = S.tests[c.id] && S.tests[c.id].vals; if (v && v[id] >= min) return S.tests[c.id].date || c.date; } return null; };
    const testBest = id => Math.max(0, ...allCps().map(c => (S.tests[c.id] && S.tests[c.id].vals && S.tests[c.id].vals[id]) || 0));
    const hang = (() => { for (const s of ss) for (const it of (s.items || [])) if (it.id === 'colgado_arriba' && (it.sets || []).some(r => r >= 15)) return s.date; return testDate('colgarriba', 15); })();
    add('colg15', '⏱️', '15 s arriba', 'Aguantar 15 s con la barbilla por encima de la barra.', hang, Math.max(bestSet('colgado_arriba'), testBest('colgarriba')) / 15);
    let pl = testDate('plancha', 120); if (!pl) for (const s of ss) for (const it of (s.items || [])) if (it.id === 'plancha' && (it.sets || []).some(r => r >= 120) && !pl) pl = s.date;
    add('plancha2', '🧱', 'Plancha de 2 minutos', 'Aguantar 2 minutos de plancha.', pl, Math.max(testBest('plancha'), bestSet('plancha')) / 120);
    add('salto150', '🦘', 'Salto de 150 cm', 'Saltar 150 cm con los pies juntos en las pruebas.', testDate('salto', 150), testBest('salto') / 150);
    add('goblet20', '🏆', 'Goblet al tope', '20 sentadillas goblet en las pruebas.', testDate('goblet', 20), testBest('goblet') / 20);
  } else {
    /* Adultos: fuerza relativa al peso corporal de la ficha */
    const ws = (S.ficha.medidas || []).filter(m => m.w > 0).sort((a, b) => a.date < b.date ? -1 : 1), bw = ws.length ? ws[ws.length - 1].w : null;
    if (bw) {
      const lifts = [['j_peso_muerto', 1, 'Peso muerto con su peso'], ['j_peso_muerto', 1.5, 'Peso muerto con 1,5 veces su peso'], ['j_sentadilla', 1, 'Sentadilla con su peso'], ['j_press_banca', 0.75, 'Banca con 3/4 de su peso'], ['j_press_banca', 1, 'Banca con su peso']];
      for (const [id, x, name] of lifts) {
        const target = bw * x; let date = null, bestW = 0;
        for (const s of ss) for (const it of (s.items || [])) if (it.id === id) { const w = Math.max(0, ...setWeights(it).filter((w2, j) => (it.sets[j] || 0) >= 1)); if (w > bestW) bestW = w; if (w >= target && !date) date = s.date; }
        add('bw_' + id + '_' + x, '🦍', name, 'Una serie con ' + fmtNum(Math.ceil(target)) + ' kg o más (según el último peso de la ficha).', date, bestW / target);
      }
    }
  }
  return out;
}
const earnedIds = () => new Set(badgeList().filter(b => b.date).map(b => b.id));
function nextBadge(){ return badgeList().filter(b => !b.date && b.prog > 0).sort((a, b) => b.prog - a.prog)[0] || null; }
function badgeHtml(b, isNew){
  return '<div class="badge' + (b.date ? ' ok' : '') + (isNew ? ' new' : '') + '"><span class="b-ic" aria-hidden="true">' + b.ic + '</span><b>' + esc(b.name) + '</b><small>' + esc(b.desc) + '</small>' +
    (b.date ? '<small><b>' + (isNew ? '¡Nuevo! ' : '') + fmtDate(b.date) + (b.date.slice(0, 4) !== todayISO().slice(0, 4) ? ' ' + b.date.slice(0, 4) : '') + '</b></small>'
      : '<div class="bar2" role="img" aria-label="' + Math.round(b.prog * 100) + ' %"><i style="width:' + Math.round(b.prog * 100) + '%"></i></div>') + '</div>';
}
function viewLogros(){
  if (!ready()) return header('Logros') + '<p class="empty">Cargando…</p>';
  const l = badgeList(), got = l.filter(b => b.date).sort((a, b) => a.date < b.date ? 1 : -1), todo = l.filter(b => !b.date).sort((a, b) => b.prog - a.prog);
  const nw = new Set((S.celebrate && S.celebrate.badges || []).map(b => b.id));
  return header('Logros', got.length + ' de ' + l.length + ' conseguidos. Salen solos del historial y de las pruebas.') +
    (todo.length ? '<div class="b-head"><h2 class="section-title">Por conseguir</h2></div><div class="badges">' + todo.map(b => badgeHtml(b)).join('') + '</div>' : '') +
    (got.length ? '<div class="b-head"><h2 class="section-title">Conseguidos</h2></div><div class="badges">' + got.map(b => badgeHtml(b, nw.has(b.id))).join('') + '</div>' : '');
}

/* ---------- Hoy ---------- */
function weekCard(){
  const t = todayISO(), w0 = weekStart(t), goal = weekGoal(), wk = weekCount(), st = streak();
  const L = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
  const days = L.map((x, j) => '<span>' + x + '</span>').join('') + L.map((x, j) => {
    const day = addDays(w0, j), s = S.sessions.filter(z => z.date === day);
    return '<i class="' + (s.length ? 'on' : '') + (day === t ? ' today' : '') + '">' + (s.length ? esc(s.map(z => z.session).join('')) : '') + '</i>';
  }).join('');
  return '<section class="card week">' + ring(wk / goal, 76, wk + '/' + goal) +
    '<div><p class="lab">Esta semana</p><div class="days">' + days + '</div><p class="small muted" style="margin-top:6px">' +
    (st ? 'Racha: ' + st + (st === 1 ? ' semana' : ' semanas') + ' con 2 sesiones o más.' : 'Objetivo: ' + goal + ' sesiones por semana.') + '</p></div></section>';
}
function exMini(d){
  return '<ul class="ex-mini">' + d.items.map((it, i) => {
    const last = lastEntry(it.id), sug = suggest(it, last), done = it.done.length && it.done.every(Boolean), range = it.min === it.max ? String(it.min) : it.min + '-' + it.max;
    const w = num(it.setW[0]), up = /^(Sube|Te sobró: sube|Pasa a|Prueba su primera)/.test(sug.text);
    const tgt = it.kind === 'time' ? fzTarget(it, 0, last) + ' s' : (w > 0 ? fmtNum(w) + ' kg' : w === 0 && it.step > 0 ? 'sin peso' : w == null && it.step > 0 ? '—' : 'peso corp.');
    return '<li class="' + (it.skip ? 'skip' : done ? 'done' : '') + '">' + (thumb(it.id, 'mi-img', true)) +
      '<div><b>' + esc(it.name) + '</b><small class="' + (up ? 'up' : '') + '">' + esc(sug.text) + '</small></div>' +
      '<div class="mi-t">' + esc(tgt) + '<em>' + it.reps.length + ' × ' + range + (it.kind === 'time' ? ' s' : '') + '</em></div></li>';
  }).join('') + '</ul>';
}
function celebrateCard(){
  const c = S.celebrate; if (!c) return '';
  const r = c.rec, mins = r.startedAt && r.endedAt ? Math.round((r.endedAt - r.startedAt) / 60000) : null;
  const sets = r.items.reduce((a, it) => a + (it.sets || []).length, 0), vol = volumeOf(r.items);
  return '<section class="celebrate" role="status"><h2>¡Sesión ' + esc(r.session) + ' guardada!</h2><div class="stats">' +
    '<div><b>' + (mins != null ? mins + '′' : '—') + '</b><small>duración</small></div><div><b>' + sets + '</b><small>series</small></div>' +
    '<div><b>' + (c.recs || 0) + '</b><small>' + (c.recs === 1 ? 'récord' : 'récords') + '</small></div></div>' +
    (vol ? '<p class="small">Ha movido <b>' + vol.toLocaleString('es') + ' kg</b> en total.</p>' : '') +
    (c.badges.length ? '<p class="lab">Logros nuevos</p><div class="badges">' + c.badges.map(b => badgeHtml(b, true)).join('') + '</div>' : '') +
    (isEric() ? '<p class="small">🍌 Ahora, algo de comer en la próxima hora: batido, bocadillo o fruta con yogur.</p>' : '') +
    '<button class="btn-soft" data-act="cel-close">Cerrar</button></section>';
}
function viewHoy(){
  if (!ready()) return header('Hoy') + '<p class="empty">Cargando…</p>';
  const nk = nextSessionKey(), started = startedKey();
  const k = S.hoyKey && KEYS.indexOf(S.hoyKey) >= 0 ? S.hoyKey : (started || nk);
  const d = ensureDraft(k); prepDraft(d);
  const pr = draftProgress(d), live = !!d.startedAt;
  const active = d.items.filter(it => !it.skip), nSets = active.reduce((a, it) => a + it.reps.length, 0);
  const pills = KEYS.map(x => '<button data-act="hoy-key" data-v="' + x + '" aria-pressed="' + (x === k) + '">' + x + (x === nk && !(S.drafts[x] && S.drafts[x].startedAt) ? ' · toca' : '') + (S.drafts[x] && S.drafts[x].startedAt ? ' · a medias' : '') + '</button>').join('');
  const hero = '<section class="hero"><p class="hi">' + greet() + ', ' + esc(profileName()) + '.' + (k === nk && !live ? ' Hoy toca:' : '') + '</p>' +
    '<h2>Sesión ' + k + '<small>' + esc(SESSION_SUB[k]) + '</small></h2>' +
    (d.items.length ? '<div class="meta2"><span>⏱ <b>~' + estMin(d) + ' min</b></span><span><b>' + active.length + '</b> ejercicios</span><span><b>' + nSets + '</b> series</span></div>' : '') +
    (live ? '<div class="prog"><i style="width:' + Math.round(pr.done / Math.max(1, pr.total) * 100) + '%"></i></div>' : '') +
    '<button class="go-big" data-act="hoy-start" data-v="' + k + '">' + ICON.play + (live ? 'Continuar · ' + pr.done + ' de ' + pr.total + ' series' : d.items.length ? 'Empezar' : 'Elegir ejercicios') + '</button>' +
    '<div class="alt" role="group" aria-label="Sesión">' + pills + '</div></section>';
  const anyDone = d.items.some(it => it.done.some(Boolean));
  const mood = anyDone || !d.items.length ? '' : '<section class="card"><p class="lab">¿Cómo viene hoy?</p><div class="mood" role="group" aria-label="Cómo viene hoy">' +
    MOODS.map(m => '<button data-act="mood" data-v="' + m[0] + '" aria-pressed="' + ((d.mood || 'normal') === m[0]) + '"><span aria-hidden="true">' + m[1] + '</span>' + m[2] + '</button>').join('') + '</div></section>';
  const tips = coachTips(d, k, nk);
  const list = d.items.length ? '<section class="card"><div class="row between"><p class="lab">Lo que toca</p><button class="btn-text" data-act="hoy-list" data-v="' + k + '">Ver en lista</button></div>' + exMini(d) + '</section>' : '';
  return header(capFirst(fmtLong(todayISO()))) + celebrateCard() + hero + mood +
    (tips.length ? '<section class="card"><p class="lab">El entrenador dice</p>' + tipsHtml(tips) + '</section>' : '') +
    list + weekCard() + viewGoals();
}

/* ---------- Entrenar: modo guiado ---------- */
function viewTrain(){
  if (!ready()) return header('Entrenar') + '<p class="empty">Cargando…</p>';
  if (fzOn()) return viewFocus();
  return '<div class="mode-switch"><button class="btn-text" data-act="fz-mode" data-v="1">Modo guiado ›</button></div>' + viewTrainList();
}
function fzNextText(){
  const d = S.active && S.drafts[S.active]; if (!d) return '';
  if (chain) { const it = d.items[chain.i]; return it ? 'Luego arranca sola la serie ' + (chain.s + 1) + ' de ' + it.name : ''; }
  const f = d.fz || {}, it = d.items[f.i];
  if (!it || it.done[f.s] || it.skip) return '¡Último ejercicio hecho!';
  const w = num(it.setW[f.s]), r = fzTarget(it, f.s, lastEntry(it.id));
  return 'Siguiente: ' + it.name + ' · serie ' + (f.s + 1) + ' · ' + (w > 0 ? fmtNum(w) + ' kg × ' : '') + fmtNum(r) + (it.kind === 'time' ? ' s' : ' reps');
}
function paintFz(){
  const el = document.getElementById('fz-rest');
  document.body.classList.toggle('fzmode', !!el);
  if (!el) return;
  const on = !!timerEnd || !!work; el.hidden = !on; if (!on) return;
  const fg = el.querySelector('.fg'), big = el.querySelector('.ring b'), lab = el.querySelector('.r-lab'), nx = el.querySelector('.r-next');
  let frac;
  document.getElementById('fz-rb').hidden = !!work; document.getElementById('fz-wb').hidden = !work;
  document.getElementById('fz-fin').hidden = !chain; document.getElementById('fz-minus').hidden = !!chain;
  if (work) {
    el.classList.add('work');
    const prep = work.phase === 'prep', left = Math.max(0, Math.ceil(((prep ? work.prepEnd : work.end) - Date.now()) / 1000));
    big.textContent = left; lab.textContent = prep ? (work.side === 2 ? 'Cambia de lado' : 'Prepárate') : '¡Aguanta!' + (work.sides ? ' · lado ' + work.side : '');
    nx.textContent = work.name + ' · serie ' + (work.s + 1) + ' · ' + work.target + ' s'; frac = prep ? 1 : left / work.target;
  } else {
    el.classList.remove('work');
    const left = timerLeft();
    big.textContent = left ? clockText(left * 1000) : '¡Ya!'; lab.textContent = left ? 'Descanso' : 'Descanso terminado';
    nx.textContent = fzNextText(); frac = left / Math.max(1, timerTotal);
  }
  const c = Number(fg.getAttribute('stroke-dasharray')); fg.setAttribute('stroke-dashoffset', (c * (1 - Math.max(0, Math.min(1, frac)))).toFixed(1));
}
function paintRest(){ paintRest0(); paintFz(); }
function viewAsk(d, i){
  const it = d.items[i], sets = it.reps.map((r, j) => it.done[j] ? ((num(it.setW[j]) > 0 ? fmtNum(num(it.setW[j])) + '×' : '') + r) : null).filter(Boolean);
  const E = [['facil', '😎', 'Fácil', 'le sobraban reps'], ['justo', '💪', 'Justo', 'bien, con esfuerzo'], ['duro', '🥵', 'Duro', 'le costó mucho']];
  return '<section class="fz-card"><div class="fz-body fz-ask"><p class="lab">Ejercicio terminado</p><h2>¿Cómo ha ido ' + esc(it.name.toLowerCase()) + '?</h2>' +
    '<p class="small muted">Hoy: ' + esc(sets.join(' · ')) + (it.kind === 'time' ? ' s' : '') + '</p>' +
    '<div class="fz-eff">' + E.map(e => '<button class="e-' + e[0] + '" data-act="fz-eff" data-i="' + i + '" data-v="' + e[0] + '"><span aria-hidden="true">' + e[1] + '</span>' + e[2] + '<small>' + e[3] + '</small></button>').join('') + '</div>' +
    '<p class="small muted">Con esto la app decide si la próxima vez sube peso o reps.</p><button class="btn-text muted" data-act="fz-ask-skip">Ahora no</button></div></section>';
}
function viewSummary(d, k){
  const sets = d.items.reduce((a, it) => a + (it.skip ? 0 : it.done.filter(Boolean).length), 0), vol = draftVolume(d), recs = draftRecords(d);
  const prev = lastSameSession(k), pv = prev ? volumeOf(prev.items || []) : 0, mins = d.startedAt && !staleDraft(d) ? Math.round((Date.now() - d.startedAt) / 60000) : null;
  const delta = pv && vol ? Math.round((vol - pv) / pv * 100) : null;
  return '<section class="fz-card"><div class="fz-body"><p class="lab">Sesión completa</p><h2 class="section-title" style="margin:0;font-size:32px">¡Todo hecho! 🎉</h2>' +
    '<div class="stats"><div><b>' + (mins != null ? mins + '′' : '—') + '</b><small>duración</small></div><div><b>' + sets + '</b><small>series</small></div>' +
    '<div><b>' + (vol ? (vol >= 1000 ? fmtNum(Math.round(vol / 100) / 10) + ' t' : vol + ' kg') : '—') + '</b><small class="' + (delta > 0 ? 'up' : '') + '">' + (delta != null ? (delta > 0 ? '+' : '') + delta + ' % vs la última ' + k : 'volumen') + '</small></div></div>' +
    (recs.length ? '<p class="lab">Récords de hoy</p><ul class="tips">' + recs.map(r => '<li class="good"><span aria-hidden="true">⭐</span><span>' + esc(r) + '</span></li>').join('') + '</ul>' : '') +
    (d.items.some(it => !it.skip && it.done.every(Boolean) && !it.effort) ? '<p class="notice warn">Falta decir cómo fue algún ejercicio: tócalo arriba en la barra o en Lista.</p>' : '') +
    '<label class="lab" for="d-date">Fecha</label><input id="d-date" type="date" data-key="d-date" data-act="date" value="' + esc(d.date) + '">' +
    '<label class="lab" for="d-note">Notas de hoy</label><textarea id="d-note" rows="2" data-key="d-note" data-act="note" placeholder="Cómo estaba, si le molestó algo, qué le gustó…">' + esc(d.note) + '</textarea>' +
    (S.confirmOdd ? '<p class="notice warn">¿Seguro? Parece un error: ' + esc(S.confirmOdd.split('|').join(' · ')) + '. Corrígelo en Lista o pulsa otra vez.</p>' : '') +
    '<button class="btn-primary" data-act="save"' + (S.saving ? ' disabled' : '') + '>' + (S.saving ? 'Guardando…' : 'Guardar la sesión') + '</button>' +
    '<button class="btn-soft" data-act="pk-open" data-v="train">+ Añadir otro ejercicio</button></div></section>';
}
function viewFzCard(d, k, i, s){
  const it = d.items[i], last = lastEntry(it.id), sug = suggest(it, last), isTime = it.kind === 'time', showW = showWeight(it), side = sideOf(it), e = LIB.get(it.id);
  const range = it.min === it.max ? String(it.min) : it.min + '-' + it.max, tgt = fzTarget(it, s, last);
  const media = e && e.img ? '<div class="fz-media"><img src="' + exImg(it.id, 0) + '" alt="' + esc(it.name) + '">' + (e.img > 1 ? '<img src="' + exImg(it.id, 1) + '" alt="">' : '')
    : '<div class="fz-media noimg">';
  const head = media + '<span class="fz-k">' + (i + 1) + ' de ' + d.items.length + '</span><button class="fz-info" data-act="fx-open" data-v="' + esc(it.id) + '">Cómo se hace</button></div>';
  const pending = it.reps.map((_, j) => j).filter(j => !it.done[j]);
  const useBtn = showW && sug.weight != null && pending.some(j => num(it.setW[j]) !== sug.weight) ? '<button class="btn-outline" data-act="use" data-i="' + i + '" data-v="' + sug.weight + '">Usar ' + esc(fmtW(sug.weight)) + '</button>' : '';
  const wv = it.setW[s] == null ? '' : it.setW[s], rv = isEmpty(it.reps[s]) ? fmtNum(tgt) : it.reps[s], id = k + '-' + i + '-' + s;
  const wStep = showW ? '<div class="stepper"><span class="s-lab">Kg' + (/por mancuerna|por mano/i.test(it.note || '') ? ' por mancuerna' : '') + '</span><button data-act="fz-wstep" data-i="' + i + '" data-s="' + s + '" data-v="-1" aria-label="Menos peso">−</button>' +
    '<input type="text" inputmode="decimal" autocomplete="off" data-key="fzw-' + id + '" id="w-' + id + '" data-act="setw" data-i="' + i + '" data-s="' + s + '" value="' + esc(wv) + '" placeholder="kg" aria-label="Kg">' +
    '<button data-act="fz-wstep" data-i="' + i + '" data-s="' + s + '" data-v="1" aria-label="Más peso">+</button></div>' : '';
  const rStep = '<div class="stepper"><span class="s-lab">' + (isTime ? 'Segundos' : 'Reps') + (side ? ' por ' + side : '') + '</span><button data-act="fz-rstep" data-i="' + i + '" data-s="' + s + '" data-v="-1" aria-label="Menos">−</button>' +
    '<input type="text" inputmode="numeric" autocomplete="off" data-key="fzr-' + id + '" id="r-' + id + '" data-act="rep" data-i="' + i + '" data-s="' + s + '" value="' + esc(rv) + '" aria-label="' + (isTime ? 'Segundos' : 'Repeticiones') + '">' +
    '<button data-act="fz-rstep" data-i="' + i + '" data-s="' + s + '" data-v="1" aria-label="Más">+</button></div>';
  const p = prevSet(last, s);
  const prevTxt = last ? '<p class="fz-prev">La última vez (' + fmtDate(last.date) + '): <b>' + esc(entryText(last.item)) + '</b></p>' : '<p class="fz-prev">Primera vez: técnica limpia y sin prisa.</p>';
  const on = work && work.key === k && work.i === i && work.s === s;
  const main = isTime
    ? (on ? '<button class="fz-do stop" data-act="work-stop">' + ICON.stop + 'Parar</button>'
          : '<button class="fz-do play" data-act="fz-play" data-i="' + i + '" data-s="' + s + '"' + (work ? ' disabled' : '') + '>' + ICON.play + 'Empezar serie ' + (s + 1) + '</button>') +
      '<button class="btn-text muted" data-act="fz-done" data-i="' + i + '" data-s="' + s + '">Apuntar sin temporizador</button>'
    : '<button class="fz-do" data-act="fz-done" data-i="' + i + '" data-s="' + s + '">' + ICON.check + 'Serie ' + (s + 1) + ' hecha</button>';
  const chips = '<div class="fz-sets" role="group" aria-label="Series">' + it.reps.map((r, j) => it.done[j]
    ? '<button class="ok" disabled>' + ICON.check + (num(it.setW[j]) > 0 ? fmtNum(num(it.setW[j])) + '×' : '') + esc(r) + '</button>'
    : '<button class="' + (j === s ? 'cur' : '') + '" data-act="fz-set" data-i="' + i + '" data-s="' + j + '">Serie ' + (j + 1) + '</button>').join('') +
    '<button data-act="set-add" data-i="' + i + '" aria-label="Añadir serie">+</button></div>';
  const fields = (BAND_IDS.has(it.id) ? '<label class="fz-field">Goma<input type="text" autocomplete="off" id="g-' + k + '-' + i + '" data-key="g-' + k + '-' + i + '" data-act="band" data-i="' + i + '" value="' + esc(it.band || '') + '" placeholder="color"></label>' : '') +
    (HOLE_IDS.has(it.id) ? '<label class="fz-field">Agujero de la barra<input type="text" inputmode="numeric" autocomplete="off" id="h-' + k + '-' + i + '" data-key="h-' + k + '-' + i + '" data-act="hole" data-i="' + i + '" value="' + esc(it.hole || '') + '" placeholder="nº"></label>' : '');
  const sib = d.items, nx = sib[i + 1], pv = sib[i - 1];
  const ssTxt = it.ss && nx && !nx.skip ? '<p class="ex-ss">Superserie con <b>' + esc(nx.name) + '</b>: sin descanso, luego la misma serie del otro.</p>'
    : pv && pv.ss && !pv.skip ? '<p class="ex-ss">Superserie con <b>' + esc(pv.name) + '</b>: el descanso va después de este.</p>' : '';
  return '<section class="fz-card">' + head + '<div class="fz-body">' +
    '<div class="fz-name"><h2>' + esc(it.name) + '</h2><span class="tag">' + it.reps.length + ' × ' + range + (isTime ? ' s' : '') + '</span></div>' +
    '<p class="fz-set">Serie <b>' + (s + 1) + '</b> de ' + it.reps.length + (it.rest ? ' · descanso ' + restLabel(it.rest) : '') + '</p>' +
    (it.note ? '<p class="ex-note">' + esc(it.note) + '</p>' : '') + ssTxt + exNotesView(it, i, k, last) +
    '<div class="fz-sug">' + ICON.spark + '<span>' + esc(sug.text) + '</span></div>' + (useBtn ? '<div class="row">' + useBtn + '</div>' : '') +
    fields + '<div class="fz-tgt">' + wStep + rStep + '</div>' + prevTxt + main + chips +
    '<div class="fz-tools"><button class="btn-text" data-act="it-notes" data-i="' + i + '">' + (it.notesOpen ? 'Cerrar notas' : 'Notas') + '</button>' +
    (it.done.some(Boolean) ? '' : '<button class="btn-text" data-act="it-swap" data-i="' + i + '">Cambiar</button>') +
    '<button class="btn-text muted" data-act="skip" data-i="' + i + '">Saltar hoy</button></div></div></section>' +
    '<div class="fz-nav"><button data-act="fz-move" data-v="-1">‹ Anterior</button><button data-act="fz-move" data-v="1">Siguiente ›</button></div>';
}
function viewFocus(){
  const nk = nextSessionKey();
  if (!S.active) S.active = startedKey() || nk;
  const k = S.active, d = ensureDraft(k); prepDraft(d);
  const pr = draftProgress(d), f = fzState(d);
  const clock = d.startedAt && !staleDraft(d) ? '<span class="fz-clock">' + ICON.clock + '<span id="elapsed">' + clockText(Date.now() - d.startedAt) + '</span></span>' : '';
  const top = '<div class="fz-top"><div class="fz-ses">Sesión ' + k + '<small>' + esc(SESSION_SUB[k]) + ' · ' + pr.done + ' de ' + pr.total + ' series</small></div>' + clock +
    '<button class="btn-text" data-act="fz-mode" data-v="0">Lista</button></div>';
  const chooser = d.startedAt ? '' : '<div class="sessions three" role="group" aria-label="Sesión">' + KEYS.map(x => '<button class="sess" data-act="session" data-v="' + x + '" aria-pressed="' + (x === k) + '"><span class="sess-k">' + x + '</span><span class="sess-t"><b>' + SESSION_SUB[x] + '</b><small' + (x === nk ? ' class="today">Toca hoy' : '>') + '</small></span></button>').join('') + '</div>';
  const warn = coachTips(d, k, nk).filter(x => x.cls === 'warn');
  if (!d.items.length) return '<div class="fz">' + top + chooser + '<p class="empty">' + (k === 'L' ? 'Sesión vacía. Añade los ejercicios de hoy.' : 'Esta sesión no tiene ejercicios.') + '</p><button class="btn-soft" data-act="pk-open" data-v="train">+ Añadir ejercicio</button></div>';
  const steps = '<div class="fz-steps" role="group" aria-label="Ejercicios">' + d.items.map((it, i) => {
    const dn = it.done.filter(Boolean).length, tot = Math.max(1, it.reps.length), cls = it.skip ? 'skip' : dn >= tot ? 'ok' : dn ? 'part' : '';
    return '<button class="' + cls + (i === f.i && f.ask == null ? ' cur' : '') + '" style="--p:' + Math.round(dn / tot * 100) + '%" data-act="fz-go" data-i="' + i + '" aria-label="' + esc(it.name) + ': ' + dn + ' de ' + tot + ' series' + (it.skip ? ', saltado' : '') + '"></button>';
  }).join('') + '</div>';
  const restPanel = '<div id="fz-rest" class="fz-rest" hidden aria-live="polite">' + ring(1, 96, '') + '<div><p class="r-lab"></p><p class="r-next"></p></div>' +
    '<div class="r-btns" id="fz-rb"><button data-act="rest-adj" data-v="-15" id="fz-minus">−15 s</button><button data-act="rest-adj" data-v="15">+15 s</button><button data-act="rest-skip">Saltar</button><button data-act="chain-stop" id="fz-fin" hidden>Fin</button></div>' +
    '<div class="r-btns" id="fz-wb" hidden><button data-act="work-stop">Parar</button><button data-act="work-cancel">Cancelar</button></div></div>';
  const nx = fzNext(d, f.i);
  const main = f.ask != null ? viewAsk(d, f.ask) : nx ? viewFzCard(d, k, f.i, f.s) : viewSummary(d, k);
  const warm = !d.startedAt && nx ? '<ul class="tips"><li><span aria-hidden="true">🔥</span><span><b>Antes de empezar:</b> 5 minutos de calentamiento (comba, movilidad de hombros y caderas) y una serie suave del primer ejercicio, sin apuntarla.</span></li></ul>' : '';
  return '<div class="fz">' + top + chooser + (warn.length ? tipsHtml(warn) : '') + warm + steps + restPanel + main +
    '<button class="btn-text ' + (S.confirmDiscard ? 'danger' : 'muted') + '" data-act="discard">' + (S.confirmDiscard ? 'Pulsa otra vez para borrar lo apuntado hoy' : 'Descartar esta sesión') + '</button></div>';
}

/* ---------- Guía del entrenador: lo que hay detrás del plan, para cada perfil ---------- */
function viewGuia(){
  const t = todayISO(), sec = (ic, title, body) => '<section class="card guide"><h2 class="section-title" style="margin-top:0">' + ic + ' ' + title + '</h2>' + body + '</section>';
  const li = l => '<ul class="tips">' + l.map(x => '<li><span aria-hidden="true">' + x[0] + '</span><span>' + x[1] + '</span></li>').join('') + '</ul>';
  const out = [];
  out.push(sec('📈', 'Cómo se sube', li([
    ['1️⃣', '<b>Primero reps, luego peso.</b> Cada ejercicio tiene un rango (por ejemplo 8-12). Se sube de reps dentro del rango con el mismo peso.'],
    ['2️⃣', 'Cuando <b>todas las series llegan arriba</b> y no ha sido "duro", la app propone el siguiente peso que se puede montar con el material de casa, y se vuelve a empezar desde abajo del rango.'],
    ['3️⃣', 'Si sale "fácil" antes de llegar arriba, propone sumar ' + (isEric() ? '1 rep' : '2 reps') + ' o subir ya el peso.'],
    ['⚖️', 'Saltos pequeños: ' + (isEric() ? 'mejor 1 kg de más que 3.' : 'en barra, 2,5 kg; en mancuernas, el siguiente del dial.')]
  ])));
  out.push(sec('🎚️', 'Fácil, justo o duro', li([
    ['😎', '<b>Fácil:</b> le sobraban 3 reps o más. La próxima vez, más.'],
    ['💪', '<b>Justo:</b> le sobraban 1 o 2 con buena técnica. Es lo ideal.'],
    ['🥵', '<b>Duro:</b> no le sobraba ninguna, o la técnica se rompió. Se repite el peso hasta que salga "justo".'],
    ['🚫', isEric() ? 'Sin llegar al fallo y sin probar máximos reales: la RM es solo una estimación.' : 'Al fallo solo en accesorios, nunca en peso muerto ni sentadilla.']
  ])));
  out.push(sec('⏱️', 'Descansos y frecuencia', li(isEric() ? [
    ['📅', '<b>2 sesiones por semana</b> (3 como máximo), alternando A y B y nunca dos días seguidos. Mejor que no caigan justo después de educación física.'],
    ['⏳', '1-2 minutos entre series. En la app se puede fijar el descanso de cada ejercicio.'],
    ['⏰', 'Una sesión debería durar 30-45 minutos. Si se alarga, mejor quitar un accesorio que correr.']
  ] : [
    ['📅', '<b>3 sesiones por semana</b> alternando A y B (A-B-A una semana, B-A-B la siguiente).'],
    ['⏳', '2-3 minutos en los básicos con barra; 60-90 s en los accesorios.'],
    ['🔋', 'Si varias semanas seguidas todo sale "duro", una semana con menos series y el mismo peso.']
  ])));
  out.push(sec('🍽️', 'Comer, dormir y recuperar', li(isEric() ? [
    ['🍌', 'Comer algo en la hora siguiente a entrenar y no entrenar en ayunas.'],
    ['🥤', 'Si cuesta comer: platos con más calorías en la misma cantidad (aceite, queso, frutos secos, crema de cacahuete) y mejor batidos. Sin suplementos.'],
    ['😴', 'Dormir bien: es cuando se gana la fuerza.'],
    ['🦵', 'Las agujetas (dolor en el músculo 1-3 días) son normales y bajan con la constancia.']
  ] : [
    ['🍗', 'Proteína en cada comida y fuerza 2-3 días por semana.'],
    ['⚖️', 'La media semanal del peso y la cintura (en la ficha) dicen más que la báscula de un día.'],
    ['😴', 'Sueño suficiente: sin él, la fuerza se estanca.']
  ])));
  out.push(sec('🛑', 'Cuándo parar', li([
    ['🦴', 'Dolor en una articulación (rodilla, debajo de la rótula, talón, espalda): se para ese ejercicio.' + (isEric() ? ' Si sigue, al pediatra.' : ' Si sigue, al médico.')],
    ['🧍', 'Si la técnica se rompe, la serie se acaba ahí aunque falten reps.'],
    ['🤒', 'Enfermo o muy cansado: mejor descansar o marcar "Cansado" en Hoy, que quita una serie.']
  ])));
  if (isEric()) {
    const ph = phaseFor(t), y = seasonOf(t);
    const rows = phasesOf(y).map(p => '<li class="' + (ph && ph.n === p.n ? 'good' : '') + '"><span aria-hidden="true">' + (ph && ph.n === p.n ? '👉' : p.n) + '</span><span><b>' + esc(p.name) + '</b> · ' + fmtDate(p.start) + ' – ' + fmtDate(p.end) + '<br><small class="muted">' + esc(p.reps) + '</small></span></li>').join('');
    out.push(sec('🧭', 'La temporada', '<ul class="tips">' + rows + '</ul><p class="small muted">Las pruebas físicas son en octubre, noviembre, febrero, abril y junio: así se ve el progreso de verdad.</p>'));
  }
  out.push(sec('🧗', 'Camino a la dominada', li([
    ['🪢', '<b>Dominada con goma</b>: con la goma con la que salgan 5-8 limpias. Con 3 × 8, una goma más fina.'],
    ['⏱️', '<b>Colgado con la barbilla arriba</b>: subir con un banco y aguantar; cuando ceda, bajar lo más despacio posible. Si no aguanta, con goma o con las puntas de los pies en el banco.'],
    ['🎯', 'Con 15 s arriba y 3 × 8 con la goma más fina, intentar la primera dominada al empezar la sesión, descansado.']
  ])));
  return header('Guía', 'Lo que hay detrás del plan de ' + esc(profileName()) + '. Consejos generales: para lo médico, ' + (isEric() ? 'el pediatra.' : 'el médico.')) + out.join('');
}

/* ---------- Más ---------- */
function viewMas(){
  const item = (act, v, ic, t, sub) => '<button data-act="' + act + '" data-v="' + v + '">' + ic + '<span><b>' + t + '</b><small>' + sub + '</small></span></button>';
  return header('Más') + '<div class="mas-list">' +
    item('tab', 'guia', ICON.spark, 'Guía del entrenador', 'Cómo se sube, cuándo parar, descansos, comer y la temporada') +
    item('tab', 'tests', ICON.tests, 'Pruebas', 'Pruebas físicas de cada temporada y su evolución') +
    item('tab', 'rm', ICON.rm, 'RM', 'Máximo estimado y pesos para 1, 3, 5, 8 y 10 reps') +
    item('tab', 'plan', ICON.plan, 'Ajustes', 'Ficha, plan de cada sesión, fases, material, nube y copias') +
    item('fz-mode', '0', ICON.history, 'Entrenar en lista', 'La pantalla de entrenar de siempre, con todas las series a la vista') +
    '<a href="../">' + ICON.classic + '<span><b>Volver a la app clásica</b><small>Los mismos datos: se puede cambiar cuando se quiera</small></span></a>' +
    '</div>' + viewVersion();
}

/* ---------- Al guardar: celebración en Hoy ---------- */
function coachSaved(rec, before, recs){
  const after = badgeList(), nw = after.filter(b => b.date && !before.has(b.id));
  S.celebrate = { rec, recs, badges: nw };
}

/* ---------- Clics nuevos (antes que los de la clásica) ---------- */
function coachClick(act, ds){
  const d = S.active && S.drafts[S.active];
  switch (act) {
    case 'hoy-key': S.hoyKey = ds.v; S.active = ds.v; render(); return true;
    case 'hoy-list': S.active = ds.v; LS.set(FZ_KEY, false); S.tab = 'train'; render(); window.scrollTo(0, 0); return true;
    case 'hoy-start': {
      S.active = ds.v; const dd = ensureDraft(ds.v);
      if (!dd.items.length) { S.tab = 'train'; S.pick = { ctx:'train', m:null, eq:null, q:'' }; openSheet(); render(); return true; }
      LS.set(FZ_KEY, true); S.tab = 'train'; S.celebrate = null; dd.fz = null; fzState(dd); saveDrafts(); unlockAudio(); render(); window.scrollTo(0, 0); return true;
    }
    case 'mood': {
      const k = S.hoyKey && KEYS.indexOf(S.hoyKey) >= 0 ? S.hoyKey : (startedKey() || nextSessionKey()), dd = ensureDraft(k);
      if (dd.items.some(it => it.done.some(Boolean))) return true;
      dd.mood = ds.v === 'normal' ? null : ds.v; applySug(dd); applyMood(dd); dd.sugApplied = true; saveDrafts(); render(); return true;
    }
    case 'cel-close': S.celebrate = null; render(); return true;
    case 'fz-mode': LS.set(FZ_KEY, ds.v === '1'); S.tab = 'train'; render(); window.scrollTo(0, 0); return true;
    case 'fz-go': {
      if (!d) return true; const it = d.items[Number(ds.i)]; if (!it) return true;
      if (it.skip) { it.skip = false; toast(it.name + ': recuperado'); }
      const f = fzState(d); f.ask = null;
      const ps = pendingSet(it);
      if (ps >= 0) { f.i = Number(ds.i); f.s = ps; }
      else if (!it.effort) f.ask = Number(ds.i);
      else toast(it.name + ': hecho. Para cambiarlo, en Lista');
      saveDrafts(); render(); return true;
    }
    case 'fz-set': { if (!d) return true; const f = fzState(d); f.i = Number(ds.i); f.s = Number(ds.s); saveDrafts(); render(); return true; }
    case 'fz-move': {
      if (!d) return true; const f = fzState(d), n = d.items.length, dir = Number(ds.v);
      for (let k2 = 1; k2 < n; k2++) { const i = (f.i + dir * k2 + n * k2) % n, ps = pendingSet(d.items[i]); if (ps >= 0) { f.i = i; f.s = ps; break; } }
      f.ask = null; saveDrafts(); render(); window.scrollTo(0, 0); return true;
    }
    case 'fz-done': {
      if (!d) return true; const i = Number(ds.i), s = Number(ds.s), it = d.items[i]; if (!it || it.done[s]) return true;
      if (isEmpty(it.reps[s])) it.reps[s] = fmtNum(fzTarget(it, s, lastEntry(it.id)));
      markDone(i, s); window.scrollTo({ top:0, behavior:'smooth' }); return true;
    }
    case 'fz-play': {
      if (!d) return true; const i = Number(ds.i), s = Number(ds.s), it = d.items[i]; if (!it) return true;
      if (isEmpty(it.reps[s])) it.reps[s] = fmtNum(fzTarget(it, s, lastEntry(it.id)));
      startWork(i, s); return true;
    }
    case 'fz-wstep': { if (!d) return true; const it = d.items[Number(ds.i)]; stepW(it, Number(ds.s), Number(ds.v)); saveDrafts(); render(); return true; }
    case 'fz-rstep': { if (!d) return true; const it = d.items[Number(ds.i)]; stepR(it, Number(ds.s), Number(ds.v), lastEntry(it.id)); saveDrafts(); render(); return true; }
    case 'fz-eff': { if (!d) return true; const it = d.items[Number(ds.i)]; if (it) it.effort = ds.v; fzState(d).ask = null; saveDrafts(); render(); window.scrollTo({ top:0, behavior:'smooth' }); return true; }
    case 'fz-ask-skip': if (d) { fzState(d).ask = null; saveDrafts(); render(); } return true;
  }
  return false;
}
function onClick(act, ds){ if (coachClick(act, ds)) return; onClick0(act, ds); }
