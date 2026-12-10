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

let D = null, items = [], byId = new Map();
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
  byId = new Map(items.map(i => [i.id, i]));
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
function pick({ kind = 'mix', g = null, n = 10, ids = null } = {}) {
  const now = Date.now();
  let pool = items.filter(i => (kind === 'mix' || i.kind === kind) && (g ? i.g === g : (ids || isOn(i.g))) && (!ids || ids.includes(i.id)));
  if (ids) return shuffle(pool).slice(0, n);
  const due = shuffle(pool.filter(i => stOf(i.id) && stOf(i.id).due <= now)).sort((a, b) => stOf(a.id).b - stOf(b.id).b);
  // neue Aufgaben: schwache und noch nicht geübte Gebiete zuerst, Erbrecht etwas häufiger
  const gw = gg => { const s = stats(items.filter(i => i.g === gg)); return (s.seen ? 1 - s.pct / 100 : 1.2) + (gg === 'Erbrecht' ? 0.3 : 0) + Math.random() * 0.5; };
  const fresh = pool.filter(i => !stOf(i.id)).map(i => ({ i, w: gw(i.g) + Math.random() })).sort((a, b) => b.w - a.w).map(x => x.i);
  const rest = shuffle(pool.filter(i => stOf(i.id) && stOf(i.id).due > now)).sort((a, b) => stOf(a.id).due - stOf(b.id).due);
  let out = [...due, ...fresh, ...rest];
  if (kind === 'mix') { // etwa 6 Fälle, 4 Puzzles
    const f = out.filter(i => i.kind === 'fall'), p = out.filter(i => i.kind === 'puzzle');
    const nf = Math.min(f.length, Math.round(n * 0.6)), np = Math.min(p.length, n - nf);
    out = shuffle([...f.slice(0, nf + (n - nf - np)), ...p.slice(0, np)]);
  }
  // nicht zwei Aufgaben zum selben Skript-Abschnitt hintereinander, soweit möglich
  return out.slice(0, n);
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
        <div><h2 style="margin:0">Aktiv wiederholen</h2><div class="small muted">Mini-Fälle und Prüfschemata aus deinem Skript – ohne Gesetzestext.</div></div>
        <div class="lern-days"><b>${daysLeft()}</b><span>Tage bis zur Klausur</span></div>
      </div>
      <a class="btn lern-big" href="#/lernen/start/mix">▶ 5 Minuten lernen <span>10 Aufgaben${chosenG().length ? ' · nur ' + gs.filter(isOn).length + ' gewählte Gebiete' : ''}</span></a>
      <div class="row" style="gap:8px;flex-wrap:wrap">
        <a class="btn secondary small" href="#/lernen/start/fall">⚖️ Nur Mini-Fälle</a>
        <a class="btn secondary small" href="#/lernen/start/puzzle">🧩 Nur Prüfschemata</a>
        ${w.length ? `<a class="btn secondary small" href="#/lernen/start/fehler">🔁 Meine Fehler (${w.length})</a>` : ''}
        <a class="btn ghost small" href="#/skript-ak">📘 Skript</a><a class="btn ghost small" href="#/skript-ak/k15">⚡ Kurzfassung</a><a class="btn ghost small" href="#/skript-ak/k16">📋 Schemata kompakt</a>
      </div>
    </div>

    <h2>Was willst du üben?</h2>
    <div class="card"><div class="small muted" style="margin-bottom:8px">Tippe die Rechtsgebiete an, die in deinen Lerneinheiten vorkommen sollen. Abgewählte Gebiete kommen nicht mehr dran, bis du sie wieder einschaltest.</div>
      <div class="lern-sel">${gs.map(g => `<button class="lern-tg ${isOn(g) ? 'on' : ''}" data-tg="${esc(g)}">${isOn(g) ? '✓' : '＋'} ${ICON[g] || ''} ${esc(g)} <span class="tiny">(${items.filter(i => i.g === g).length})</span></button>`).join('')}</div>
      <div class="tiny muted" style="margin-top:8px">${chosenG().length ? `${gs.filter(isOn).length} von ${gs.length} Gebieten gewählt · <a href="#" data-allg>alle einschalten</a>` : 'Alle Gebiete sind gewählt.'}</div></div>

    <h2>Mein Lernstand</h2>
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
    </div>

    <h2>Das solltest du dir noch anschauen</h2>
    ${w.length ? `<div class="card"><ul class="lern-weak">${w.map(({ i, x }) => `<li><div><div class="item-title">${esc(i.title)}</div><div class="tiny muted">${ICON[i.g] || ''} ${esc(i.g)} · ${i.kind === 'fall' ? 'Mini-Fall' : 'Prüfschema'} · ${x.bad}× falsch</div></div>
      <div class="row" style="gap:6px"><a class="btn secondary small" href="#/skript-ak/${encodeURIComponent(i.a)}">📘 Skript</a><a class="btn small" href="#/lernen/start/eins/${encodeURIComponent(i.id)}">nochmal</a></div></li>`).join('')}</ul></div>`
      : `<div class="card small muted">${all.seen ? 'Gerade keine offenen Fehler – sehr gut!' : 'Sobald du übst, siehst du hier, was noch nicht sitzt – mit direktem Link zur Stelle im Skript.'}</div>`}
  </div>`;
  el.querySelectorAll('[data-tg]').forEach(b => b.onclick = () => {
    if (isOn(b.dataset.tg) && gs.filter(isOn).length === 1) return; // mindestens ein Gebiet
    toggleG(b.dataset.tg, gs); lernHome(el);
  });
  const ag = el.querySelector('[data-allg]'); if (ag) ag.onclick = e => { e.preventDefault(); store.update(s => { s.progress.lernGebiete = []; s.progress.lernAt = Date.now(); }); lernHome(el); };
}

// ---------- Einheit ----------
export async function lernStart(el, mode, arg) {
  if (!(await load())) { el.innerHTML = '<div class="card">Das Lernprogramm konnte nicht geladen werden.</div>'; return; }
  let q;
  if (mode === 'fehler') q = pick({ ids: weak().map(x => x.i.id), n: 10 });
  else if (mode === 'eins') q = [byId.get(arg)].filter(Boolean);
  else q = pick({ kind: ['fall', 'puzzle'].includes(mode) ? mode : 'mix', g: arg || null });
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
  if (item.kind === 'fall') fall(el, item, head); else puzzle(el, item, head);
}

function next(ok, item) {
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
  const pool = shuffle(p.steps.map((t, k) => ({ t, k })));
  let chosen = [];
  const draw = (checked = false) => {
    const left = pool.filter(x => !chosen.includes(x));
    const ok = checked && chosen.every((x, i) => x.k === i);
    el.innerHTML = `<div class="lern">${head}
      <div class="card pastel-card pc-1"><div class="tiny muted">${ICON[p.g] || ''} ${esc(p.g)} · Prüfschema</div><h3 style="margin:4px 0">${esc(p.title)}</h3>
        ${p.who ? `<div class="who-chip">${esc(p.who)}</div>` : ''}
        ${p.law ? `<div class="tiny muted" style="margin:4px 0">📜 Ableiten aus: ${esc(p.law)}</div>` : ''}
        <div class="small">Tippe die Prüfschritte in der <strong>richtigen Reihenfolge</strong> an.</div></div>
      <div class="card"><div class="tiny muted">Deine Reihenfolge</div>
        <ol class="lern-order">${chosen.map((x, i) => `<li class="${checked ? (x.k === i ? 'ok' : 'bad') : ''}" data-back="${i}"><span class="nr">${i + 1}</span>${esc(x.t)}</li>`).join('') || '<li class="tiny muted" style="list-style:none">– noch leer –</li>'}</ol>
        ${checked ? '' : `<div class="tiny muted" style="margin-top:8px">Zur Auswahl</div><div class="lern-pool">${left.map(x => `<button class="lern-chip" data-pick="${x.k}">${esc(x.t)}</button>`).join('')}</div>`}
        <div data-fb>${checked ? `<div class="lern-fb ${ok ? 'ok' : 'bad'}"><b>${ok ? '✓ Alles in der richtigen Reihenfolge.' : '✗ So ist es richtig:'}</b>
          <ol class="lern-sol">${p.steps.map((t, i) => `<li><span class="nr">${i + 1}</span><b>${esc(t)}</b>${p.d && p.d[i] ? `<div class="tiny muted">${esc(p.d[i])}</div>` : ''}</li>`).join('')}</ol></div>
          <div class="row between" style="margin-top:10px"><a class="btn ghost small" href="#/skript-ak/${encodeURIComponent(p.anchor)}">📘 Im Skript</a><button class="btn" data-go>Weiter ›</button></div>`
          : (left.length ? '' : '<div class="row" style="justify-content:flex-end;margin-top:10px"><button class="btn secondary small" data-reset>↺ neu</button><button class="btn" data-check>Prüfen</button></div>')}</div>
      </div></div>`;
    if (!checked) {
      el.querySelectorAll('[data-pick]').forEach(b => b.onclick = () => { chosen.push(pool.find(x => x.k === +b.dataset.pick)); draw(); });
      el.querySelectorAll('[data-back]').forEach(b => b.onclick = () => { chosen = chosen.slice(0, +b.dataset.back); draw(); });
      const c = el.querySelector('[data-check]'); if (c) c.onclick = () => draw(true);
      const r = el.querySelector('[data-reset]'); if (r) r.onclick = () => { chosen = []; draw(); };
    } else el.querySelector('[data-go]').onclick = () => { next(ok, p); lernSession(el); };
  };
  draw();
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
    <div class="row" style="gap:8px;justify-content:center"><a class="btn" href="#/lernen/start/mix">▶ Noch 5 Minuten</a><a class="btn secondary" href="#/lernen">📊 Lernstand</a></div></div>`;
  session = null;
}

// Kleine Karte für die Übersicht
export async function lernSummary() { if (!(await load())) return null; return stats(items.filter(i => isOn(i.g))); }
export async function lernCard(box) {
  if (!(await load())) { box.innerHTML = ''; return; }
  const all = stats(items), [ic, il] = ampel(all);
  box.innerHTML = `<div class="card pastel-card pc-0 lern-hero"><div class="row between" style="align-items:flex-start"><div><h3 style="margin:0">🧠 Lernen</h3><div class="small muted">${ic} ${il} · ${all.mastered}/${all.total} sitzen${all.acc != null ? ` · ${all.acc} % richtig` : ''}</div></div><div class="lern-days"><b>${daysLeft()}</b><span>Tage</span></div></div>
    <div class="lern-bar"><span style="width:${all.pct}%"></span></div>
    <div class="row" style="gap:8px;margin-top:10px;flex-wrap:wrap"><a class="btn" href="#/lernen/start/mix">▶ 5 Minuten lernen</a><a class="btn secondary small" href="#/lernen">📊 Lernstand</a><a class="btn secondary small" href="#/skript-ak">📘 Skript</a><a class="btn secondary small" href="#/skript-ak/k15">⚡ Kurzfassung</a><a class="btn secondary small" href="#/skript-ak/k16">📋 Schemata</a></div></div>`;
}
