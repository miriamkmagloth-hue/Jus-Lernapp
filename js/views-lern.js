// Lernprogramm: Mini-Fälle und Schema-Puzzles aus dem Falllösungs-Skript, mit Wiederholung und Lernstand
import { store } from './store.js';
import { esc } from './ui.js';
import { setTitle } from './app.js';
import * as T from './training.js';

const MIN = 60e3, DAY = 864e5;
const IV = [0, DAY, 3 * DAY, 7 * DAY, 16 * DAY, 35 * DAY];
const GEBIETE = ['Allgemeiner Teil & Vertrag', 'Leistungsstörungen', 'Schadenersatz', 'Bereicherung & GoA', 'Zession, Aufrechnung, Bürgschaft', 'Sachenrecht', 'Familienrecht', 'Erbrecht', 'Grundlagen'];
const ICON = { 'Allgemeiner Teil & Vertrag': '📝', 'Leistungsstörungen': '⏰', 'Schadenersatz': '🩹', 'Bereicherung & GoA': '↩️', 'Zession, Aufrechnung, Bürgschaft': '🔗', 'Sachenrecht': '🏠', 'Familienrecht': '💍', 'Erbrecht': '📜', 'Grundlagen': '🧭' };
const KLAUSUR = '2027-01-07';

let D = null, items = [], byId = new Map(), kern = [], kernOf = new Map();
let session = null;

let Dat = null;
async function load() {
  const at = localStorage.getItem('akLernAt');
  if (D && at === Dat) return D;
  if (Dat !== null && at !== Dat) session = null; // neue Lerndaten: alte Einheit verwerfen
  D = T.akLern(); Dat = at;
  if (!D) { await T.ensureTraining(); D = T.akLern(); }
  if (!D) return null;
  items = [
    ...D.cases.map(c => ({ ...c, kind: 'fall', title: c.t })),
    ...D.puzzles.map(p => ({ ...p, kind: 'puzzle', a: p.anchor }))
  ];
  const pz = new Map(D.puzzles.map(p => [p.id, p]));
  for (const g of D.guided || []) { const p = pz.get(g.schema); if (p) items.push({ ...g, kind: 'guided', title: p.title + ' – am Fall', g: p.g, a: p.anchor, sch: p }); }
  byId = new Map(items.map(i => [i.id, i]));
  kern = D.kern || []; kernOf = new Map();
  for (const t of kern) { for (const id of [...t.ids, ...t.sch]) if (!kernOf.has(id)) kernOf.set(id, t.k); }
  for (const i of items) i.kk = kernOf.get(i.id) || null;
  return D;
}
const prog = () => store.state.progress.lern || {};
// gewählte Rechtsgebiete (leer = alle)
const chosenG = () => store.state.progress.lernGebiete || [];
const isOn = g => !chosenG().length || chosenG().includes(g);
function toggleG(g, all) {
  store.update(s => {
    let c = s.progress.lernGebiete && s.progress.lernGebiete.length ? [...s.progress.lernGebiete] : [...all];
    c = c.includes(g) ? c.filter(x => x !== g) : [...c, g];
    s.progress.lernGebiete = c.length === all.length ? [] : c; s.progress.lernAt = Date.now();
  });
}
const stOf = id => prog()[id] || null;
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

function record(id, ok) {
  store.update(s => {
    s.progress.lern ||= {};
    const x = { b: 0, n: 0, ok: 0, bad: 0, ...(s.progress.lern[id] || {}) };
    x.n++; if (ok) x.ok++; else x.bad++;
    x.b = ok ? Math.min(5, (x.b || 0) + 1) : 1;
    x.due = Date.now() + (ok ? IV[x.b] : 10 * MIN);
    x.lastOk = ok; x.last = Date.now();
    s.progress.lern[id] = x;
    (s.progress.lernLog ||= []).push({ at: Date.now(), id, ok });
    if (s.progress.lernLog.length > 5000) s.progress.lernLog = s.progress.lernLog.slice(-5000);
  });
}

// ---------- Lernstand ----------
function stats(list) {
  const now = Date.now();
  let seen = 0, mastered = 0, due = 0, ok = 0, bad = 0;
  for (const i of list) { const x = stOf(i.id); if (!x) continue; seen++; if (x.b >= 3) mastered++; if (x.due <= now) due++; ok += x.ok || 0; bad += x.bad || 0; }
  const acc = ok + bad ? Math.round(100 * ok / (ok + bad)) : null;
  return { total: list.length, seen, mastered, due, acc, pct: list.length ? Math.round(100 * mastered / list.length) : 0 };
}
function ampel(s) {
  if (!s.seen) return ['⚪', 'noch nicht geübt', 'grey'];
  if (s.acc != null && s.acc < 60) return ['🔴', 'Lücken', 'red'];
  if (s.pct >= 70 && (s.acc ?? 0) >= 80) return ['🟢', 'sitzt', 'green'];
  return ['🟡', 'im Aufbau', 'yellow'];
}
function weak() {
  return items.map(i => ({ i, x: stOf(i.id) })).filter(({ x }) => x && x.bad > 0 && (x.lastOk === false || x.b <= 1))
    .sort((a, b) => (b.x.bad - b.x.ok) - (a.x.bad - a.x.ok) || b.x.last - a.x.last).slice(0, 8);
}
const daysLeft = () => Math.max(0, Math.ceil((new Date(KLAUSUR + 'T08:00:00') - Date.now()) / DAY));

// ---------- Auswahl für eine Einheit ----------
function pick({ kind = 'mix', g = null, n = 10, ids = null, kernOnly = false } = {}) {
  const now = Date.now();
  let pool = items.filter(i => (kind === 'mix' ? i.kind !== 'puzzle' : i.kind === kind) && (kernOnly ? i.kk : g ? i.g === g : (ids || isOn(i.g))) && (!ids || ids.includes(i.id)));
  if (kernOnly) { // etwa die Hälfte Erbrecht
    const erb = pool.filter(i => i.g === 'Erbrecht'), oth = pool.filter(i => i.g !== 'Erbrecht');
    const ord = l => { const due = shuffle(l.filter(i => stOf(i.id) && stOf(i.id).due <= now)).sort((a, b) => stOf(a.id).b - stOf(b.id).b);
      return [...due, ...shuffle(l.filter(i => !stOf(i.id))), ...shuffle(l.filter(i => stOf(i.id) && stOf(i.id).due > now)).sort((a, b) => stOf(a.id).due - stOf(b.id).due)]; };
    const e = ord(erb).slice(0, Math.ceil(n / 2)), o = ord(oth).slice(0, n - e.length);
    return shuffle([...e, ...o]);
  }
  if (ids) return shuffle(pool).slice(0, n);
  const due = shuffle(pool.filter(i => stOf(i.id) && stOf(i.id).due <= now)).sort((a, b) => stOf(a.id).b - stOf(b.id).b);
  // neue Aufgaben: schwache und noch nicht geübte Gebiete zuerst, Erbrecht etwas häufiger
  const gw = gg => { const s = stats(items.filter(i => i.g === gg)); return (s.seen ? 1 - s.pct / 100 : 1.2) + (gg === 'Erbrecht' ? 0.3 : 0) + Math.random() * 0.5; };
  const fresh = pool.filter(i => !stOf(i.id)).map(i => ({ i, w: gw(i.g) + Math.random() })).sort((a, b) => b.w - a.w).map(x => x.i);
  const rest = shuffle(pool.filter(i => stOf(i.id) && stOf(i.id).due > now)).sort((a, b) => stOf(a.id).due - stOf(b.id).due);
  let out = [...due, ...fresh, ...rest];
  if (kind === 'mix') { // etwa 6 Fälle, 4 Puzzles
    const f = out.filter(i => i.kind === 'fall'), p = out.filter(i => i.kind === 'guided');
    const nf = Math.min(f.length, Math.round(n * 0.6)), np = Math.min(p.length, n - nf);
    out = shuffle([...f.slice(0, nf + (n - nf - np)), ...p.slice(0, np)]);
  }
  // nicht zwei Aufgaben zum selben Skript-Abschnitt hintereinander, soweit möglich
  return out.slice(0, n);
}

// Thema: erst das Schema zum Durchlesen, dann die Fälle dazu
function themaQueue(keys) {
  const q = [];
  for (const k of keys) { const t = kern.find(x => x.k === k); if (!t) continue;
    const sch = t.sch.map(id => byId.get(id)).filter(Boolean);
    const first = sch.find(p => !stOf(p.id)) || sch[0]; if (first) q.push(first);
    shuffle(t.ids.map(id => byId.get(id)).filter(Boolean)).forEach(c => q.push(c)); }
  return q;
}
const todayStr = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
function planInfo() {
  const P = D.plan || [], t = todayStr();
  const heute = P.find(x => x.d === t);
  if (heute) return { day: heute, today: true };
  return { day: P.find(x => x.d > t) || null, today: false };
}
const fmtLong = d => new Date(d + 'T12:00:00').toLocaleDateString('de-AT', { weekday: 'long', day: 'numeric', month: 'long' });
const kernItems = () => kern.flatMap(t => t.ids).map(id => byId.get(id)).filter(Boolean);
const GI = { Erbrecht: '📜', Schuldrecht: '🩹', Sachenrecht: '🏠' };
function planCard() {
  const { day, today } = planInfo(); if (!day) return '';
  const ts = day.k.map(k => kern.find(t => t.k === k)).filter(Boolean);
  return `<div class="card pastel-card pc-3 plan-card"><div class="tiny muted">📅 ${today ? 'Heute laut Plan' : 'Heute frei · nächster Lerntag: ' + fmtLong(day.d)}</div>
    <div class="plan-ts">${ts.map(t => `<a class="hc" href="#/lernen/start/thema/${t.k}">${GI[t.grp] || ''} ${esc(t.t)}</a>`).join('')}</div>
    ${today ? `<a class="btn" href="#/lernen/start/plan/${day.d}">▶ Plan von heute festigen <span class="tiny">(${themaQueue(day.k).length} Karten)</span></a>` : `<div class="small muted">Du kannst schon reinschnuppern – musst du aber nicht.</div>`}</div>`;
}
function kernBlock() {
  return ['Erbrecht', 'Schuldrecht', 'Sachenrecht'].map(grp => { const ts = kern.filter(t => t.grp === grp); const s = stats(ts.flatMap(t => t.ids).map(id => byId.get(id)).filter(Boolean));
    return `<div class="card kern-grp ${grp === 'Erbrecht' ? 'erb' : ''}"><div class="row between"><h3 style="margin:0">${GI[grp]} ${grp}${grp === 'Erbrecht' ? ' <span class="tiny muted">· Schwerpunkt</span>' : ''}</h3><span class="tiny muted">${s.mastered}/${s.total} sitzen</span></div>
    <ul class="kern-list">${ts.map(t => { const ks = stats(t.ids.map(id => byId.get(id)).filter(Boolean)), [a] = ampel(ks); return `<li><a href="#/lernen/start/thema/${t.k}"><span class="kern-a">${a}</span><span class="kern-t">${esc(t.t)}</span><span class="tiny muted">${ks.mastered}/${ks.total}</span><span class="kern-go">›</span></a></li>`; }).join('')}</ul></div>`; }).join('');
}

// ---------- Startseite des Lernprogramms ----------
export async function lernHome(el) {
  setTitle('Lernen');
  el.innerHTML = '<div class="card small muted">Lade das Lernprogramm …</div>';
  if (!(await load())) { el.innerHTML = '<div class="card">Das Lernprogramm konnte nicht geladen werden – bitte App neu laden.</div>'; return; }
  const all = stats(items), [ic, il] = ampel(all);
  const gs = GEBIETE.filter(g => items.some(i => i.g === g));
  const w = weak();
  const week = (store.state.progress.lernLog || []).filter(x => x.at > Date.now() - 7 * DAY);
  const wk = week.length ? Math.round(100 * week.filter(x => x.ok).length / week.length) : null;
  el.innerHTML = `
  <div class="lern">
    ${session && session.i < session.q.length ? `<a class="btn lern-resume" href="#/lernen/einheit">▶ Einheit fortsetzen (${session.i + 1}/${session.q.length})</a>` : ''}
    <div class="card pastel-card pc-0 lern-hero">
      <div class="row between" style="align-items:flex-start">
        <div><h2 style="margin:0">Kernthemen üben</h2><div class="small muted">Nur das, was Riedler immer wieder prüft – etwa die Hälfte Erbrecht.</div></div>
        <div class="lern-days"><b>${daysLeft()}</b><span>Tage bis zur Klausur</span></div>
      </div>
      <a class="btn lern-big" href="#/lernen/start/kern">▶ 5 Minuten Kernthemen <span>10 Mini-Fälle · davon 5 Erbrecht</span></a>
      ${kern.length ? (() => { const s = stats(kernItems()); return `<div class="lern-bar"><span style="width:${s.pct}%"></span></div><div class="tiny muted" style="margin:-2px 0 10px">${s.mastered} von ${s.total} Kern-Fällen sitzen${s.acc != null ? ` · ${s.acc} % richtig` : ''}</div>`; })() : ''}
      <div class="row" style="gap:8px;flex-wrap:wrap">
        ${w.length ? `<a class="btn secondary small" href="#/lernen/start/fehler">🔁 Meine Fehler (${w.length})</a>` : ''}
        <a class="btn small" href="#/riedler">🎯 Riedler Vorbereitung</a><a class="btn secondary small" href="#/uebung">📂 Übung WS 26/27</a><a class="btn ghost small" href="#/skript-ak">📘 Skript</a><a class="btn ghost small" href="#/skript-ak/k15">⚡ Kurzfassung</a><a class="btn ghost small" href="#/skript-ak/k16">📋 Schemata kompakt</a>
      </div>
    </div>

    ${planCard()}

    <h2>Die Kernthemen</h2>
    <div class="small muted" style="margin:-4px 0 8px">Tipp ein Thema an: erst kurz das Schema lesen, dann die Fälle dazu.</div>
    ${kernBlock()}

    ${(D.ueb || []).length ? `<h2>📂 Übung WS 26/27</h2>
    <div class="card pastel-card pc-1"><div class="small muted" style="margin-bottom:8px">Alle Übungsfälle aufgearbeitet: Lösung zum Aufklappen, Varianten, Formulierungen. Hier festigst du die Varianten als Mini-Fälle.</div>
      <div class="row" style="gap:8px;flex-wrap:wrap;margin-bottom:8px"><a class="btn" href="#/uebung">📖 Fallaufarbeitung öffnen</a><a class="btn secondary" href="#/lernen/start/ueb">▶ Alle Varianten üben</a></div>
      <ul class="kern-list">${D.ueb.map(u => { const s = stats(u.ids.map(id => byId.get(id)).filter(Boolean)), [a] = ampel(s); return `<li><a href="#/lernen/start/ueb/${u.k}"><span class="kern-a">${a}</span><span class="kern-t">${esc(u.t)}</span><span class="tiny muted">${s.mastered}/${s.total}</span><span class="kern-go">›</span></a></li>`; }).join('')}</ul></div>` : ''}

    <h2>📝 Heute gelernt</h2>
    <div class="card heute" data-heute></div>

    <details class="card lern-more"><summary><strong>Alle Themen</strong> <span class="tiny muted">– auch die, die du weglassen darfst</span></summary>
    <div class="row" style="gap:8px;flex-wrap:wrap;margin:10px 0">
      <a class="btn secondary small" href="#/lernen/start/mix">▶ 5 Minuten alle Themen</a>
      ${items.some(i => i.kind === 'guided') ? `<a class="btn secondary small" href="#/lernen/start/guided">🧭 Schemata am Fall</a>` : ''}
    </div>
    <h3>Was willst du üben?</h3>
    <div class="card"><div class="small muted" style="margin-bottom:8px">Tippe die Rechtsgebiete an, die in deinen Lerneinheiten vorkommen sollen. Abgewählte Gebiete kommen nicht mehr dran, bis du sie wieder einschaltest.</div>
      <div class="lern-sel">${gs.map(g => `<button class="lern-tg ${isOn(g) ? 'on' : ''}" data-tg="${esc(g)}">${isOn(g) ? '✓' : '＋'} ${ICON[g] || ''} ${esc(g)} <span class="tiny">(${items.filter(i => i.g === g).length})</span></button>`).join('')}</div>
      <div class="tiny muted" style="margin-top:8px">${chosenG().length ? `${gs.filter(isOn).length} von ${gs.length} Gebieten gewählt · <a href="#" data-allg>alle einschalten</a>` : 'Alle Gebiete sind gewählt.'}</div></div>

    <h3>Lernstand gesamt</h3>
    <div class="card lern-total">
      <div class="row between"><span>${ic} <strong>${il}</strong></span><span class="small muted">${all.seen} von ${all.total} Aufgaben geübt</span></div>
      <div class="lern-bar big"><span style="width:${all.pct}%"></span></div>
      <div class="row between small"><span><strong>${all.mastered}</strong> sitzen (3× in Folge richtig)</span><span>${all.acc != null ? `Trefferquote <strong>${all.acc} %</strong>` : ''}${wk != null ? ` · diese Woche ${wk} % (${week.length})` : ''}</span></div>
    </div>
    <div class="lern-gebiete">
      ${gs.map(g => { const s = stats(items.filter(i => i.g === g)), [a, l, cls] = ampel(s); return `<a class="lern-g ${cls} ${isOn(g) ? '' : 'off'}" href="#/lernen/start/mix/${encodeURIComponent(g)}">
        <div class="row between"><span class="lern-gn">${ICON[g] || ''} ${esc(g)}</span><span class="tiny">${a} ${l}</span></div>
        <div class="lern-bar"><span style="width:${s.pct}%"></span></div>
        <div class="tiny muted">${s.mastered}/${s.total} sitzen${s.acc != null ? ` · ${s.acc} % richtig` : ''}${s.due ? ` · ${s.due} fällig` : ''}</div></a>`; }).join('')}
    </div></details>

    <h2>Das solltest du dir noch anschauen</h2>
    ${w.length ? `<div class="card"><ul class="lern-weak">${w.map(({ i, x }) => `<li><div><div class="item-title">${esc(i.title)}</div><div class="tiny muted">${ICON[i.g] || ''} ${esc(i.g)} · ${i.kind === 'fall' ? 'Mini-Fall' : 'Prüfschema'} · ${x.bad}× falsch</div></div>
      <div class="row" style="gap:6px"><a class="btn secondary small" href="#/skript-ak/${encodeURIComponent(i.a)}">📘 Skript</a><a class="btn small" href="#/lernen/start/eins/${encodeURIComponent(i.id)}">nochmal</a></div></li>`).join('')}</ul></div>`
      : `<div class="card small muted">${all.seen ? 'Gerade keine offenen Fehler – sehr gut!' : 'Sobald du übst, siehst du hier, was noch nicht sitzt – mit direktem Link zur Stelle im Skript.'}</div>`}
  </div>`;
  el.querySelectorAll('[data-tg]').forEach(b => b.onclick = () => {
    if (isOn(b.dataset.tg) && gs.filter(isOn).length === 1) return; // mindestens ein Gebiet
    toggleG(b.dataset.tg, gs); lernHome(el);
  });
  heuteCard(el.querySelector('[data-heute]'));
  const ag = el.querySelector('[data-allg]'); if (ag) ag.onclick = e => { e.preventDefault(); store.update(s => { s.progress.lernGebiete = []; s.progress.lernAt = Date.now(); }); lernHome(el); };
}

// ---------- Einheit ----------
export async function lernStart(el, mode, arg) {
  if (!(await load())) { el.innerHTML = '<div class="card">Das Lernprogramm konnte nicht geladen werden.</div>'; return; }
  let q;
  if (mode === 'fehler') q = pick({ ids: weak().map(x => x.i.id), n: 10 });
  else if (mode === 'eins') q = [byId.get(arg)].filter(Boolean);
  else if (mode === 'heute') q = heuteQueue(arg);
  else if (mode === 'kern') q = pick({ kernOnly: true });
  else if (mode === 'ueb') q = shuffle(items.filter(i => i.kind === 'fall' && (arg ? i.ueb === arg : i.ueb)));
  else if (mode === 'thema') q = themaQueue([arg]);
  else if (mode === 'plan') q = themaQueue(((D.plan || []).find(x => x.d === arg) || { k: [] }).k);
  else q = pick({ kind: ['fall', 'puzzle', 'guided'].includes(mode) ? mode : 'mix', g: arg || null });
  if (!q.length) { el.innerHTML = '<div class="card">Keine Aufgaben gefunden.</div>'; return; }
  session = { q, i: 0, res: [], again: new Set(), start: Date.now() };
  location.replace('#/lernen/einheit');
}

export async function lernSession(el) {
  setTitle('Lernen');
  if (!(await load())) return;
  if (!session) { location.replace('#/lernen'); return; }
  if (session.i >= session.q.length) return summary(el);
  const item = session.q[session.i];
  const head = `<div class="lern-top"><div class="lern-bar"><span style="width:${Math.round(100 * session.i / session.q.length)}%"></span></div>
    <div class="row between tiny muted"><span>Aufgabe ${session.i + 1} von ${session.q.length}${session.again.has(item.id) ? ' · 🔁 Wiederholung' : ''}</span><a href="#/lernen" class="tiny">✕ beenden</a></div></div>`;
  if (item.kind === 'fall') fall(el, item, head); else if (item.kind === 'guided') guided(el, item, head); else puzzle(el, item, head);
}

function next(ok, item) {
  if (ok === null) { session.i++; return; } // nur gelesen, zählt nicht
  const first = !session.res.some(r => r.id === item.id);
  if (first) record(item.id, ok);
  session.res.push({ id: item.id, ok, first });
  if (!ok && !session.again.has(item.id)) { session.again.add(item.id); session.q.push(item); } // Fehler kommen am Ende nochmal
  session.i++;
}

function fall(el, c, head) {
  let qi = 0, allOk = true;
  const draw = () => {
    const q = c.qs[qi];
    const order = shuffle(q.o.map((t, k) => ({ t, k })));
    el.innerHTML = `<div class="lern">${head}
      <div class="card pastel-card pc-2 lern-sv"><div class="tiny muted">${ICON[c.g] || ''} ${esc(c.g)} · Mini-Fall</div><h3 style="margin:4px 0 6px">${esc(c.t)}</h3><p style="margin:0">${esc(c.sv)}</p></div>
      <div class="card"><div class="tiny muted">Frage ${qi + 1} von ${c.qs.length}</div><div class="lern-q">${esc(q.q)}</div>
        <div class="lern-opts">${order.map(o => `<button class="lern-opt" data-k="${o.k}">${esc(o.t)}</button>`).join('')}</div>
        <div data-fb></div></div></div>`;
    el.querySelectorAll('.lern-opt').forEach(b => b.onclick = () => {
      const k = +b.dataset.k, ok = k === q.c;
      if (!ok) allOk = false;
      el.querySelectorAll('.lern-opt').forEach(x => { x.disabled = true; if (+x.dataset.k === q.c) x.classList.add('ok'); else if (x === b) x.classList.add('bad'); });
      const last = qi === c.qs.length - 1;
      el.querySelector('[data-fb]').innerHTML = `<div class="lern-fb ${ok ? 'ok' : 'bad'}"><b>${ok ? '✓ Richtig.' : '✗ Nicht ganz.'}</b> ${esc(q.w)}</div>
        <div class="row between" style="margin-top:10px"><a class="btn ghost small" href="#/skript-ak/${encodeURIComponent(c.a)}">📘 Im Skript nachlesen</a><button class="btn" data-go>${last ? 'Weiter ›' : 'Nächste Frage ›'}</button></div>`;
      el.querySelector('[data-go]').onclick = () => { if (last) { next(allOk, c); lernSession(el); } else { qi++; draw(); } };
      el.querySelector('[data-fb]').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  };
  draw();
}

function puzzle(el, p, head) {
  // Lesekarte: das Schema in Ruhe durchlesen (für Themen ohne geführten Fall)
  el.innerHTML = `<div class="lern">${head}
    <div class="card pastel-card pc-1"><div class="tiny muted">${ICON[p.g] || ''} ${esc(p.g)} · Schema zum Durchlesen</div><h3 style="margin:4px 0">${esc(p.title)}</h3>
      ${p.who ? `<div class="who-chip">${esc(p.who)}</div>` : ''}${p.law ? `<div class="tiny muted" style="margin:4px 0">📜 ${esc(p.law)}</div>` : ''}</div>
    <div class="card"><ol class="lern-rec">${p.steps.map((t, i) => `<li class="on"><span class="nr">${i + 1}</span><div><b>${esc(t)}</b>${p.d && p.d[i] ? `<div class="small muted">${esc(p.d[i])}</div>` : ''}</div></li>`).join('')}</ol>
      <div class="row between" style="margin-top:10px"><a class="btn ghost small" href="#/skript-ak/${encodeURIComponent(p.anchor)}">📘 Im Skript</a><button class="btn" data-go>Weiter ›</button></div></div></div>`;
  el.querySelector('[data-go]').onclick = () => { next(null, p); lernSession(el); };
}

function guided(el, gc, head) {
  // Schema am Fall: pro Prüfschritt eine Frage zum Fall, danach wird der Schritt aufgedeckt
  let si = 0, allOk = true;
  const done = [];
  const schemaBox = (all) => `<div class="card gd-schema"><div class="tiny muted">Dein Prüfschema ${all ? '– komplett' : 'bisher'}</div>
    <ol class="lern-rec">${gc.steps.map((st, i) => i < done.length || all
      ? `<li class="on ${done[i] === false ? 'miss' : ''}"><span class="nr">${i + 1}</span><div><b>${esc(st.step)}</b><div class="tiny muted">${esc(st.law)}</div></div></li>`
      : `<li><span class="nr">${i + 1}</span><div class="muted">${i === done.length ? '← darum geht es jetzt' : ''}</div></li>`).join('')}</ol></div>`;
  const draw = () => {
    if (si >= gc.steps.length) {
      el.innerHTML = `<div class="lern">${head}
        <div class="card pastel-card pc-0"><div class="tiny muted">${ICON[gc.g] || ''} ${esc(gc.g)} · Schema am Fall</div><h3 style="margin:4px 0">Geschafft: ${esc(gc.sch.title)}</h3>
          <div class="small">Das sind die Prüfschritte, die du gerade am Fall „${esc(gc.t)}“ durchgegangen bist. Lies sie dir noch einmal durch.</div></div>
        ${schemaBox(true)}
        <div class="row between"><a class="btn ghost small" href="#/skript-ak/${encodeURIComponent(gc.a)}">📘 Im Skript</a><button class="btn" data-go>Weiter ›</button></div></div>`;
      el.querySelector('[data-go]').onclick = () => { next(allOk, gc); lernSession(el); };
      return;
    }
    const st = gc.steps[si];
    const order = shuffle(st.o.map((t, k) => ({ t, k })));
    el.innerHTML = `<div class="lern">${head}
      <div class="card pastel-card pc-2 lern-sv"><div class="tiny muted">${ICON[gc.g] || ''} ${esc(gc.g)} · ${esc(gc.sch.title)} am Fall</div><h3 style="margin:4px 0 6px">${esc(gc.t)}</h3>
        ${gc.who ? `<div class="who-chip">${esc(gc.who)}</div>` : ''}<p style="margin:6px 0 0">${esc(gc.sv)}</p></div>
      <div class="card"><div class="tiny muted">Prüfschritt ${si + 1} von ${gc.steps.length}</div><div class="lern-q">${esc(st.q)}</div>
        <div class="lern-opts">${order.map(o => `<button class="lern-opt" data-k="${o.k}">${esc(o.t)}</button>`).join('')}</div><div data-fb></div></div>
      ${schemaBox(false)}</div>`;
    el.querySelectorAll('.lern-opt').forEach(b => b.onclick = () => {
      const k = +b.dataset.k, ok = k === st.c;
      if (!ok) allOk = false;
      done.push(ok);
      el.querySelectorAll('.lern-opt').forEach(x => { x.disabled = true; if (+x.dataset.k === st.c) x.classList.add('ok'); else if (x === b) x.classList.add('bad'); });
      el.querySelector('[data-fb]').innerHTML = `<div class="lern-fb ${ok ? 'ok' : 'bad'}"><b>${ok ? '✓ Richtig.' : '✗ Nicht ganz.'}</b> ${esc(st.w)}</div>
        <div class="gd-step"><span>Das war Prüfschritt ${si + 1}:</span><b>${esc(st.step)}</b><i>${esc(st.law)}</i></div>
        <div class="row" style="justify-content:flex-end;margin-top:10px"><button class="btn" data-go>${si === gc.steps.length - 1 ? 'Zum ganzen Schema ›' : 'Nächster Prüfschritt ›'}</button></div>`;
      el.querySelector('[data-go]').onclick = () => { si++; draw(); scrollTo(0, 0); };
      el.querySelector('[data-fb]').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  };
  draw();
}

// ---------- Heute gelernt (mit ChatGPT erarbeitet) ----------
const today = () => new Date().toLocaleDateString('sv-SE');
const heuteAll = () => store.state.progress.heute || [];
const heuteOf = d => heuteAll().find(x => x.d === d) || { d, ids: [], notes: [] };
function heuteSet(d, fn) {
  store.update(s => {
    const all = s.progress.heute ||= [];
    let x = all.find(y => y.d === d); if (!x) { x = { d, ids: [], notes: [] }; all.push(x); }
    fn(x);
    s.progress.heute = all.filter(y => y.ids.length || y.notes.length).sort((a, b) => b.d.localeCompare(a.d)).slice(0, 60);
  });
}
const fmtD = d => { const t = today(), y = new Date(Date.now() - DAY).toLocaleDateString('sv-SE'); return d === t ? 'Heute' : d === y ? 'Gestern' : new Date(d + 'T12:00').toLocaleDateString('de-AT', { weekday: 'short', day: 'numeric', month: 'numeric' }); };
const norm = t => t.toLowerCase().replace(/§|abgb|\(|\)|\s+/g, ' ').trim();
function heuteQueue(d) {
  const x = heuteOf(d || today()), q = [], seen = new Set();
  const add = i => { if (i && !seen.has(i.id)) { seen.add(i.id); q.push(i); } };
  for (const id of x.ids) {
    const p = byId.get(id); if (!p) continue;
    const gs = items.filter(i => i.kind === 'guided' && i.schema === id);
    if (gs.length) gs.forEach(add); else add(p);
    shuffle(items.filter(i => i.kind === 'fall' && i.a === p.anchor)).slice(0, 2).forEach(add);
  }
  return q;
}
function heuteCard(box) {
  if (!box) return;
  const d = today(), x = heuteOf(d);
  const pz = items.filter(i => i.kind === 'puzzle');
  const n = heuteQueue(d).length;
  const prev = heuteAll().filter(y => y.d !== d).slice(0, 5);
  box.innerHTML = `<div class="small muted">Trag ein, was du heute (zB mit ChatGPT) erarbeitet hast. Am Abend oder unterwegs festigst du es hier mit Fällen.</div>
    <div class="heute-in"><input type="text" placeholder="zB „GoA“, „1041“, „Pflichtteil“ …" data-hq autocomplete="off"><div class="heute-sug" data-hs></div></div>
    <div class="heute-chips">${x.ids.map(id => byId.get(id)).filter(Boolean).map(p => `<span class="hc">${esc(p.title)}<button data-rm="${esc(p.id)}" aria-label="entfernen">×</button></span>`).join('')}${x.notes.map((t, i) => `<span class="hc note">✎ ${esc(t)}<button data-rmn="${i}" aria-label="entfernen">×</button></span>`).join('')}</div>
    ${n ? `<a class="btn lern-big" href="#/lernen/start/heute/${d}">▶ Jetzt festigen <span>${n} Aufgaben zu deinen Themen von heute</span></a>` : (x.notes.length ? '<div class="tiny muted">Zu freien Notizen gibt es noch keine Aufgaben – wähl am besten ein Thema aus der Vorschlagsliste.</div>' : '')}
    ${prev.length ? `<div class="tiny muted" style="margin-top:10px">Frühere Tage</div><ul class="lern-weak">${prev.map(y => { const c = heuteQueue(y.d).length; return `<li><div><div class="item-title">${fmtD(y.d)}</div><div class="tiny muted">${esc([...y.ids.map(id => byId.get(id)?.title).filter(Boolean), ...y.notes].join(' · '))}</div></div>${c ? `<a class="btn secondary small" href="#/lernen/start/heute/${y.d}">festigen</a>` : ''}</li>`; }).join('')}</ul>` : ''}`;
  const inp = box.querySelector('[data-hq]'), sug = box.querySelector('[data-hs]');
  const show = () => {
    const v = norm(inp.value); if (v.length < 2) { sug.innerHTML = ''; return; }
    const words = v.split(' ').filter(Boolean);
    const hits = pz.filter(p => !x.ids.includes(p.id) && words.every(w => norm(p.title + ' ' + p.law).includes(w))).sort((p, q) => (norm(q.title).includes(words[0]) ? 1 : 0) - (norm(p.title).includes(words[0]) ? 1 : 0)).slice(0, 8);
    sug.innerHTML = hits.map(p => `<button data-add="${esc(p.id)}"><b>${esc(p.title)}</b><span>${ICON[p.g] || ''} ${esc(p.g)}</span></button>`).join('')
      + `<button data-note><span>Als freie Notiz speichern: „${esc(inp.value.trim())}“</span></button>`;
    sug.querySelectorAll('[data-add]').forEach(b => b.onmousedown = b.onclick = e => { e.preventDefault(); heuteSet(d, y => { if (!y.ids.includes(b.dataset.add)) y.ids.push(b.dataset.add); }); heuteCard(box); });
    sug.querySelector('[data-note]').onmousedown = sug.querySelector('[data-note]').onclick = e => { e.preventDefault(); const t = inp.value.trim(); if (t) heuteSet(d, y => y.notes.push(t)); heuteCard(box); };
  };
  inp.oninput = show;
  inp.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); const f = sug.querySelector('[data-add]'); if (f) f.click(); } };
  box.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { heuteSet(d, y => { y.ids = y.ids.filter(i => i !== b.dataset.rm); }); heuteCard(box); });
  box.querySelectorAll('[data-rmn]').forEach(b => b.onclick = () => { heuteSet(d, y => { y.notes.splice(+b.dataset.rmn, 1); }); heuteCard(box); });
}

function summary(el) {
  const firsts = session.res.filter(r => r.first);
  const ok = firsts.filter(r => r.ok).length;
  const min = Math.max(1, Math.round((Date.now() - session.start) / MIN));
  const wrong = firsts.filter(r => !r.ok).map(r => byId.get(r.id));
  el.innerHTML = `<div class="lern">
    <div class="card pastel-card pc-0" style="text-align:center"><div style="font-size:2.4rem">${ok === firsts.length ? '🎉' : ok >= firsts.length * 0.7 ? '💪' : '🌱'}</div>
      <h2 style="margin:4px 0">${ok} von ${firsts.length} beim ersten Versuch richtig</h2><div class="small muted">${min} Minute${min > 1 ? 'n' : ''} · Falsches kommt in 10 Minuten bzw. morgen wieder</div></div>
    ${wrong.length ? `<div class="card"><h3 style="margin-top:0">Nochmal anschauen</h3><ul class="lern-weak">${wrong.map(i => `<li><div><div class="item-title">${esc(i.title)}</div><div class="tiny muted">${ICON[i.g] || ''} ${esc(i.g)}</div></div><a class="btn secondary small" href="#/skript-ak/${encodeURIComponent(i.a)}">📘 Skript</a></li>`).join('')}</ul></div>` : ''}
    <div class="row" style="gap:8px;justify-content:center"><a class="btn" href="#/lernen/start/kern">▶ Noch 5 Minuten Kernthemen</a><a class="btn secondary" href="#/lernen">📊 Lernstand</a></div></div>`;
  session = null;
}

// Kleine Karte für die Übersicht
export async function lernSummary() { if (!(await load())) return null; return kern.length ? stats(kernItems()) : stats(items.filter(i => isOn(i.g))); }
export async function lernCard(box) {
  if (!(await load())) { box.innerHTML = ''; return; }
  const all = stats(items), [ic, il] = ampel(all);
  box.innerHTML = `<div class="card pastel-card pc-0 lern-hero"><div class="row between" style="align-items:flex-start"><div><h3 style="margin:0">🧠 Lernen</h3><div class="small muted">${ic} ${il} · ${all.mastered}/${all.total} sitzen${all.acc != null ? ` · ${all.acc} % richtig` : ''}</div></div><div class="lern-days"><b>${daysLeft()}</b><span>Tage</span></div></div>
    <div class="lern-bar"><span style="width:${all.pct}%"></span></div>
    <div class="row" style="gap:8px;margin-top:10px;flex-wrap:wrap"><a class="btn" href="#/lernen/start/kern">▶ 5 Minuten Kernthemen</a><a class="btn secondary small" href="#/riedler">🎯 Riedler Vorbereitung</a><a class="btn secondary small" href="#/uebung">📂 Übung WS 26/27</a><a class="btn secondary small" href="#/lernen">📊 Lernstand</a><a class="btn secondary small" href="#/skript-ak">📘 Skript</a><a class="btn secondary small" href="#/skript-ak/k15">⚡ Kurzfassung</a><a class="btn secondary small" href="#/skript-ak/k16">📋 Schemata</a></div></div>`;
}
