{
// ---------- Datos ----------
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const pd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addD = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const monday = d => { const x = new Date(d); x.setDate(x.getDate() - (x.getDay() + 6) % 7); return x; };
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const fLong = s => cap(pd(s).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }));
const fShort = s => pd(s).toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' });
const kind = c => (c === 'Strength' || c === 'Hybrid' ? c : 'lib');
const today = () => iso(new Date());

const KEY = { hechas: 'mp.hechas', agenda: 'mp.agenda', tension: 'mp.tension', extras: 'mp.extras' };
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { msg('No se pudo guardar en el móvil.'); return false; } };
let PLAN = { semanas: [], sesiones: [], avisos: [] };
let HD = new Set(load(KEY.hechas, []));
let AG = load(KEY.agenda, []);
let TN = load(KEY.tension, []);
let EX = load(KEY.extras, []);
let fMode = 'agenda', cSel = 'Strength';
let wOff = 0, edit = null, kSel = 'Trabajo', tMom = 'Mañana';
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const skey = s => (s.extra ? 'x_' + s.id : s.fecha + '_' + s.clase + '_' + (s.hora || ''));
const SES = () => [...PLAN.sesiones, ...EX.map(x => ({ fecha: x.fecha, hora: x.hora || '', clase: x.clase, nota: 'Sesión extra', extra: true, id: x.id }))].sort((a, b) => (a.fecha + (a.hora || '99')).localeCompare(b.fecha + (b.hora || '99')));
const isDone = s => HD.has(skey(s));
const msg = t => { $('st').textContent = t || ''; };
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

async function loadPlan() {
  try {
    const r = await fetch('plan.json', { cache: 'no-cache' });
    if (!r.ok) throw new Error(r.status);
    PLAN = await r.json();
    msg('Plan actualizado el ' + pd(PLAN.actualizado).toLocaleDateString('es-ES', { day: 'numeric', month: 'long' }));
  } catch (e) { msg('Sin conexión: muestro el último plan guardado.'); }
  render();
}

// ---------- Utilidades del plan ----------
const weekOf = date => { const k = iso(monday(pd(date))); return PLAN.semanas.find(w => w.inicio === k); };
const weekDone = date => { const a = iso(monday(pd(date))), b = iso(addD(pd(a), 6)); return SES().filter(s => s.fecha >= a && s.fecha <= b && isDone(s)).length; };
const agItems = pred => AG.filter(x => pred(x.fecha)).map(x => ({ date: x.fecha, h: x.hora || '', q: x.texto, tag: x.tipo, e: x.gym ? 'Afecta al gimnasio: cuéntaselo a Claude' : '', id: x.id, done: !!x.hecho }));
const avItems = pred => PLAN.avisos.filter(a => pred(a.fecha)).map(a => ({ date: a.fecha, h: a.hora || '', q: a.que, e: a.efecto || '', tag: '' }));
const tenItems = date => TN.some(t => t.fecha === date) ? [] : [];
const dayItems = date => [...avItems(f => f === date), ...agItems(f => f === date)].sort((x, y) => (x.h || '99').localeCompare(y.h || '99'));

// ---------- Vistas ----------
function sesCard(s) {
  return `<div class="card ${kind(s.clase)}"><div class="big">${esc(s.hora || 'Libre')}</div><div class="cl">${esc(s.clase)}</div>` +
    (s.nota ? `<p class="nt">${esc(s.nota)}</p>` : '') +
    `<div class="row"><span class="pill">${isDone(s) ? 'Hecha' : 'Pendiente'}</span><button type="button" class="btn" data-k="${esc(skey(s))}">${isDone(s) ? 'Deshacer' : 'Marcar como hecha'}</button>${s.extra ? `<button type="button" class="pill" style="border:0;cursor:pointer;color:#fff;min-height:44px" data-xdel="${esc(s.id)}">Quitar</button>` : ''}</div></div>`;
}
function itRow(a, first) {
  const inner = `<div class="w">${esc(first)}</div><div><b>${esc(a.q)}</b>${a.tag ? `<span class="tag ${esc(a.tag)}">${esc(a.tag)}</span>` : ''}${a.e ? `<div class="e">${esc(a.e)}</div>` : ''}</div>`;
  return a.id ? `<button type="button" class="it${a.done ? ' done' : ''}" data-id="${esc(a.id)}">${inner}</button>` : `<div class="it">${inner}</div>`;
}
function weekBox(date) {
  const w = weekOf(date); if (!w) return '';
  const dn = weekDone(date), pc = w.objetivo ? Math.min(100, Math.round(dn / w.objetivo * 100)) : 0;
  return `<h3>Gimnasio esta semana · ${esc(w.bloque)}</h3><div class="wk"><div class="big">${dn} de ${w.objetivo}</div><div class="w">${dn >= w.objetivo ? 'Objetivo cumplido' : dn >= w.minimo ? 'Mínimo cumplido' : 'mínimo ' + w.minimo}</div></div><div class="bar"><i style="width:${pc}%"></i></div>`;
}
function vHoy() {
  const t = today(), tm = iso(addD(new Date(), 1));
  const hoy = SES().filter(s => s.fecha === t), next = SES().find(s => s.fecha > t);
  let h = `<p class="day">${esc(fLong(t))}</p>`;
  if (hoy.length) h += hoy.map(sesCard).join('');
  else if (SES().length) h += `<div class="rest"><h2>Hoy no toca gimnasio</h2><p>${next ? 'Próxima: ' + esc(fShort(next.fecha)) + ' · ' + esc(next.hora || 'libre') + ' · ' + esc(next.clase) : 'Plan terminado.'}</p></div>`;
  if (hoy.length && next) h += `<h3>Próxima sesión</h3><div class="it"><div class="w">${esc(fShort(next.fecha))}</div><div><b>${esc(next.hora || 'Libre')} · ${esc(next.clase)}</b>${next.nota ? `<div class="w">${esc(next.nota)}</div>` : ''}</div></div>`;
  const a = dayItems(t), b = dayItems(tm);
  h += `<h3>Hoy</h3>` + (a.length ? a.map(x => itRow(x, x.h)).join('') : `<div class="empty">Nada apuntado para hoy.</div>`);
  h += `<h3>Mañana</h3>` + (b.length ? b.map(x => itRow(x, x.h)).join('') : `<div class="empty">Nada apuntado para mañana.</div>`);
  h += weekBox(t);
  const tot = SES().filter(isDone).length;
  if (tot) h += `<p class="w">Llevas ${tot} ${tot === 1 ? 'sesión hecha' : 'sesiones hechas'}. El detalle, en «Semana».</p>`;
  $('v-hoy').innerHTML = h;
}
function progress() {
  const t = today(), done = SES().filter(isDone).length;
  if (!PLAN.semanas.length) return '';
  const weeks = PLAN.semanas.filter(w => w.inicio <= t).slice().reverse();
  let h = `<h3>Lo que llevas hecho</h3><div class="wk"><div class="big2">${done}</div><div class="w">${done === 1 ? 'sesión hecha' : 'sesiones hechas'} desde el 14 de diciembre</div></div>`;
  h += weeks.map(w => {
    const end = iso(addD(pd(w.inicio), 6)), ss = SES().filter(s => s.fecha >= w.inicio && s.fecha <= end), dn = ss.filter(isDone).length;
    return `<div class="prog"><div class="w">${esc(pd(w.inicio).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }))}</div><div class="pd">${ss.map(s => `<i class="${isDone(s) ? 'ok' : s.fecha < t ? 'miss' : s.fecha === t ? 'now' : ''}" title="${esc(fShort(s.fecha) + ' ' + s.clase)}"></i>`).join('')}</div><div class="w">${dn >= w.objetivo ? 'Cumplida' : dn + ' de ' + w.objetivo}</div></div>`;
  }).join('');
  return h;
}
function vSemana() {
  const m = addD(monday(new Date()), 7 * wOff), t = today();
  const days = [...Array(7)].map((_, i) => iso(addD(m, i)));
  let h = `<div class="wn"><button type="button" id="wp">Anterior</button><button type="button" id="w0">Esta semana</button><button type="button" id="wx">Siguiente</button></div>`;
  h += days.map(d => {
    const s = SES().filter(x => x.fecha === d), a = dayItems(d);
    return `<div class="dw${d === t ? ' today' : ''}"><div class="dn">${esc(fLong(d))}${d === t ? ' · hoy' : ''}</div>` +
      s.map(x => `<button type="button" class="chip ${kind(x.clase)}${isDone(x) ? ' done' : ''}" data-k="${esc(skey(x))}" aria-pressed="${isDone(x)}">${esc(x.hora || 'Libre')} ${esc(x.clase)}${isDone(x) ? ' · hecha' : ''}${x.extra ? ' · extra' : ''}</button>${x.extra ? `<button type="button" class="xq" data-xdel="${esc(x.id)}">Quitar</button>` : ''}`).join('') +
      a.map(x => itRow(x, x.h)).join('') + (!s.length && !a.length ? `<div class="w">Libre</div>` : '') + `</div>`;
  }).join('');
  h += weekBox(days[0]) + progress();
  $('v-semana').innerHTML = h;
  $('wp').onclick = () => { wOff--; vSemana(); }; $('wx').onclick = () => { wOff++; vSemana(); }; $('w0').onclick = () => { wOff = 0; vSemana(); };
}
function vAgenda() {
  const t = today(), lim = iso(addD(new Date(), 60));
  const up = [...avItems(f => f >= t && f <= lim), ...agItems(f => f >= t && f <= lim)].sort((x, y) => (x.date + (x.h || '99')).localeCompare(y.date + (y.h || '99')));
  $('v-agenda').innerHTML = `<p class="day">Próximos 60 días</p>` + (up.length ? up.map(a => itRow(a, fShort(a.date) + (a.h ? ' ' + a.h : ''))).join('') : `<div class="empty">Nada apuntado. Usa «Apuntar» para añadir citas y tareas.</div>`);
}
function media(r) { const a = [r.a1, r.a2].filter(Number.isFinite), b = [r.b1, r.b2].filter(Number.isFinite); return a.length && b.length ? Math.round(a.reduce((x, y) => x + y) / a.length) + '/' + Math.round(b.reduce((x, y) => x + y) / b.length) : ''; }
function vTension() {
  const list = TN.slice().sort((x, y) => (y.fecha + y.orden).localeCompare(x.fecha + x.orden)).slice(0, 21);
  const high = TN.some(r => [r.a1, r.a2].some(v => v >= 180) || [r.b1, r.b2].some(v => v >= 110));
  let h = high ? `<div class="alert">Hay una lectura muy alta (180/110 o más). No entrenes hasta consultarlo con tu médico.</div>` : '';
  h += `<form id="tf" class="tform" novalidate><h3>Nueva toma</h3>
    <div class="seg" id="tm">${['Mañana', 'Tarde', 'Noche'].map(m => `<button type="button" data-m="${m}" aria-pressed="${m === tMom}">${m}</button>`).join('')}</div>
    <label for="tfd">Día</label><input id="tfd" type="date" value="${today()}">
    <div class="two"><div><label for="ta1">1.ª toma: alta</label><input id="ta1" type="number" inputmode="numeric" min="50" max="260"></div><div><label for="tb1">1.ª toma: baja</label><input id="tb1" type="number" inputmode="numeric" min="30" max="160"></div></div>
    <div class="two"><div><label for="ta2">2.ª toma: alta</label><input id="ta2" type="number" inputmode="numeric" min="50" max="260"></div><div><label for="tb2">2.ª toma: baja</label><input id="tb2" type="number" inputmode="numeric" min="30" max="160"></div></div>
    <div class="two"><div><label for="tp">Pulso</label><input id="tp" type="number" inputmode="numeric" min="30" max="220"></div><div><label for="tn">Nota</label><input id="tn" type="text" autocomplete="off"></div></div>
    <div id="te" class="err"></div><div class="acts"><button type="submit" class="hb main">Guardar toma</button></div></form>`;
  h += `<p class="w">Mide sentado tras 5 minutos de reposo, con el brazo apoyado a la altura del corazón, sin café ni ejercicio en la media hora anterior. Haz dos tomas separadas por un minuto.</p>`;
  h += `<h3>Últimas lecturas</h3>` + (list.length ? `<div class="scroll"><table><thead><tr><th>Día</th><th>Momento</th><th>Media</th><th>Pulso</th><th></th></tr></thead><tbody>` +
    list.map(r => `<tr><td>${esc(fShort(r.fecha))}</td><td>${esc(r.momento)}</td><td class="n">${esc(media(r))}</td><td class="n">${esc(r.pulso ?? '')}</td><td><button type="button" class="hb" data-tdel="${esc(r.id)}" aria-label="Borrar toma">Borrar</button></td></tr>`).join('') + `</tbody></table></div>` : `<div class="empty">Aún no hay lecturas.</div>`);
  $('v-tension').innerHTML = h;
  $('tf').addEventListener('submit', saveTension);
}
const views = ['hoy', 'semana', 'agenda', 'tension'];
function route() {
  const v = views.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'hoy';
  for (const x of views) { $('v-' + x).hidden = x !== v; const a = $('t-' + x); if (x === v) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); }
}
function render() { vHoy(); vSemana(); vAgenda(); if (!$('v-tension').contains(document.activeElement)) vTension(); route(); }

// ---------- Acciones ----------
function toggleDone(k) { if (HD.has(k)) HD.delete(k); else HD.add(k); save(KEY.hechas, [...HD]); render(); }
function saveTension(ev) {
  ev.preventDefault();
  const n = id => { const v = $(id).value.trim(); return v === '' ? null : Number(v); };
  const r = { id: uid(), fecha: $('tfd').value, momento: tMom, orden: { 'Mañana': '1', 'Tarde': '2', 'Noche': '3' }[tMom], a1: n('ta1'), b1: n('tb1'), a2: n('ta2'), b2: n('tb2'), pulso: n('tp'), nota: $('tn').value.trim() };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(r.fecha)) { $('te').textContent = 'Elige el día.'; return; }
  if (!Number.isFinite(r.a1) || !Number.isFinite(r.b1)) { $('te').textContent = 'Escribe al menos la primera toma (alta y baja).'; return; }
  TN.push(r); if (save(KEY.tension, TN)) { $('v-tension').innerHTML = ''; render(); }
}
function setK(k) { kSel = k; $('k1').setAttribute('aria-pressed', k === 'Trabajo'); $('k2').setAttribute('aria-pressed', k === 'Personal'); }
function setMode(m) {
  fMode = m; $('m1').setAttribute('aria-pressed', m === 'agenda'); $('m2').setAttribute('aria-pressed', m === 'gym');
  $('ablk').hidden = $('ablk2').hidden = m !== 'agenda'; $('gblk').hidden = m !== 'gym';
  $('ft').textContent = edit ? 'Editar' : m === 'gym' ? 'Sesión extra' : 'Apuntar';
  if (m === 'gym' && !$('fh').value) $('fh').value = '17:00';
}
function setC(c) { cSel = c; for (const [id, v] of [['c1', 'Strength'], ['c2', 'Hybrid'], ['c3', 'Gymnastics']]) $(id).setAttribute('aria-pressed', c === v); }
function openForm(id) {
  edit = id ? AG.find(x => x.id === id) : null;
  $('ft').textContent = edit ? 'Editar' : 'Apuntar';
  $('fq').value = edit?.texto || ''; $('fd').value = edit?.fecha || today(); $('fh').value = edit?.hora || '';
  setK(edit?.tipo || 'Trabajo'); $('fg').checked = !!edit?.gym; $('fx').checked = !!edit?.hecho;
  $('fdn').hidden = !edit; $('dl').hidden = !edit; $('fe').textContent = '';
  $('mseg').hidden = !!edit; setMode('agenda'); setC('Strength'); $('gdone').checked = false;
  $('dlg').hidden = false; $('fq').focus();
}
function closeForm() { $('dlg').hidden = true; edit = null; }
function saveForm(ev) {
  ev.preventDefault();
  if (fMode === 'gym') {
    const fecha = $('fd').value;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) { $('fe').textContent = 'Elige el día.'; return; }
    const x = { id: uid(), fecha, hora: $('fh').value || '', clase: cSel };
    EX = [...EX, x]; if ($('gdone').checked) { HD.add('x_' + x.id); save(KEY.hechas, [...HD]); }
    if (save(KEY.extras, EX)) { closeForm(); render(); }
    return;
  }
  const texto = $('fq').value.trim(), fecha = $('fd').value;
  if (!texto) { $('fe').textContent = 'Escribe qué es.'; return; }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) { $('fe').textContent = 'Elige el día.'; return; }
  const d = { id: edit?.id || uid(), texto, fecha, hora: $('fh').value || '', tipo: kSel, gym: $('fg').checked, hecho: edit ? $('fx').checked : false };
  AG = edit ? AG.map(x => (x.id === edit.id ? d : x)) : [...AG, d];
  if (save(KEY.agenda, AG)) { closeForm(); render(); }
}
function delForm() { if (!edit) return; AG = AG.filter(x => x.id !== edit.id); save(KEY.agenda, AG); closeForm(); render(); }

function summary() {
  const t = today(), done = SES().filter(isDone).map(s => '- ' + s.fecha + ' ' + (s.hora || '') + ' ' + s.clase + (s.extra ? ' (extra)' : ''));
  const gym = AG.filter(x => x.gym && x.fecha >= t).map(x => '- ' + x.fecha + (x.hora ? ' ' + x.hora : '') + ': ' + x.texto);
  const tn = TN.slice().sort((x, y) => (x.fecha + x.orden).localeCompare(y.fecha + y.orden)).map(r => '- ' + r.fecha + ' ' + r.momento + ': ' + [r.a1 + '/' + r.b1, Number.isFinite(r.a2) ? r.a2 + '/' + r.b2 : null].filter(Boolean).join(' y ') + (r.pulso ? ', pulso ' + r.pulso : '') + (r.nota ? ' (' + r.nota + ')' : ''));
  return 'Resumen de mi app Mi plan (' + t + ')\n\nSesiones hechas (' + done.length + '):\n' + (done.join('\n') || '- ninguna') +
    '\n\nCompromisos que afectan al gimnasio:\n' + (gym.join('\n') || '- ninguno') + '\n\nTomas de tensión:\n' + (tn.join('\n') || '- ninguna');
}
async function copySummary() {
  const text = summary();
  try { await navigator.clipboard.writeText(text); $('fmsg').textContent = 'Copiado. Pégalo en el chat con Claude.'; }
  catch (e) { const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); $('fmsg').textContent = 'Copiado. Pégalo en el chat con Claude.'; } catch (x) { $('fmsg').textContent = 'No se pudo copiar.'; } ta.remove(); }
}
function exportData() {
  const blob = new Blob([JSON.stringify({ app: 'mi-plan', exportado: new Date().toISOString(), hechas: [...HD], agenda: AG, tension: TN, extras: EX }, null, 1)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'mi-plan-copia-' + today() + '.json'; document.body.appendChild(a); a.click(); a.remove();
  $('fmsg').textContent = 'Copia guardada en Descargas.';
}
function importData(ev) {
  const f = ev.target.files[0]; if (!f) return;
  f.text().then(t => {
    const d = JSON.parse(t); if (d.app !== 'mi-plan') throw new Error('x');
    for (const k of d.hechas || []) HD.add(k);
    const byId = new Map(AG.map(x => [x.id, x])); for (const x of d.agenda || []) byId.set(x.id, x); AG = [...byId.values()];
    const tb = new Map(TN.map(x => [x.id, x])); for (const x of d.tension || []) tb.set(x.id, x); TN = [...tb.values()];
    const xb = new Map(EX.map(x => [x.id, x])); for (const x of d.extras || []) xb.set(x.id, x); EX = [...xb.values()];
    save(KEY.hechas, [...HD]); save(KEY.agenda, AG); save(KEY.tension, TN); save(KEY.extras, EX); render();
    $('fmsg').textContent = 'Copia recuperada.';
  }).catch(() => { $('fmsg').textContent = 'Ese archivo no es una copia de Mi plan.'; });
  ev.target.value = '';
}

document.addEventListener('click', e => {
  const k = e.target.closest('[data-k]'); if (k) return toggleDone(k.dataset.k);
  const it = e.target.closest('button.it[data-id]'); if (it) return openForm(it.dataset.id);
  const m = e.target.closest('#tm [data-m]'); if (m) { tMom = m.dataset.m; for (const b of document.querySelectorAll('#tm [data-m]')) b.setAttribute('aria-pressed', b.dataset.m === tMom); return; }
  const xd = e.target.closest('[data-xdel]'); if (xd) { const id = xd.dataset.xdel; EX = EX.filter(x => x.id !== id); HD.delete('x_' + id); save(KEY.extras, EX); save(KEY.hechas, [...HD]); return render(); }
  const td = e.target.closest('[data-tdel]'); if (td) { TN = TN.filter(r => r.id !== td.dataset.tdel); save(KEY.tension, TN); $('v-tension').innerHTML = ''; render(); }
});
$('add').addEventListener('click', () => openForm(null));
$('cn').addEventListener('click', closeForm);
$('dl').addEventListener('click', delForm);
$('frm').addEventListener('submit', saveForm);
$('m1').addEventListener('click', () => setMode('agenda')); $('m2').addEventListener('click', () => setMode('gym'));
$('c1').addEventListener('click', () => setC('Strength')); $('c2').addEventListener('click', () => setC('Hybrid')); $('c3').addEventListener('click', () => setC('Gymnastics'));
$('k1').addEventListener('click', () => setK('Trabajo')); $('k2').addEventListener('click', () => setK('Personal'));
$('dlg').addEventListener('click', e => { if (e.target === $('dlg')) closeForm(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('dlg').hidden) closeForm(); });
$('cp').addEventListener('click', copySummary);
$('ex').addEventListener('click', exportData);
$('im').addEventListener('change', importData);
window.addEventListener('hashchange', route);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') loadPlan(); });
// Instalación: botón propio cuando Chrome lo permite; si no, instrucciones.
const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
let deferred = null;
if (!standalone) $('ib').hidden = false;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; $('inst').hidden = false; });
$('inst').addEventListener('click', async () => { if (!deferred) return; deferred.prompt(); const r = await deferred.userChoice.catch(() => null); deferred = null; $('inst').hidden = true; if (r && r.outcome === 'accepted') $('ib').hidden = true; });
window.addEventListener('appinstalled', () => { $('ib').hidden = true; });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
route();
loadPlan();
}
