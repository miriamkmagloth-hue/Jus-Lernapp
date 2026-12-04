// Fallprüfungs-Training: Start, Lernrunde, Themen, Kodex, Fehlerkartei, Gesetzesaufbau
import { store } from './store.js';
import { esc, enrich, openModal, closeModal } from './ui.js';
import { setTitle } from './app.js';
import { paint } from './paint.js';
import { cheer } from './cheer.js';
import * as T from './training.js';

const fmt = (s, law = 'ABGB') => {
  const lines = String(s || '').split('\n');
  let html = '', inList = false;
  for (const raw of lines) {
    const l = raw.trimEnd();
    const li = l.match(/^\s*[-•]\s+(.*)$/);
    if (li) { if (!inList) { html += '<ul>'; inList = true; } html += `<li>${inline(li[1], law)}</li>`; continue; }
    if (inList) { html += '</ul>'; inList = false; }
    html += l.trim() ? `<p>${inline(l, law)}</p>` : '';
  }
  return html + (inList ? '</ul>' : '');
};
const inline = (s, law) => enrich(esc(s), law).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\[(S\.[^\]]+)\]/g, '<span class="cite">[$1]</span>');
const TYP = { ag: '§ Anspruchsgrundlage', vor: '🧩 Voraussetzungen', fall: '⚖️ Mini-Fall', falle: '⚠️ Klausurfalle', kodex: '📕 Kodex', netz: '🔗 Vernetzung', fehler: '❌ Fehlerkartei' };
const colorOf = p => p >= 75 ? '#9fdba8' : p >= 50 ? '#f6d77a' : p >= 25 ? '#f7c08a' : '#f3a9b9';

function noTraining(el) {
  el.innerHTML = `<div class="card small muted">Lade die Trainingskarten …</div>`;
  T.ensureTraining().then(ok => { if (T.training()) { window.dispatchEvent(new HashChangeEvent('hashchange')); } else el.innerHTML = `<div class="card"><h3>Fallprüfungs-Training</h3><p class="small">Die Trainingskarten konnten nicht geladen werden. Bitte prüfe die Internetverbindung und lade die App neu.</p></div>`; });
}

// ---------- Start ----------
export function trainHome(el) {
  setTitle('Training');
  const tr = T.training(); if (!tr) return noTraining(el);
  const foc = T.focus(), cnt = T.todayCounts();
  const groups = [...new Set(tr.topics.map(t => t.g))];
  const stats = Object.fromEntries(tr.topics.map(t => [t.id, T.topicStats(t.id)]));
  const ready = t => stats[t.id].total > 0;
  el.innerHTML = `
    <div class="card pastel-card pc-0">
      <h3 style="margin-top:0">Heute lerne ich …</h3>
      <div class="small muted" style="margin-bottom:8px">Tippe an, womit du dich gerade beschäftigst. Neue Karten kommen aus diesen Themen, Wiederholungen aus allen.</div>
      <div class="chips">${tr.topics.filter(ready).map(t => `<button class="chip ${foc.includes(t.id) ? 'on' : ''}" data-focus="${t.id}">${esc(t.name)}</button>`).join('')}</div>
      ${tr.topics.some(t => !ready(t)) ? `<details class="tiny muted" style="margin-top:6px"><summary>Themen ohne Karten (folgen noch)</summary>${tr.topics.filter(t => !ready(t)).map(t => esc(t.name)).join(' · ')}</details>` : ''}
      <div class="row" style="margin-top:12px;gap:8px">
        <a class="btn" href="#/karten/lernen/mix">▶ Lernen starten <span class="tiny">(${cnt.due} fällig · ${Math.min(cnt.fresh, 12)} neu)</span></a>
        <a class="btn secondary" href="#/karten/lernen/kodex">📕 Kodex-Training</a>
        <a class="btn secondary" href="#/skript-ak">📘 Falllösungs-Skript</a>
      </div>
    </div>
    <div class="card">
      <div class="row between"><h3 style="margin:0">❌ Fehlerkartei</h3><button class="btn small" data-a="addf">+ Fehler eintragen</button></div>
      <div class="small muted" style="margin-top:4px">Was du in einer Falllösung (z. B. mit ChatGPT) falsch hattest, wird hier zur Karte und kommt öfter dran. Falsche Antworten aus Multiple Choice und Mini-Fällen landen automatisch hier.</div>
      <div class="row" style="margin-top:8px;gap:8px"><a class="btn secondary small" href="#/karten/lernen/fehler">Fehler wiederholen (${cnt.fehler})</a><a class="btn ghost small" href="#/karten/fehler">Alle ansehen (${T.userCards().filter(c => !c.deleted && c.typ === 'fehler').length})</a></div>
    </div>
    <div class="card">
      <div class="row between"><h3 style="margin:0">📊 Wissensstand</h3><a class="btn ghost small" href="#/karten/gesetz">🧭 So ist das ABGB aufgebaut</a></div>
      <div class="tiny muted" style="margin:4px 0 8px">Wie sicher du die Karten eines Themas gerade abrufen kannst. Sinkt langsam, wenn du nicht wiederholst. ★ = wie oft das Thema in Klausuren vorkam.</div>
      ${groups.map(g => `<div class="tiny muted" style="margin:10px 0 2px;font-weight:600">${esc(g)}</div>` + tr.topics.filter(t => t.g === g).map(t => { const s = stats[t.id]; return `<a class="kn-row" href="#/karten/thema/${t.id}">
          <span class="kn-name">${esc(t.name)} <span class="stars s${t.stars}">${'★'.repeat(t.stars)}</span></span>
          <span class="kn-bar"><span style="width:${s.pct}%;background:${colorOf(s.pct)}"></span></span>
          <span class="kn-pct">${s.total ? s.pct + ' %' : '–'}</span></a>`; }).join('')).join('')}
      ${(() => { const weak = tr.topics.filter(t => ready(t) && t.stars >= 3).sort((a, b) => stats[a.id].pct - stats[b.id].pct).slice(0, 3); return weak.length ? `<div class="notice small" style="margin-top:10px">💡 Vorschlag für als Nächstes: ${weak.map(t => `<strong>${esc(t.name)}</strong> (${stats[t.id].pct} %)`).join(', ')} – Klausurklassiker mit noch niedrigem Stand.</div>` : ''; })()}
    </div>
    <div class="tiny muted" style="text-align:center;margin:8px">Die alten Begriffs-Karteikarten findest du <a href="#/begriffskarten">hier</a>.</div>`;
  el.querySelectorAll('[data-focus]').forEach(b => b.onclick = () => { const id = b.dataset.focus; const f = T.focus(); T.setFocus(f.includes(id) ? f.filter(x => x !== id) : [...f, id]); trainHome(el); });
  el.querySelector('[data-a=addf]').onclick = () => addFehler(() => trainHome(el));
}

// ---------- Fehler eintragen ----------
export function addFehler(done, pre = {}) {
  const tr = T.training();
  openModal(`<div class="row between"><h3 style="margin:0">❌ Fehler eintragen</h3><button class="btn ghost" data-x>✕</button></div>
    <p class="small muted">Schreib es so auf, dass du es später abfragen kannst – als Frage und richtige Lösung.</p>
    <label class="small">Thema</label><select data-t>${tr.topics.map(t => `<option value="${t.id}" ${(pre.t || T.focus()[0]) === t.id ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select>
    <label class="small" style="margin-top:8px;display:block">Was war gefragt / was hast du falsch gemacht?</label>
    <textarea data-q rows="3" placeholder="z. B. Zahlung des Schuldners an den Altgläubiger nach der Zession – befreit das?">${esc(pre.q || '')}</textarea>
    <label class="small" style="margin-top:8px;display:block">Richtige Lösung</label>
    <textarea data-a rows="4" placeholder="z. B. Nur solange der Schuldner nicht verständigt ist (§ 1395 S 2 ABGB) …">${esc(pre.a || '')}</textarea>
    <div class="row" style="justify-content:flex-end;margin-top:10px"><button class="btn" data-save>Speichern</button></div>`, c => {
    c.querySelector('[data-x]').onclick = closeModal;
    c.querySelector('[data-save]').onclick = () => {
      const q = c.querySelector('[data-q]').value.trim(), a = c.querySelector('[data-a]').value.trim();
      if (!q || !a) { alert('Bitte Frage und Lösung ausfüllen.'); return; }
      T.addUserCard({ t: c.querySelector('[data-t]').value, q, a, typ: 'fehler', src: pre.src || 'manuell' });
      closeModal(); done && done();
    };
  });
}

export function fehlerList(el) {
  setTitle('Fehlerkartei');
  const cs = T.userCards().filter(c => !c.deleted && c.typ === 'fehler').sort((a, b) => b.at - a.at);
  el.innerHTML = `<div class="card"><div class="row between"><a class="btn ghost small" href="#/karten">‹ Training</a><button class="btn small" data-a="add">+ Fehler eintragen</button></div></div>
    ${cs.length ? cs.map(c => `<div class="card small"><div class="tiny muted">${esc(T.topicById(c.t)?.name || '')} · ${new Date(c.at).toLocaleDateString('de-AT')}${c.src && c.src !== 'manuell' ? ' · ' + esc(c.src) : ''}</div><div style="margin:4px 0"><strong>${esc(c.q)}</strong></div><div class="fk-back">${fmt(c.a)}</div><div style="text-align:right"><button class="btn ghost small" data-del="${c.id}">löschen</button></div></div>`).join('') : '<div class="card small muted">Noch keine Fehler eingetragen.</div>'}`;
  el.querySelector('[data-a=add]').onclick = () => addFehler(() => fehlerList(el));
  el.querySelectorAll('[data-del]').forEach(b => b.onclick = () => { if (confirm('Diese Karte löschen?')) { T.deleteUserCard(b.dataset.del); fehlerList(el); } });
}

// ---------- Thema ----------
export function topicView(el, id) {
  const tr = T.training(); if (!tr) return noTraining(el);
  const t = T.topicById(id); if (!t) { el.innerHTML = '<div class="card">Thema nicht gefunden.</div>'; return; }
  setTitle(t.name);
  const sub = T.trainSub(), s = T.topicStats(id);
  const cs = T.allCards().filter(c => c.t === id);
  const chs = (t.ch || []).map(cid => { for (const b of sub.books) { const c = b.chapters?.find(x => x.id === cid); if (c) return { b, c }; } return null; }).filter(Boolean);
  el.innerHTML = `<div class="card pastel-card pc-2"><div class="row between"><a class="btn ghost small" href="#/karten">‹ Training</a><span class="stars s${t.stars}">${'★'.repeat(t.stars)}</span></div>
      <h3>${esc(t.name)}</h3>${t.info ? `<div class="small">${fmt(t.info)}</div>` : ''}
      <div class="kn-bar big"><span style="width:${s.pct}%;background:${colorOf(s.pct)}"></span></div>
      <div class="tiny muted">${s.pct} % · ${s.seen} von ${s.total} Karten gelernt${s.due ? ` · ${s.due} fällig` : ''}</div>
      <div class="row" style="margin-top:10px;gap:8px"><a class="btn" href="#/karten/lernen/thema-${id}">▶ Nur dieses Thema lernen</a>${akAnchorFor(id) ? `<a class="btn secondary small" href="#/skript-ak/${akAnchorFor(id)}">📘 Im Falllösungs-Skript</a>` : ''}${chs.map(x => `<a class="btn secondary small" href="#/fach/${sub.id}/kapitel/${x.c.id}">📘 ${esc(x.c.title.replace(/^(\d+)\.\s*Kapitel:\s*/, 'Kap. $1 '))}</a>`).join('')}</div></div>
    ${(t.netz || []).length ? `<div class="card"><h3 style="margin-top:0">🔗 Was hängt damit zusammen?</h3><div class="small muted">Diese Fragen tauchen in Fällen zusammen mit ${esc(t.name)} auf:</div>
      <div class="netz">${t.netz.map(n => `<div class="netz-item" data-chid="${n.ch || ''}"><div><strong>${inline(n.titel)}</strong>${n.to && T.topicById(n.to) ? ` <a class="tiny" href="#/karten/thema/${n.to}">→ ${esc(T.topicById(n.to).name)}</a>` : ''}</div><div class="small">${inline(n.text)}</div></div>`).join('')}</div></div>` : ''}
    <div class="card"><h3 style="margin-top:0">Karten (${cs.length})</h3>${cs.map(c => `<details class="fk-item"><summary><span class="tiny muted">${TYP[c.typ] || ''}</span> ${esc(c.q.split('\n')[0].slice(0, 140))}</summary><div class="fk-back small">${fmt(c.a)}${c.weg ? `<div class="kodex-weg">${fmt('🧭 ' + c.weg)}</div>` : ''}${c.s ? `<div class="tiny"><span class="cite">[${esc(c.s)}]</span></div>` : ''}</div></details>`).join('')}</div>`;
  el.querySelectorAll('.fk-item').forEach((d, i) => { if (cs[i]?.ch) d.setAttribute('data-chid', cs[i].ch); });
  paint(el);
}

// ---------- Lernrunde ----------
export function sessionView(el, mode = 'mix') {
  const tr = T.training(); if (!tr) return noTraining(el);
  const topic = mode.startsWith('thema-') ? mode.slice(6) : null;
  const m = topic ? 'mix' : mode;
  let queue = T.buildSession({ mode: m, topic });
  setTitle(m === 'kodex' ? 'Kodex-Training' : m === 'fehler' ? 'Fehlerkartei' : topic ? T.topicById(topic)?.name || 'Lernen' : 'Lernen');
  if (!queue.length) {
    el.innerHTML = `<div class="card"><h3>🎉 Für jetzt ist alles erledigt!</h3><p class="small">${m === 'mix' && !T.focus().length ? 'Wähle auf der Trainingsseite unter „Heute lerne ich …“ ein Thema, dann kommen neue Karten.' : 'Keine fälligen oder neuen Karten in dieser Auswahl. Morgen gibt es wieder Wiederholungen.'}</p><a class="btn" href="#/karten">Zur Übersicht</a></div>`;
    return;
  }
  let i = 0, right = 0, done = 0;
  const total = queue.length;
  const show = () => {
    if (i >= queue.length) {
      el.innerHTML = `<div class="card pastel-card pc-2"><h3>Runde geschafft! 🎉</h3><p>${done} Karten, davon ${right} gewusst.</p><div class="row" style="gap:8px"><a class="btn" href="#/karten">Zur Übersicht</a><a class="btn secondary" href="#/karten/lernen/${mode}">Weiter lernen</a></div></div>`;
      return;
    }
    const c = queue[i], st = T.fk()[c.id];
    const topicName = T.topicById(c.t)?.name || '';
    const isK = c.typ === 'kodex';
    el.innerHTML = `<div data-no-rerender hidden></div><div class="fk-progress"><span style="width:${Math.round(100 * done / total)}%"></span></div>
      <div class="card fk-card" data-chid="${c.ch || ''}">
        <div class="row between tiny muted"><span>${TYP[c.typ] || ''} · ${esc(topicName)}</span><span>${st?.last ? 'Wiederholung' : 'neu'} · ${Math.min(i + 1, total)}/${total}</span></div>
        <div class="fk-front">${fmt(c.q)}</div>
        ${isK ? `<div class="row" style="gap:6px;flex-wrap:nowrap"><input data-norm placeholder="Deine Norm, z. B. § 1395" style="flex:1" autocomplete="off"><button class="btn" data-a="check">Prüfen</button></div><div class="tiny muted" style="margin-top:4px">Such die Norm im Gesetz (Kodex oder RIS), bevor du nachschaust. Kein Plan? Einfach „Prüfen“ drücken.</div>`
          : `<textarea data-try rows="3" placeholder="Erst selbst überlegen – gern stichwortartig aufschreiben (optional) …"></textarea><button class="btn" data-a="flip" style="margin-top:8px;width:100%">Antwort aufdecken</button>`}
        <div data-back></div>
      </div>
      <div class="row between" style="margin-top:6px"><a class="btn ghost small" href="#/karten">‹ Beenden</a><button class="btn ghost small" data-a="err">❌ als Fehler merken</button></div>`;
    const back = el.querySelector('[data-back]');
    const reveal = (verdict = '') => {
      el.querySelector('[data-a=flip]')?.remove(); el.querySelector('[data-a=check]')?.setAttribute('disabled', '');
      back.innerHTML = `<div class="fk-back">${verdict}${fmt(c.a)}${c.weg ? `<div class="kodex-weg"><strong>🧭 So findest du hin:</strong>${fmt(c.weg)}</div>` : ''}${c.s ? `<div class="tiny" style="margin-top:6px">Im Buch: <span class="cite">[${esc(c.s)}]</span></div>` : ''}</div>
        <div class="tiny muted" style="margin:10px 0 4px">Wie gut wusstest du es?</div>
        <div class="fk-grades">${[['Nochmal', 0], ['Schwer', 1], ['Gut', 2], ['Leicht', 3]].map(([l, g]) => `<button class="btn g${g}" data-g="${g}">${l}<span>${T.previewIvl(st, g)}</span></button>`).join('')}</div>`;
      paint(back);
      back.querySelectorAll('[data-g]').forEach(b => b.onclick = () => {
        const g = +b.dataset.g;
        T.grade(c, g); cheer(g >= 2 ? 1 : g === 1 ? 0.5 : 0);
        done++; if (g >= 2) right++;
        if (g === 0) queue.push(c); // gleich nochmal am Ende der Runde
        i++; show(); window.scrollTo({ top: 0 });
      });
    };
    el.querySelector('[data-a=flip]')?.addEventListener('click', () => reveal());
    const chk = el.querySelector('[data-a=check]');
    if (chk) {
      const inp = el.querySelector('[data-norm]');
      const go = () => {
        const v = inp.value.trim();
        const r = T.checkNorm(v, c.norms);
        const verdict = !v ? '' : r.ok ? `<div class="notice ok small"><strong>✅ Richtig gefunden!</strong>${!r.all ? ' (Es gehört noch mehr dazu – siehe unten.)' : ''}</div>` : `<div class="notice err small"><strong>Nicht ganz.</strong> Gesucht: ${esc(c.norms.join(', '))}</div>`;
        reveal(verdict);
      };
      chk.onclick = go; inp.onkeydown = e => { if (e.key === 'Enter') go(); };
      setTimeout(() => inp.focus(), 50);
    }
    el.querySelector('[data-a=err]').onclick = () => addFehler(null, { t: c.t, q: c.q, a: c.a + (c.weg ? '\n\n' + c.weg : ''), src: 'aus Karte' });
  };
  show();
}

// ---------- Gesetzesaufbau ----------
export function gesetzView(el) {
  setTitle('So ist das ABGB aufgebaut');
  const tr = T.training(); if (!tr?.gesetz) return noTraining(el);
  const node = n => `<li><span class="gz-t">${inline(n.t)}</span>${n.p ? ` <span class="gz-p">${inline(n.p)}</span>` : ''}${n.h ? `<div class="tiny muted">${inline(n.h)}</div>` : ''}${n.c ? `<ul>${n.c.map(node).join('')}</ul>` : ''}</li>`;
  el.innerHTML = `<div class="card"><a class="btn ghost small" href="#/karten">‹ Training</a>
    <h3>🧭 So findest du dich im ABGB zurecht</h3><div class="small">${fmt(tr.gesetz.intro)}</div></div>
    <div class="card gz-tree"><ul>${tr.gesetz.tree.map(node).join('')}</ul></div>
    ${tr.gesetz.tipps ? `<div class="card"><h3 style="margin-top:0">Tipps fürs Suchen</h3>${fmt(tr.gesetz.tipps)}</div>` : ''}`;
}

// ---------- Kartenpaket einspielen (Link mit Schlüssel) ----------
export async function importView(el, key) {
  setTitle('Karten einspielen');
  el.innerHTML = '<div class="card">Spiele die neuen Karten ein …</div>';
  try {
    const buf = new Uint8Array(await (await fetch('/import.bin', { cache: 'no-store' })).arrayBuffer());
    const k = await crypto.subtle.importKey('raw', Uint8Array.from(atob(decodeURIComponent(key)), c => c.charCodeAt(0)), 'AES-GCM', false, ['decrypt']);
    const data = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: buf.slice(0, 12) }, k, buf.slice(12))));
    const sub = T.trainSub() || store.state.subjects.find(s => /bürgerlich/i.test(s.name)) || store.state.subjects[0];
    if (!sub) throw new Error('Kein Fach gefunden.');
    const before = sub.training?.cards?.length || 0;
    store.update(s => { const x = s.subjects.find(y => y.id === sub.id); x.training = data; if (!s.progress.fkFocus?.length && data.focus) s.progress.fkFocus = data.focus; });
    el.innerHTML = `<div class="card pastel-card pc-2"><h3>✅ Karten eingespielt</h3><p>${data.cards.length} Karten in ${data.topics.length} Themen${before ? ` (vorher ${before})` : ''}. Dein Lernstand bleibt erhalten.</p><a class="btn" href="#/karten">Zum Training</a></div>`;
  } catch (e) {
    el.innerHTML = `<div class="card"><div class="notice err">Das hat nicht geklappt: ${esc(e.message)}</div><p class="small">Bitte lade die App einmal neu und öffne den Link nochmal.</p></div>`;
  }
}

// ---------- Kasten auf der Übersicht ----------
export async function homeWidget(box) {
  let tr = T.training();
  if (!tr) { box.innerHTML = '<div class="card small muted">Lade die Trainingskarten …</div>'; await T.ensureTraining(); tr = T.training(); }
  if (!tr) { box.innerHTML = ''; return; }
  const draw = () => {
    const foc = T.focus(), cnt = T.todayCounts();
    const ready = tr.topics.filter(t => T.topicStats(t.id).total > 0);
    const show = [...new Set([...foc, ...ready.map(t => t.id)])].map(T.topicById).filter(Boolean).slice(0, 6);
    box.innerHTML = `<div class="card pastel-card pc-0">
      <h3 style="margin-top:0">📚 Heute lerne ich …</h3>
      <div class="chips">${ready.map(t => `<button class="chip ${foc.includes(t.id) ? 'on' : ''}" data-focus="${t.id}">${esc(t.name)}</button>`).join('')}</div>
      <div class="tiny muted" style="margin-top:6px">${foc.length ? 'Neue Karten kommen aus den markierten Themen, Wiederholungen aus allen.' : 'Tippe an, womit du dich heute beschäftigst.'}</div>
      <div class="row" style="margin-top:10px;gap:8px">
        <a class="btn" href="#/karten/lernen/mix">▶ Lernen <span class="tiny">(${cnt.due} fällig · ${Math.min(cnt.fresh, 12)} neu)</span></a>
        <a class="btn secondary small" href="#/karten/lernen/kodex">📕 Kodex</a>
        <button class="btn secondary small" data-addf>❌ Fehler eintragen</button>
        <a class="btn secondary small" href="#/skript-ak">📘 Falllösungs-Skript</a>
      </div>
      <div style="margin-top:12px">${show.map(t => { const s = T.topicStats(t.id); return `<a class="kn-row" href="#/karten/thema/${t.id}"><span class="kn-name">${esc(t.name)}</span><span class="kn-bar"><span style="width:${s.pct}%;background:${colorOf(s.pct)}"></span></span><span class="kn-pct">${s.total ? s.pct + ' %' : '–'}</span></a>`; }).join('')}</div>
      <a class="tiny" href="#/karten">Alle Themen, Wissensstand & Fehlerkartei ›</a></div>`;
    box.querySelectorAll('[data-focus]').forEach(b => b.onclick = () => { const id = b.dataset.focus; const f = T.focus(); T.setFocus(f.includes(id) ? f.filter(x => x !== id) : [...f, id]); draw(); });
    box.querySelector('[data-addf]').onclick = () => addFehler(draw);
  };
  draw();
}

// ---------- Falllösungs-Skript (AK Riedler) ----------
const TOPIC_AK = { vertrag: 'k3', willen: 'k3', vertretung: 'k3', verzug: 'k4', unmoegl: 'k4', gewl: 'k4', vertraege: 'k4', se: 'k5', gehilfen: 'k5', sebt: 'k5', ekhg: 'k5', phg: 'k5', bereicherung: 'k6', zession: 'k7', aufrechnung: 'k7', buergschaft: 'k7', anweisung: 'k7', eigentum: 'k8', ev: 'k8', pfand: 'k7', grundbuch: 'k8', nachbar: 'k8', erbfolge: 'k10', testament: 'k10', pflichtteil: 'k10', erbschaft: 'k10' };
export const akAnchorFor = t => TOPIC_AK[t] || null;
export async function akView(el, anchor) {
  setTitle('Falllösungs-Skript');
  let ak = T.akSkript();
  if (!ak) { el.innerHTML = '<div class="card small muted">Lade das Skript …</div>'; await T.ensureTraining(); ak = T.akSkript(); }
  if (!ak) { el.innerHTML = '<div class="card">Das Skript konnte nicht geladen werden – bitte App neu laden.</div>'; return; }
  if (!document.getElementById('akFonts')) { const l = document.createElement('link'); l.id = 'akFonts'; l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?family=Patrick+Hand&family=Nunito:wght@400;700&display=swap'; document.head.appendChild(l); }
  el.innerHTML = `<div class="row no-print" style="gap:6px;margin-bottom:8px"><a class="btn ghost small" href="#/">‹ Übersicht</a><button class="btn secondary small" data-print>Drucken / PDF</button></div><div class="ak-host" data-no-rerender></div>`;
  const host = el.querySelector('.ak-host');
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `<style>${ak.css}
    a.norm{color:inherit;text-decoration:underline dotted;text-underline-offset:3px;cursor:pointer}
    .wrap{padding-left:16px;padding-right:16px}.headwrap{padding-left:16px;padding-right:16px}
    nav{top:60px;max-height:calc(100vh - 140px)}</style>${ak.html}`;
  // §-Verweise anklickbar machen (öffnet den Gesetzestext wie überall in der App)
  const walker = document.createTreeWalker(root.querySelector('main') || root, NodeFilter.SHOW_TEXT);
  const nodes = []; while (walker.nextNode()) { const n = walker.currentNode; if (/§|Art\.?\s*\d/.test(n.nodeValue) && !n.parentElement.closest('a,code')) nodes.push(n); }
  for (const n of nodes) { const span = document.createElement('span'); span.innerHTML = enrich(esc(n.nodeValue)); n.replaceWith(span); }
  const go = id => { const t = root.getElementById(id); if (t) window.scrollTo({ top: t.getBoundingClientRect().top + window.scrollY - 70, behavior: 'smooth' }); };
  root.addEventListener('click', async e => {
    const a = e.target.closest('a');
    if (!a) return;
    const h = a.getAttribute('href') || '';
    if (h.startsWith('#') && !h.startsWith('#/')) { e.preventDefault(); go(h.slice(1)); return; }
    if (a.classList.contains('norm') && a.dataset.para) {
      e.preventDefault();
      const { openLaw } = await import('./law.js');
      openLaw({ para: a.dataset.para, law: a.dataset.law, kind: a.dataset.kind || 'para', context: (a.closest('li,p,td') || a.parentElement).textContent, subId: T.trainSub()?.id, href: a.href });
    }
  });
  el.querySelector('[data-print]').onclick = () => window.print();
  if (anchor) setTimeout(() => go(anchor), 100);
}
