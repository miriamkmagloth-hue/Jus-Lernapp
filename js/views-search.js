// Volltextsuche in allen Büchern – kostenlos, läuft nur auf dem Gerät
import { store, bookRole } from './store.js';
import { esc, busy } from './ui.js';
import { setTitle } from './app.js';

const state = {};
// einige Fachbegriffe haben im Buch einen anderen Kapitelnamen
const SYN = { aufrechnung: ['kompensation'], kompensation: ['aufrechnung'], abtretung: ['zession'], zession: ['abtretung'], wandlung: ['vertragsauflosung', 'auflosung des vertrages'], schadensersatz: ['schadenersatz'], hypothek: ['pfandrecht'], 'laesio enormis': ['verkurzung uber die halfte'], 'verkurzung uber die halfte': ['laesio enormis'], erlass: ['verzicht'], zuruckbehaltungsrecht: ['zuruckbehaltung'] };           // pro Fach: { q, scope, results }
const textCache = new Map(); // fileId -> normalisierte Seiten

// gleich lange Normalform: klein, Umlaute/Akzente → Grundbuchstabe, ß → s, Bindestriche wie Leerzeichen (Zug-um-Zug = Zug um Zug)
const norm = s => s.normalize('NFC').toLowerCase().replace(/ß/g, 's').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[-\u2010\u2011\u2013]/g, ' ');
// Text für die Suche aufbereiten: Silbentrennung am Zeilenende entfernen, Leerraum vereinheitlichen
const clean = s => String(s || '').replace(/(\w)-\s*\n\s*(\w)/g, '$1$2').replace(/\s+/g, ' ');

async function pagesOf(sub, b) {
  if (textCache.has(b.fileId)) return textCache.get(b.fileId);
  const { getFileText } = await import('./processing.js');
  const t = await getFileText(sub, b.fileId);
  const chs = (b.chapters || []).filter(c => c.startPage);
  const from = chs.length ? Math.min(...chs.map(c => c.startPage)) : 1, to = chs.length ? Math.max(...chs.map(c => c.endPage || c.startPage)) : 1e9;
  const pages = t.pages
    .filter(p => p.n >= from && p.n <= to && ((p.text || '').match(/(?:\.\s?){6,}/g) || []).length < 6) // ohne Inhaltsverzeichnis, Vorwort, Stichwortverzeichnis
    .map(p => {
      const text = clean(p.text).normalize('NFC');
      // überschriftartige Zeilen (kurz, nummeriert oder ohne Satzende) für die Relevanz
      const heads = String(p.text || '').replace(/(\w)-\s*\n\s*(\w)/g, '$1$2').split('\n').map(l => l.trim()).filter(l => l.length >= 3 && l.length <= 90 && (/^([IVX]+\.|[A-H]\.|\d+(\.\d+)*\.?|[a-z]\)|§)\s/.test(l) || (!/[.,;:]$/.test(l) && l.split(/\s+/).length <= 9 && /^[A-ZÄÖÜ§]/.test(l)))).map(l => norm(l.normalize('NFC')));
      return { n: p.n, label: p.label, text, low: norm(text), heads };
    });
  textCache.set(b.fileId, pages);
  return pages;
}

const shortTitle = t => { const m = String(t).match(/Zivilrecht\s+([IVX]+)/i); return m ? 'ZR ' + m[1] : t.length > 30 ? t.slice(0, 28) + '…' : t; };
const roman = t => { const m = String(t).match(/Zivilrecht\s+([IVX]+)\b/); if (!m) return 99; const v = { I: 1, V: 5, X: 10 }; let n = 0; for (let i = 0; i < m[1].length; i++) { const a = v[m[1][i]], c = v[m[1][i + 1]] || 0; n += a < c ? -a : a; } return n; };
const searchBooks = sub => {
  const list = sub.books.filter(b => b.chapters?.length && bookRole(b) !== 'aus');
  const key = b => norm(b.title || '').replace(/\s+/g, ' ').trim();
  const has = b => b.chapters.some(c => c.summary);
  // gleiche Bücher (alte Auflage) nur einmal – die aufbereitete Fassung gewinnt
  return list.filter(b => has(b) || !list.some(o => o !== b && key(o) === key(b) && has(o))).sort((a, b) => roman(a.title) - roman(b.title));
};

export function searchView(el, subId) {
  const sub = store.subject(subId);
  if (!sub) { el.innerHTML = '<div class="card">Fach nicht gefunden.</div>'; return; }
  setTitle('Suche in allen Büchern');
  const st = state[subId] ||= { q: '', scope: '', results: null };
  const books = searchBooks(sub);
  el.innerHTML = `<div class="card"><div class="item-title">🔍 Suche in allen Büchern</div>
      <div class="small muted">Durchsucht den vollständigen Text deiner Lehrbücher – kostenlos, direkt auf dem Gerät. Mehrere Wörter = alle müssen auf derselben Seite vorkommen. Mit „Anführungszeichen“ suchst du eine genaue Wortfolge.</div>
      <form data-form class="row" style="margin-top:10px;gap:6px;flex-wrap:nowrap"><input type="search" data-q placeholder="z. B. Sicherungszession, „Zug um Zug“, Transmission …" value="${esc(st.q)}" style="flex:1" autofocus><button class="btn">Suchen</button></form>
      <div class="row small" style="margin-top:8px;gap:6px"><span class="muted">In:</span><select data-scope><option value="">allen Büchern</option>${books.map(b => `<option value="${b.fileId}" ${st.scope === b.fileId ? 'selected' : ''}>${esc(shortTitle(b.title))}</option>`).join('')}</select></div></div>
    <div data-res data-no-rerender></div>`;
  const res = el.querySelector('[data-res]');
  const run = async () => {
    const raw = st.q.trim();
    if (raw.length < 2) { res.innerHTML = ''; return; }
    // Begriffe: „…“ / "…" als Wortfolge, sonst einzelne Wörter
    const terms = [];
    raw.replace(/[„"“]([^"“”]+)["”“]|(\S+)/g, (_, ph, w) => { const t = norm((ph || w).trim()); if (t.length >= 2) terms.push(t); return ''; });
    if (!terms.length) return;
    res.innerHTML = busy('Durchsuche die Bücher …');
    const syn = terms.flatMap(t => SYN[t] || []);
    const groups = [], all = [], chapters = [];
    let total = 0;
    for (const b of books.filter(x => !st.scope || x.fileId === st.scope)) {
      let pages;
      try { pages = await pagesOf(sub, b); } catch (e) { groups.push({ b, err: e.message }); continue; }
      const hits = [];
      for (const p of pages) {
        if (!terms.every(t => p.low.includes(t))) continue;
        const count = terms.reduce((a, t) => a + p.low.split(t).length - 1, 0);
        const headHits = p.heads.filter(h => terms.some(t => h.includes(t))).length;
        hits.push({ b, p, count, headHits, ch: b.chapters.find(c => p.n >= (c.startPage || 0) && p.n <= (c.endPage || 0)) });
      }
      // Kapitel bewerten: Titel, Zusammenfassung, Überschriften, Dichte der Treffer
      for (const c of b.chapters) {
        const ch = hits.filter(h => h.ch === c);
        const tl = norm(c.title || '');
        const titleHit = terms.every(t => tl.includes(t)) || syn.some(t => tl.includes(t));
        if (!ch.length && !titleHit) continue;
        const sumTxt = norm(JSON.stringify([c.summary?.themen?.map(x => x.titel), c.summary?.definitionen?.map(x => x.begriff), c.skript?.anspruchsgrundlagen?.map(x => x.wofuer)] || ''));
        const sumHit = terms.every(t => sumTxt.includes(t));
        const len = Math.max(1, (c.endPage || c.startPage) - c.startPage + 1);
        const occ = ch.reduce((a, h) => a + h.count, 0), heads = ch.reduce((a, h) => a + h.headHits, 0);
        const score = (titleHit ? 60 : 0) + (sumHit ? 12 : 0) + heads * 5 + Math.min(occ, 80) * 0.6 + (ch.length / len) * 35;
        chapters.push({ b, c, score, occ, pagesWith: ch.length, firstHead: ch.find(h => h.headHits)?.p || ch[0]?.p || null, titleHit });
      }
      total += hits.length;
      all.push(...hits);
      if (hits.length) groups.push({ b, hits });
    }
    if (!total && !chapters.length) { res.innerHTML = `<div class="card small">Nichts gefunden für „${esc(raw)}“. Tipp: Wortstamm verwenden (z. B. „Zession“ statt „Zessionen“).</div>` + groups.filter(g => g.err).map(g => `<div class="notice err small">${esc(shortTitle(g.b.title))}: ${esc(g.err)}</div>`).join(''); return; }
    chapters.sort((x, y) => y.score - x.score);
    const top = chapters.filter((c, i) => i < 5 && c.score >= chapters[0].score * 0.3);
    const rank = new Map(top.map((c, i) => [c.c, (top.length - i) / top.length]));
    for (const h of all) h.score = h.count * 2 + h.headHits * 8 + (rank.get(h.ch) || 0) * 40 + (h.p.low.includes(terms[0] + ' ist') || h.p.low.includes('versteht man') ? 2 : 0);
    const snippet = (p, max = 2) => {
      const out = [];
      let from = 0;
      while (out.length < max) {
        let i = -1, len = 0;
        for (const t of terms) { const j = p.low.indexOf(t, from); if (j >= 0 && (i < 0 || j < i)) { i = j; len = t.length; } }
        if (i < 0) break;
        const a = Math.max(0, i - 90), z = Math.min(p.text.length, i + len + 110);
        out.push((a > 0 ? '… ' : '') + mark(p.text.slice(a, z), p.low.slice(a, z)) + (z < p.text.length ? ' …' : ''));
        from = z;
      }
      return out.join('<br>');
    };
    const mark = (txt, low) => {
      const marks = new Array(txt.length).fill(false);
      for (const t of terms) { let k = low.indexOf(t); while (k >= 0) { for (let x = k; x < k + t.length && x < marks.length; x++) marks[x] = true; k = low.indexOf(t, k + t.length); } }
      let h = '', on = false;
      for (let x = 0; x < txt.length; x++) { if (marks[x] !== on) { h += marks[x] ? '<mark>' : '</mark>'; on = marks[x]; } h += esc(txt[x]); }
      return h + (on ? '</mark>' : '');
    };
    const hitHtml = (h, withBook) => `<li><a class="item search-hit" href="#" data-file="${h.b.fileId}" data-page="${esc(String(h.p.label))}" style="display:block">
          <div class="row between"><span class="cite">[S. ${esc(String(h.p.label))}]</span><span class="tiny muted" style="flex:1;margin-left:8px">${withBook ? `<strong>${esc(shortTitle(h.b.title))}</strong> · ` : ''}${h.ch ? esc(h.ch.title) : ''}</span>${h.count > 1 ? `<span class="tiny muted">${h.count}×</span>` : ''}</div>
          <div class="small" style="margin-top:4px">${snippet(h.p)}</div></a></li>`;
    const topHtml = top.length ? `<div class="card pastel-card pc-2"><h3 style="margin-top:0">📌 Hier wird „${esc(raw)}“ hauptsächlich behandelt</h3>${top.map((t, i) => `<div class="search-top${i ? '' : ' first'}">
        <div><strong>${esc(t.c.title)}</strong></div>
        <div class="tiny muted">${esc(shortTitle(t.b.title))} · S. ${esc(String(t.c.startLabel || ''))}–${esc(String(t.c.endLabel || ''))}${t.occ ? ` · ${t.occ} Treffer auf ${t.pagesWith} Seite${t.pagesWith === 1 ? '' : 'n'}` : ''}</div>
        <div class="row" style="gap:6px;margin-top:6px">${t.firstHead ? `<a class="btn small search-hit" href="#" data-file="${t.b.fileId}" data-page="${esc(String(t.firstHead.label))}">📖 Im Buch öffnen (S. ${esc(String(t.firstHead.label))})</a>` : ''}${t.c.summary ? `<a class="btn secondary small" href="#/fach/${subId}/kapitel/${t.c.id}">Zusammenfassung</a>` : ''}</div></div>`).join('')}</div>` : '';
    const byRel = all.slice().sort((x, y) => y.score - x.score);
    const listHtml = st.sort === 'buch'
      ? groups.map(g => g.err ? `<div class="notice err small">${esc(shortTitle(g.b.title))}: ${esc(g.err)}</div>` : `<details class="card search-book" ${groups.length <= 2 || g.hits.length <= 6 ? 'open' : ''}><summary><strong>${esc(g.b.title)}</strong> <span class="pill">${g.hits.length}</span></summary><ul class="list">${g.hits.slice(0, 150).map(h => hitHtml(h, false)).join('')}${g.hits.length > 150 ? `<li class="tiny muted">… und ${g.hits.length - 150} weitere Seiten – such genauer.</li>` : ''}</ul></details>`).join('')
      : `<div class="card"><ul class="list">${byRel.slice(0, 60).map(h => hitHtml(h, true)).join('')}</ul>${byRel.length > 60 ? `<div class="tiny muted" style="margin-top:6px">Die 60 wichtigsten von ${byRel.length} Seiten – für alle Treffer „nach Buch“ wählen.</div>` : ''}</div>`;
    res.innerHTML = topHtml + `<div class="row between" style="margin:10px 2px 6px"><span class="tiny muted">${total} Seite${total === 1 ? '' : 'n'} in ${groups.filter(g => g.hits).length} Büchern</span>
        <span class="row small" style="gap:4px"><span class="muted">Sortieren:</span><button class="btn ${st.sort === 'buch' ? 'ghost' : ''} small" data-sort="rel">nach Relevanz</button><button class="btn ${st.sort === 'buch' ? '' : 'ghost'} small" data-sort="buch">nach Buch</button></span></div>` + listHtml;
    res.querySelectorAll('[data-sort]').forEach(x => x.onclick = () => { st.sort = x.dataset.sort; run(); });
  };
  el.querySelector('[data-form]').onsubmit = e => { e.preventDefault(); st.q = el.querySelector('[data-q]').value; run(); };
  el.querySelector('[data-scope]').onchange = e => { st.scope = e.target.value; run(); };
  res.onclick = async e => {
    const a = e.target.closest('.search-hit'); if (!a) return;
    e.preventDefault(); e.stopPropagation();
    const { openPages } = await import('./law.js');
    openPages({ subId, fileId: a.dataset.file, ref: `[S. ${a.dataset.page}]` });
  };
  if (st.q) run();
}
