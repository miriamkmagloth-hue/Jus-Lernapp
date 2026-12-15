// Fallprüfungs-Training: Start, Lernrunde, Themen, Kodex, Fehlerkartei, Gesetzesaufbau
import { store } from './store.js';
import { esc, enrich, openModal, closeModal } from './ui.js';
import { setTitle } from './app.js';
import { paint } from './paint.js';
import { cheer } from './cheer.js';
import * as T from './training.js';
import { openBook, hasRz } from './bookview.js';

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
const TOPIC_AK = { vertrag: 'k3', willen: 'k3', vertretung: 'k3', verzug: 'k4', unmoegl: 'k4', gewl: 'k4', vertraege: 'k4', se: 'k5', gehilfen: 'k5', sebt: 'k5', ekhg: 'k5', phg: 'k5', bereicherung: 'k6', zession: 'k7', aufrechnung: 'k7', buergschaft: 'k7', anweisung: 'k7', eigentum: 'a-erwerb', ev: 'k8', pfand: 'a-pfand', grundbuch: 'k8', nachbar: 'k8', erbfolge: 'k10', testament: 'k10', pflichtteil: 'k10', erbschaft: 'k10' };
export const akAnchorFor = t => TOPIC_AK[t] || null;
export async function akView(el, anchor, doc = 'ak') {
  const VORB = doc === 'vorb', UEB = doc === 'ueb';
  const getDoc = () => VORB ? T.akVorb() : UEB ? T.akUeb() : T.akSkript();
  const NK = VORB ? 'akVorbNotes' : UEB ? 'akUebNotes' : 'akNotes';
  setTitle(VORB ? 'Riedler Vorbereitung' : UEB ? 'Übung WS 26/27' : 'Falllösungs-Skript');
  let ak = getDoc();
  if (!ak) { el.innerHTML = '<div class="card small muted">Lade …</div>'; await T.ensureTraining(); ak = getDoc(); }
  if (!ak) { el.innerHTML = '<div class="card">Das Skript konnte nicht geladen werden – bitte App neu laden.</div>'; return; }
  if (!document.getElementById('akFonts')) { const l = document.createElement('link'); l.id = 'akFonts'; l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?family=Patrick+Hand&family=Nunito:wght@400;700&display=swap'; document.head.appendChild(l); }
  el.innerHTML = `<div class="no-print ak-search">
      <input type="search" data-q placeholder="🔍 Im Skript suchen, z. B. Scheingeschäft" enterkeyhint="search" autocomplete="off">
      <span class="small muted" data-hits></span>
      <button class="btn ghost small" data-all title="alle Treffer als Liste">☰</button>
      <button class="btn ghost small" data-prev title="voriger Treffer">‹</button>
      <button class="btn ghost small" data-next title="nächster Treffer">›</button>
    </div>
    <div class="no-print ak-fab">
      <button class="btn secondary small" data-side title="Inhaltsverzeichnis ein- oder ausblenden">📑 Leiste ausblenden</button>
      <button class="btn secondary small" data-toc>📑 Inhalt</button>
      <button class="btn secondary small" data-mode>✏️ Kommentieren</button>
      <button class="btn secondary small" data-list>💬 Meine Kommentare (<span data-n>0</span>)</button>
      <button class="btn secondary small" data-print>🖨 PDF mit Kommentaren</button>
    </div>
    <div class="notice small no-print" data-hint hidden>Tippe auf einen Absatz, Listenpunkt oder eine Tabellenzeile, um dazu etwas zu schreiben. Du kannst vorher auch ein paar Wörter markieren – die werden dann gelb hervorgehoben.</div>
    <div class="ak-layout" data-no-rerender><div class="ak-host"></div><aside class="ak-side no-print"><div class="ak-side-h">💬 Meine Kommentare</div><div class="ak-side-in"></div></aside></div>`;
  const host = el.querySelector('.ak-host');
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `<style>${ak.css.replace(/@container \(max-width:900px\)/g, '@container (max-width:760px)')}
    a.norm{color:inherit;text-decoration:underline dotted;text-underline-offset:3px;cursor:pointer}
    a.rz{color:inherit;text-decoration:none;border-bottom:2px dotted #e58fb4;cursor:pointer;border-radius:3px}a.rz:hover{background:#fde3ef}a.rz::before{content:"📖";font-size:.75em;margin-right:1px}@media print{a.rz{border:0}a.rz::before{content:none}}
    .wrap{padding-left:16px;padding-right:16px}.headwrap{padding-left:16px;padding-right:16px}
    @container (min-width:761px){nav{top:110px;max-height:calc(100vh - 190px)}}@container (max-width:760px){nav{max-height:none!important;overflow:visible!important;height:auto!important}}
    .wrap.toc-off{grid-template-columns:minmax(0,1fr)!important}.wrap.toc-off>nav{display:none!important}
    .has-note{background-image:linear-gradient(90deg,rgba(251,226,120,.35),transparent 70%);border-radius:6px;box-shadow:inset 3px 0 #f0c64a}
    mark.note-hl{background:#ffe679;border-radius:3px;padding:0 2px}
    mark.srch{background:#cfe6ff;border-radius:3px;padding:0 1px;color:inherit}mark.srch.cur{background:#ff9fc8;box-shadow:0 0 0 2px #ff9fc8}
    .note-badge{display:inline-flex;align-items:center;gap:3px;margin-left:6px;border:1.5px solid #f0c64a;background:#fff6c9;border-radius:12px;padding:0 8px;font:600 13px/1.6 Nunito,system-ui,sans-serif;cursor:pointer;color:#5c4a12;vertical-align:middle}
    .note-print{display:none}
    .note-orphans{margin-top:40px;padding:14px;border:2px dashed #f0c64a;border-radius:16px}.note-orphans .note-print{border:1.5px solid #f0c64a;background:#fff8d6;border-radius:10px;padding:6px 10px;margin:8px 0;white-space:normal}
    .note-focus{outline:2.5px solid #f0c64a;outline-offset:3px;border-radius:6px}
    .commenting [data-bi]{cursor:copy}
    .commenting [data-bi]:hover{outline:2px dashed #e58fb4;outline-offset:2px;border-radius:6px}
    @media print{.note-badge{display:none}.has-note{box-shadow:none;background:none}
      .note-print{display:block;margin:6px 0 8px;padding:6px 10px;border:2px solid #f0c64a;background:#fff8d6;border-radius:10px;font-size:.95em;break-inside:avoid;-webkit-print-color-adjust:exact;print-color-adjust:exact}
      .note-print b{font-family:"Patrick Hand",cursive;font-weight:400}}
  </style>${ak.html}`;
  // §-Verweise anklickbar machen (öffnet den Gesetzestext wie überall in der App)
  const walker = document.createTreeWalker(root.querySelector('main') || root, NodeFilter.SHOW_TEXT);
  const nodes = []; while (walker.nextNode()) { const n = walker.currentNode; if (/§|Art\.?\s*\d/.test(n.nodeValue) && !n.parentElement.closest('a,code')) nodes.push(n); }
  for (const n of nodes) { const span = document.createElement('span'); span.innerHTML = enrich(esc(n.nodeValue)); n.replaceWith(span); }
  // Randzahlen (Rz) anklickbar: öffnet die Lehrbuchseite im Pop-up (Buch aus „ZR II“, „ErbR“ … davor, sonst aus Abschnitt/Kapitel)
  {
    const DEF = { k3: 'I', k4: 'II', k5: 'IV', k6: 'IV', k7: 'II', k8: 'V', k9: 'VI', k10: 'VII' };
    const RE = /((?:ZR\s+(VII|VI|V|IV|III|II|I)\b|ErbR)[^()\n]{0,25}?)?Rz\s+(\d{1,2}\/\d{1,3}(?:\s*(?:ff?\.?|bis|–|-|,|und)\s*\d{1,2}\/\d{1,3})*)/g;
    const mainEl = root.querySelector('main');
    if (mainEl) {
      let ch = null, last = null; const work = [];
      const tw = document.createTreeWalker(mainEl, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
      while (tw.nextNode()) {
        const n = tw.currentNode;
        if (n.nodeType === 1) { if (n.tagName === 'H2') { ch = n.id; last = null; } else if (n.tagName === 'H3') last = null; continue; }
        if (!/Rz\s/.test(n.nodeValue) || n.parentElement.closest('a,code,style')) continue;
        const parts = []; let pos = 0, m; RE.lastIndex = 0; const t = n.nodeValue;
        while ((m = RE.exec(t))) {
          const b = m[1] ? (m[1].startsWith('ErbR') ? 'VII' : m[2]) : (last || DEF[ch]);
          if (m[1]) last = b;
          const runStart = m.index + m[0].length - m[3].length;
          parts.push(esc(t.slice(pos, runStart)));
          parts.push(esc(m[3]).replace(/\d{1,2}\/\d{1,3}/g, rz => b && hasRz(b, rz) ? `<a class="rz" data-b="${b}" data-rz="${rz}" title="Im Lehrbuch öffnen">${rz}</a>` : rz));
          pos = m.index + m[0].length;
        }
        if (pos) { parts.push(esc(t.slice(pos))); work.push([n, parts.join('')]); }
      }
      for (const [n, h] of work) { const sp = document.createElement('span'); sp.innerHTML = h; n.replaceWith(sp); }
      root.addEventListener('click', e => { const a = e.target.closest && e.target.closest('a.rz'); if (!a || commenting) return; e.preventDefault(); e.stopPropagation(); openBook(a.dataset.b, a.dataset.rz); }, true);
    }
  }
  const go = id => { const t = root.getElementById(id); if (!t) return; const d = t.getBoundingClientRect().top - 120; window.scrollTo({ top: d + window.scrollY, behavior: Math.abs(d) > 4000 ? 'auto' : 'smooth' }); };
  const goEl = t => { if (t) window.scrollTo({ top: t.getBoundingClientRect().top + window.scrollY - 140, behavior: 'smooth' }); };

  // ---------- Kommentare ----------
  const main = root.querySelector('main') || root;
  const blocks = [...main.querySelectorAll('h2, h3, h4, p, li, td, .tag')];
  blocks.forEach((b, i) => { b.dataset.bi = i; });
  const KEYS = new Map(blocks.map(b => [b, b.textContent.replace(/\s+/g, ' ').trim()]));
  const keyOf = b => (KEYS.get(b) || '').slice(0, 90);
  const notes = () => (store.state.progress[NK] || []).filter(n => !n.deleted);
  // Kommentar-Stelle finden – auch nach einem Skript-Update (Text leicht geändert, Absätze verschoben)
  const words = t => new Set((t.toLowerCase().match(/[\wäöüß§]{3,}/g) || []));
  const sim = (a, b) => { const A = words(a), B = words(b); if (!A.size || !B.size) return 0; let i = 0; for (const w of A) if (B.has(w)) i++; return i / Math.min(A.size, B.size); };
  const placeCache = new Map();
  function findBlock(n) {
    const ck = n.id + '|' + n.key; if (placeCache.has(ck)) return placeCache.get(ck);
    let b = blocks.find(x => keyOf(x) === n.key);
    if (!b && n.key.length >= 30) b = blocks.find(x => keyOf(x).startsWith(n.key.slice(0, 40)));
    if (!b && n.quote && n.quote.length >= 12) { const c = blocks.filter(x => KEYS.get(x).includes(n.quote)); if (c.length) b = c.sort((x, y) => Math.abs(x.dataset.bi - n.idx) - Math.abs(y.dataset.bi - n.idx))[0]; }
    if (!b && n.quote && n.quote.length >= 12) { let best = 0; for (const x of blocks) { const v = sim(n.quote, KEYS.get(x)) - Math.abs(x.dataset.bi - n.idx) / 100000; if (v > best) { best = v; b = x; } } if (best < 0.85) b = null; }
    if (!b) { let best = 0; for (const x of blocks) { const v = sim(n.key, keyOf(x)) - Math.abs(x.dataset.bi - n.idx) / 100000; if (v > best) { best = v; b = x; } } if (best < 0.75) b = null; }
    b = b || null; placeCache.set(ck, b);
    // neue Stelle merken, damit es beim nächsten Update wieder passt
    if (b && (keyOf(b) !== n.key || +b.dataset.bi !== n.idx)) setTimeout(() => saveNote({ ...n, key: keyOf(b), idx: +b.dataset.bi, upd: n.upd }), 0);
    return b;
  }
  const saveNote = n => store.update(s => { s.progress[NK] ||= []; const i = s.progress[NK].findIndex(x => x.id === n.id); n.upd = Date.now(); if (i >= 0) s.progress[NK][i] = n; else s.progress[NK].push(n); });
  function decorate() {
    main.querySelectorAll('.note-badge, .note-print').forEach(x => x.remove());
    main.querySelectorAll('mark.note-hl').forEach(m => m.replaceWith(document.createTextNode(m.textContent)));
    main.querySelectorAll('.has-note').forEach(x => x.classList.remove('has-note'));
    const by = new Map();
    for (const n of notes()) { const b = findBlock(n); if (!b) continue; if (!by.has(b)) by.set(b, []); by.get(b).push(n); }
    for (const [b, ns] of by) {
      b.classList.add('has-note');
      for (const n of ns) if (n.quote) highlight(b, n.quote);
      const badge = document.createElement('button'); badge.className = 'note-badge'; badge.dataset.notes = ns.map(n => n.id).join(','); badge.textContent = '💬' + (ns.length > 1 ? ' ' + ns.length : ''); badge.title = 'Kommentar anzeigen';
      b.appendChild(badge);
      const pr = document.createElement('div'); pr.className = 'note-print';
      pr.innerHTML = ns.map(n => `<div><b>💬 Mein Kommentar${n.quote ? ` zu „${esc(n.quote.slice(0, 80))}“` : ''}:</b><br>${esc(n.text).replace(/\n/g, '<br>')}</div>`).join('<hr style="border:0;border-top:1px dashed #e0c25a;margin:6px 0">');
      if (b.tagName === 'TD' || b.tagName === 'LI') b.appendChild(pr); else b.after(pr);
    }
    el.querySelector('[data-n]').textContent = notes().length;
    main.querySelector('.note-orphans')?.remove();
    const orphans = notes().filter(n => !findBlock(n));
    if (orphans.length) { const o = document.createElement('div'); o.className = 'note-orphans'; o.innerHTML = `<h3>💬 Kommentare ohne Stelle</h3><p style="font-size:.9em">Diese Stellen gibt es in der neuen Skript-Fassung nicht mehr wörtlich. Der Kommentar bleibt erhalten.</p>` + orphans.map(n => `<div class="note-print note-orph" data-orph="${n.id}" style="display:block;cursor:pointer" title="Öffnen, neu zuordnen oder löschen"><div style="font-size:.85em;opacity:.7">früher bei: „${esc(n.quote || n.key)}“</div>${esc(n.text).replace(/\n/g, '<br>')}<div class="note-badge" style="margin:6px 0 0" data-orph="${n.id}">📍 öffnen / neu zuordnen</div></div>`).join(''); main.appendChild(o); }
    lastOrph = orphans;
    lastBy = by; el.querySelector('.ak-layout').classList.toggle('no-notes', !notes().length); layoutSide();
  }
  // Kommentarspalte rechts (nur auf breiten Bildschirmen sichtbar)
  let lastBy = new Map(), lastOrph = [], reattach = null;
  const side = el.querySelector('.ak-side-in');
  function layoutSide() {
    if (!side.offsetParent) { side.innerHTML = ''; return; }
    const anchor = n => blocks[Math.max(0, Math.min(blocks.length - 1, n.idx || 0))];
    const entries = [...lastBy, ...lastOrph.map(n => [anchor(n), [n], true])].sort((x, y) => +x[0].dataset.bi - +y[0].dataset.bi);
    side.innerHTML = entries.length ? entries.map(([b, ns, orph], i) => orph
      ? `<div class="ak-sn ak-orph-one" data-i="${i}"><div class="ak-orph-h">📍 Stelle nicht mehr gefunden – antippen</div><div class="tiny muted">früher: „${esc((ns[0].quote || ns[0].key).slice(0, 60))}…“</div><div class="ak-sn-t">${esc(ns[0].text)}</div></div>`
      : `<div class="ak-sn" data-i="${i}">${ns.map(n => `<div class="ak-sn-one">${n.quote ? `<div class="tiny muted">„${esc(n.quote.slice(0, 60))}${n.quote.length > 60 ? '…' : ''}“</div>` : ''}<div class="ak-sn-t">${esc(n.text)}</div></div>`).join('')}</div>`).join('')
      : '<div class="small muted" style="padding:8px">Noch keine Kommentare. Unten rechts auf „✏️ Kommentieren“ tippen und dann eine Stelle im Skript anklicken.</div>';
    const base = side.getBoundingClientRect().top;
    let minTop = 0;
    side.querySelectorAll('.ak-sn').forEach(c => {
      const [b, ns, orph] = entries[+c.dataset.i];
      const want = b.getBoundingClientRect().top - base;
      const top = Math.max(want, minTop);
      c.style.top = top + 'px';
      minTop = top + c.offsetHeight + 8;
      c.onclick = () => orph ? showOrphan(ns[0].id) : showNotes(ns.map(n => n.id), b);
      c.onmouseenter = () => b.classList.add('note-focus');
      c.onmouseleave = () => b.classList.remove('note-focus');
    });
    side.style.minHeight = minTop + 'px';
  }
  function showOrphan(id) {
    const n = notes().find(x => x.id === id); if (!n) return;
    openModal(`<div class="row between"><h3 style="margin:0">💬 Kommentar ohne Stelle</h3><button class="btn ghost" data-x>✕</button></div>
      <div class="small muted" style="margin:8px 0;border-left:3px solid #f0c64a;padding-left:8px">früher bei: „${esc(n.quote || n.key)}“</div>
      <div class="card" style="margin:10px 0;background:#fff8d6;border:1.5px solid #f0c64a;white-space:pre-wrap">${esc(n.text)}</div>
      <p class="small">Diese Stelle gibt es in der neuen Skript-Fassung nicht mehr wörtlich. Du kannst den Kommentar einer neuen Stelle zuordnen: auf „📍 neu zuordnen“ tippen und dann die passende Stelle im Skript antippen.</p>
      <div class="row between" style="flex-wrap:wrap;gap:8px"><button class="btn ghost small" data-del>🗑 löschen</button><button class="btn secondary small" data-edit>✏️ Text bearbeiten</button><button class="btn small" data-re>📍 neu zuordnen</button></div>`, c => {
      c.querySelector('[data-x]').onclick = closeModal;
      c.querySelector('[data-del]').onclick = () => { if (confirm('Kommentar löschen?')) { saveNote({ ...n, deleted: Date.now() }); closeModal(); decorate(); } };
      c.querySelector('[data-edit]').onclick = () => { closeModal(); openModal(`<div class="row between"><h3 style="margin:0">✏️ Kommentar bearbeiten</h3><button class="btn ghost" data-x>✕</button></div><textarea data-t rows="6" style="width:100%">${esc(n.text)}</textarea><div class="row" style="justify-content:flex-end;margin-top:10px"><button class="btn" data-save>Speichern</button></div>`, c2 => { c2.querySelector('[data-x]').onclick = closeModal; c2.querySelector('[data-save]').onclick = () => { const t = c2.querySelector('[data-t]').value.trim(); if (t) saveNote({ ...n, text: t }); closeModal(); decorate(); }; }); };
      c.querySelector('[data-re]').onclick = () => { closeModal(); reattach = n; setMode(true); const h = el.querySelector('[data-hint]'); h.hidden = false; h.textContent = '📍 Tippe jetzt die Stelle im Skript an, zu der dieser Kommentar gehören soll.'; };
    });
  }
  new ResizeObserver(() => layoutSide()).observe(host);
  function highlight(b, quote) {
    const w = document.createTreeWalker(b, NodeFilter.SHOW_TEXT);
    while (w.nextNode()) { const t = w.currentNode; const i = t.nodeValue.indexOf(quote); if (i < 0) continue; const r = document.createRange(); r.setStart(t, i); r.setEnd(t, i + quote.length); const m = document.createElement('mark'); m.className = 'note-hl'; try { r.surroundContents(m); } catch {} return; }
  }
  const selText = () => { const sel = root.getSelection ? root.getSelection() : document.getSelection(); return (sel?.toString() || '').replace(/\s+/g, ' ').trim(); };
  function editNote(b, n = null, quote = '') {
    const preview = keyOf(b).slice(0, 160);
    openModal(`<div class="row between"><h3 style="margin:0">💬 ${n ? 'Kommentar bearbeiten' : 'Kommentar schreiben'}</h3><button class="btn ghost" data-x>✕</button></div>
      <div class="small muted" style="margin:8px 0;border-left:3px solid #f0c64a;padding-left:8px">${esc((n?.quote || quote) ? '„' + (n?.quote || quote) + '“' : preview + (keyOf(b).length > 160 ? ' …' : ''))}</div>
      <textarea data-t rows="6" style="width:100%" placeholder="Deine Ergänzung, z. B. was Riedler in der Übung dazu gesagt hat …">${esc(n?.text || '')}</textarea>
      <div class="row between" style="margin-top:10px">${n ? '<button class="btn ghost small" data-del>🗑 löschen</button>' : '<span></span>'}<button class="btn" data-save>Speichern</button></div>`, c => {
      c.querySelector('[data-x]').onclick = closeModal;
      const ta = c.querySelector('[data-t]'); setTimeout(() => ta.focus(), 50);
      c.querySelector('[data-save]').onclick = () => {
        const text = ta.value.trim(); if (!text) { alert('Bitte etwas schreiben.'); return; }
        saveNote(n ? { ...n, text } : { id: 'n' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), key: keyOf(b), idx: +b.dataset.bi, quote: (quote || '').slice(0, 200), text, at: Date.now() });
        closeModal(); decorate();
      };
      const d = c.querySelector('[data-del]'); if (d) d.onclick = () => { if (confirm('Kommentar löschen?')) { saveNote({ ...n, deleted: Date.now() }); closeModal(); decorate(); } };
    });
  }
  function showNotes(ids, b) {
    const ns = notes().filter(n => ids.includes(n.id));
    openModal(`<div class="row between"><h3 style="margin:0">💬 Mein Kommentar</h3><button class="btn ghost" data-x>✕</button></div>
      ${ns.map(n => `<div class="card" style="margin:10px 0;background:#fff8d6;border:1.5px solid #f0c64a">${n.quote ? `<div class="tiny muted">zu „${esc(n.quote)}“</div>` : ''}<div style="white-space:pre-wrap;margin:4px 0">${esc(n.text)}</div><div class="row between"><span class="tiny muted">${new Date(n.upd || n.at).toLocaleString('de-AT', { dateStyle: 'short', timeStyle: 'short' })}</span><button class="btn ghost small" data-edit="${n.id}">✏️ bearbeiten</button></div></div>`).join('')}
      <button class="btn secondary small" data-more>+ weiteren Kommentar hier</button>`, c => {
      c.querySelector('[data-x]').onclick = closeModal;
      c.querySelectorAll('[data-edit]').forEach(x => x.onclick = () => { closeModal(); editNote(b, ns.find(n => n.id === x.dataset.edit)); });
      c.querySelector('[data-more]').onclick = () => { closeModal(); editNote(b); };
    });
  }
  let commenting = false;
  const setMode = on => { if (!on) { reattach = null; const h = el.querySelector('[data-hint]'); if (h) h.textContent = 'Tippe auf einen Absatz, Listenpunkt oder eine Tabellenzeile, um dazu etwas zu schreiben. Du kannst vorher auch ein paar Wörter markieren – die werden dann gelb hervorgehoben.'; } commenting = on; main.classList.toggle('commenting', on); el.querySelector('[data-mode]').textContent = on ? '✅ Fertig' : '✏️ Kommentieren'; el.querySelector('[data-hint]').hidden = !on; };
  el.querySelector('[data-mode]').onclick = () => setMode(!commenting);
  el.querySelector('[data-list]').onclick = () => {
    const ns = notes().map(n => ({ n, b: findBlock(n) })).sort((x, y) => (+(x.b?.dataset.bi) || 0) - (+(y.b?.dataset.bi) || 0));
    openModal(`<div class="row between"><h3 style="margin:0">💬 Meine Kommentare (${ns.length})</h3><button class="btn ghost" data-x>✕</button></div>
      ${ns.length ? `<ul class="list">${ns.map(({ n, b }) => `<li><a class="item" href="#" data-jump="${n.id}" style="display:block"><div class="tiny muted">${esc((n.quote ? '„' + n.quote + '“' : n.key).slice(0, 100))}</div><div class="small" style="white-space:pre-wrap">${esc(n.text.slice(0, 220))}${n.text.length > 220 ? ' …' : ''}</div>${b ? '' : '<div class="tiny" style="color:#b44">Stelle im Skript nicht mehr gefunden</div>'}</a></li>`).join('')}</ul>` : '<p class="small muted">Noch keine Kommentare. Tippe auf „✏️ Kommentieren“ und dann auf eine Stelle im Skript.</p>'}`, c => {
      c.querySelector('[data-x]').onclick = closeModal;
      c.querySelectorAll('[data-jump]').forEach(a => a.onclick = e => { e.preventDefault(); const n = notes().find(x => x.id === a.dataset.jump); closeModal(); const b = findBlock(n); if (b) goEl(b); else showOrphan(n.id); });
    });
  };
  decorate();

  // ---------- Unterpunkte im Inhaltsverzeichnis mitführen ----------
  {
    const nav = root.querySelector('nav'), subs = [...root.querySelectorAll('nav .subnav')];
    const H2 = [...main.querySelectorAll('h2[id]')], H3 = [...main.querySelectorAll('h3[id]')];
    let curK = '', curS = '', raf = 0, lock = 0;
    const setOpen = k => { curK = k; subs.forEach(d => d.classList.toggle('open', d.dataset.for === k)); nav?.querySelectorAll('.pill').forEach(p => p.classList.toggle('open', p.getAttribute('href') === '#' + k)); };
    nav?.addEventListener('click', e => {
      const p = e.target.closest('.pill.has-sub'); if (!p) return;
      const k = p.getAttribute('href').slice(1);
      if (getComputedStyle(nav).position !== 'sticky') { e.preventDefault(); e.stopPropagation(); setOpen(p.classList.contains('open') ? '' : k); return; }
      if (p.classList.contains('open') && curK === k) { e.preventDefault(); e.stopPropagation(); setOpen(''); lock = Date.now() + 1500; return; }
      setOpen(k); lock = Date.now() + 2500;
    }, true);
    const upd = () => {
      if (!document.body.contains(host)) { removeEventListener('scroll', onScroll); return; }
      let k = ''; for (const h of H2) { if (h.getBoundingClientRect().top < 170) k = h.id; else break; }
      let s3 = ''; for (const h of H3) { if (h.getBoundingClientRect().top < 190) s3 = h.id; else break; }
      if (k !== curK && Date.now() > lock && nav && getComputedStyle(nav).position === 'sticky') setOpen(k);
      if (s3 !== curS) { curS = s3; nav?.querySelectorAll('.subnav a').forEach(a => { const on = a.getAttribute('href') === '#' + s3; a.classList.toggle('on', on); if (on) { const r = a.getBoundingClientRect(), n = nav.getBoundingClientRect(); if (r.top < n.top || r.bottom > n.bottom) nav.scrollTop += r.top - n.top - n.height / 2; } }); }
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; upd(); }); };
    addEventListener('scroll', onScroll, { passive: true }); setTimeout(upd, 300);
    const tocBtn = el.querySelector('[data-toc]');
    const wrapEl = nav?.parentElement, sideBtn = el.querySelector('[data-side]');
    const tocOff = () => { try { return localStorage.getItem('akTocOff') === '1'; } catch { return false; } };
    const applySide = () => {
      if (!wrapEl) { sideBtn.hidden = true; return; }
      wrapEl.classList.toggle('toc-off', tocOff());
      sideBtn.textContent = tocOff() ? '📑 Leiste einblenden' : '📑 Leiste ausblenden';
    };
    const tocVis = () => { tocBtn.hidden = !nav || (!tocOff() && getComputedStyle(nav).position === 'sticky'); };
    sideBtn.onclick = () => { try { localStorage.setItem('akTocOff', tocOff() ? '0' : '1'); } catch {} applySide(); tocVis(); };
    applySide(); tocVis(); new ResizeObserver(tocVis).observe(host);
    tocBtn.onclick = () => {
      let h = '';
      for (const c of nav.children) {
        if (c.classList.contains('tl')) h += `<div class="tiny muted" style="text-transform:uppercase;margin:12px 0 4px">${esc(c.textContent)}</div>`;
        else if (c.classList.contains('pill')) h += `<a class="item" href="#" data-go="${c.getAttribute('href').slice(1)}" style="display:block;font-weight:700;border-radius:12px;padding:6px 10px;margin:4px 0;background:${c.getAttribute('href') === '#' + curK ? '#f8cfe0' : '#efe9fb'}">${esc(c.textContent)}</a>`;
        else if (c.classList.contains('subnav')) h += `<div style="margin-left:10px;border-left:2px dashed #e9a3c4;padding-left:8px">${[...c.children].map(x => x.tagName === 'A' ? `<a href="#" data-go="${x.getAttribute('href').slice(1)}" style="display:block;padding:3px 6px;color:inherit;text-decoration:none${x.getAttribute('href') === '#' + curS ? ';background:#f8cfe0;border-radius:8px;font-weight:700' : ''}">${esc(x.textContent)}</a>` : `<div class="tiny muted" style="margin:6px 0 2px">${esc(x.textContent)}</div>`).join('')}</div>`;
      }
      openModal(`<div class="row between"><h3 style="margin:0">📑 Inhalt</h3><button class="btn ghost" data-x>✕</button></div>${h}`, c => {
        c.querySelector('[data-x]').onclick = closeModal;
        c.querySelectorAll('[data-go]').forEach(a => a.onclick = e => { e.preventDefault(); closeModal(); go(a.dataset.go); });
        const cur = c.querySelector('a[style*="f8cfe0"]'); if (cur) setTimeout(() => cur.scrollIntoView({ block: 'center' }), 50);
      });
    };
  }

  // ---------- Suche im Skript ----------
  const qIn = el.querySelector('[data-q]'), hitsEl = el.querySelector('[data-hits]');
  let marks = [], cur = -1, qTimer;
  const fold = t => t.replace(/\u00a0/g, ' ').toLowerCase().replace(/ß/g, 's').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  function clearSearch() {
    const parents = new Set();
    main.querySelectorAll('mark.srch').forEach(m => { parents.add(m.parentNode); m.replaceWith(document.createTextNode(m.textContent)); });
    parents.forEach(p => p.normalize());
    marks = []; cur = -1; hitsEl.textContent = '';
  }
  function runSearch(q) {
    clearSearch();
    q = q.trim(); if (q.length < 2) return;
    const fq = fold(q);
    const w = document.createTreeWalker(main, NodeFilter.SHOW_TEXT, { acceptNode: n => n.parentElement.closest('.note-print,.note-badge,.note-orphans,style') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
    const nodes = []; while (w.nextNode()) nodes.push(w.currentNode);
    for (const n of nodes) {
      // NFD-Faltung ändert die Länge nur bei Umlauten etc. – daher Zeichen für Zeichen falten
      const orig = n.nodeValue; const chars = [...orig].map(c => fold(c)); const folded = chars.join('');
      if (!folded.includes(fq)) continue;
      const map = []; chars.forEach((c, i) => { for (let k = 0; k < c.length; k++) map.push(i); }); map.push(orig.length);
      const frag = document.createDocumentFragment(); let last = 0, from = 0, i;
      while ((i = folded.indexOf(fq, from)) >= 0 && marks.length < 800) {
        const a = map[i], b = map[i + fq.length] ?? orig.length;
        frag.append(orig.slice(last, a)); const m = document.createElement('mark'); m.className = 'srch'; m.textContent = orig.slice(a, b); frag.append(m); marks.push(m);
        last = b; from = i + fq.length;
      }
      frag.append(orig.slice(last)); n.replaceWith(frag);
    }
    if (!marks.length) { hitsEl.textContent = 'keine Treffer'; return; }
    show(0);
  }
  const HEADS = [...main.querySelectorAll('h2, h3')];
  const secOf = m => { let t = ''; for (const h of HEADS) { if (h === m || h.contains(m) || (h.compareDocumentPosition(m) & Node.DOCUMENT_POSITION_FOLLOWING)) t = h.textContent; else break; } return t.replace(/\s+/g, ' ').trim(); };
  function hitList() {
    if (!marks.length) return;
    const groups = []; marks.forEach((m, i) => { const t = secOf(m); const g = groups[groups.length - 1]; if (g && g.t === t) g.n.push(i); else groups.push({ t, n: [i] }); });
    openModal(`<div class="row between"><h3 style="margin:0">🔍 „${esc(qIn.value.trim())}“ – ${marks.length} Treffer</h3><button class="btn ghost" data-x>✕</button></div>
      <ul class="list">${groups.map(g => `<li><a class="item" href="#" data-i="${g.n[0]}" style="display:block"><b>${esc(g.t || 'Anfang')}</b> <span class="tiny muted">(${g.n.length})</span><div class="tiny muted">${esc((marks[g.n[0]].closest('[data-bi]') || marks[g.n[0]].parentElement).textContent.replace(/\s+/g, ' ').trim().slice(0, 120))} …</div></a></li>`).join('')}</ul>`, c => {
      c.querySelector('[data-x]').onclick = closeModal;
      c.querySelectorAll('[data-i]').forEach(x => x.onclick = e => { e.preventDefault(); closeModal(); show(+x.dataset.i); });
    });
  }
  hitsEl.style.cursor = 'pointer'; hitsEl.title = 'Trefferliste anzeigen'; hitsEl.onclick = hitList;
  function show(i) {
    if (!marks.length) return;
    marks[cur]?.classList.remove('cur');
    cur = (i + marks.length) % marks.length; const m = marks[cur]; m.classList.add('cur');
    const title = secOf(m);
    hitsEl.textContent = `${cur + 1} / ${marks.length}${marks.length >= 800 ? '+' : ''}${title ? ' · ' + title.slice(0, 40) : ''}`;
    const d = m.getBoundingClientRect().top - window.innerHeight / 3;
    window.scrollTo({ top: d + window.scrollY, behavior: Math.abs(d) > 4000 ? 'auto' : 'smooth' });
  }
  qIn.addEventListener('input', () => { clearTimeout(qTimer); qTimer = setTimeout(() => runSearch(qIn.value), 300); });
  qIn.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); if (!marks.length) runSearch(qIn.value); else show(cur + (e.shiftKey ? -1 : 1)); } if (e.key === 'Escape') { qIn.value = ''; clearSearch(); } });
  el.querySelector('[data-next]').onclick = () => show(cur + 1);
  el.querySelector('[data-all]').onclick = () => { if (!marks.length) runSearch(qIn.value); hitList(); };
  el.querySelector('[data-prev]').onclick = () => show(cur - 1);

  root.addEventListener('click', async e => {
    const orph = e.target.closest('[data-orph]');
    if (orph) { e.preventDefault(); e.stopPropagation(); showOrphan(orph.dataset.orph); return; }
    if (reattach && commenting) {
      const b = e.target.closest('[data-bi]');
      if (b && main.contains(b) && !b.closest('.note-orphans')) {
        e.preventDefault(); e.stopPropagation();
        const q = reattach.quote && KEYS.get(b).includes(reattach.quote) ? reattach.quote : '';
        saveNote({ ...reattach, key: keyOf(b), idx: +b.dataset.bi, quote: q });
        reattach = null; placeCache.clear(); setMode(false); decorate(); goEl(b); return;
      }
    }
    const badge = e.target.closest('.note-badge');
    if (badge) { e.preventDefault(); e.stopPropagation(); showNotes(badge.dataset.notes.split(','), badge.closest('[data-bi]')); return; }
    const a = e.target.closest('a');
    if (a) {
      const h = a.getAttribute('href') || '';
      if (h.startsWith('#') && !h.startsWith('#/')) {
        e.preventDefault();
        if (a.classList.contains('lk')) backBtn(window.scrollY);
        go(h.slice(1)); return;
      }
      if (a.classList.contains('norm') && a.dataset.para && !commenting) {
        e.preventDefault();
        const { openLaw } = await import('./law.js');
        openLaw({ para: a.dataset.para, law: a.dataset.law, kind: a.dataset.kind || 'para', context: (a.closest('li,p,td') || a.parentElement).textContent, subId: T.trainSub()?.id, href: a.href });
        return;
      }
    }
    if (commenting) {
      const b = e.target.closest('[data-bi]');
      if (b && main.contains(b)) { e.preventDefault(); const q = selText(); editNote(b, null, q && keyOf(b).includes(q.slice(0, 20)) ? q : ''); }
    }
  });
  // „Zurück zur Landkarte“ nach einem Sprung aus der Anspruchs-Landkarte
  function backBtn(y) {
    let b = el.querySelector('[data-back]');
    if (!b) { b = document.createElement('button'); b.className = 'btn small'; b.dataset.back = ''; el.querySelector('.ak-fab').prepend(b); }
    b.textContent = '↩ zurück zur Landkarte';
    b.onclick = () => { window.scrollTo({ top: y, behavior: 'auto' }); b.remove(); };
  }
  el.querySelector('[data-print]').onclick = () => {
    setMode(false); clearSearch(); decorate();
    // Eigenes Druckfenster: Links aus dem Shadow-DOM werden sonst im PDF nicht klickbar
    const box = document.createElement('div');
    [...root.childNodes].forEach(n => box.appendChild(n.cloneNode(true)));
    box.querySelectorAll('.note-badge,.toc-btn,.toc-ov,script').forEach(x => x.remove());
    box.querySelectorAll('.toc-off').forEach(x => x.classList.remove('toc-off'));
    box.querySelectorAll('[data-bi]').forEach(x => x.removeAttribute('data-bi'));
    const w = window.open('', '_blank');
    if (!w) { window.print(); return; }
    w.document.open();
    w.document.write(`<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Falllösungs-Skript Bürgerliches Recht</title>
      <style>.pbar{position:sticky;top:0;z-index:9;display:flex;gap:10px;align-items:center;justify-content:center;padding:10px;background:#fff3f8;border-bottom:2px solid #e9a3c4;font:600 15px Nunito,system-ui,sans-serif}.pbar button{border:2px solid #e9a3c4;background:#fff;border-radius:999px;padding:8px 16px;font:inherit;cursor:pointer}@media print{.pbar{display:none}}</style></head>
      <body><div class="pbar">🖨 <button onclick="print()">Drucken / als PDF speichern</button><button onclick="close()">Schließen</button></div>${box.innerHTML}</body></html>`);
    w.document.close();
    const go = () => setTimeout(() => { try { w.focus(); w.print(); } catch (e) {} }, 400);
    (w.document.fonts && w.document.fonts.ready) ? w.document.fonts.ready.then(go) : go();
  };
  if (anchor) setTimeout(() => go(anchor), 100);
}
