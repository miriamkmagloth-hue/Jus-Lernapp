// Lehrbuch-Ansicht: Randzahl anklicken → passende Seite des Lehrbuchs im Pop-up, mit Blättern.
// Die PDFs kommen aus dem eigenen Google Drive (eigene Anmeldung) und werden nur am Gerät gespeichert.
import { openModal, closeModal, esc } from './ui.js';
import { BOOKS } from './rzbooks.js';
import { kvGet, kvSet } from './store.js';
import * as drive from './drive.js';
import { loadPdfDoc } from './extract.js';

const docs = new Map();

export function pageFor(b, rz) {
  const bk = BOOKS[b]; if (!bk) return null;
  if (bk.p[rz]) return bk.p[rz];
  const [k, n] = rz.split('/').map(Number);
  let best = null, bn = Infinity;
  for (const [key, pg] of Object.entries(bk.p)) {
    const [kk, nn] = key.split('/').map(Number);
    if (kk === k && nn > n && nn < bn) { bn = nn; best = pg; }
  }
  return best;
}
export const hasRz = (b, rz) => !!pageFor(b, rz);

async function getDoc(b, status) {
  const bk = BOOKS[b];
  if (docs.has(bk.id)) return docs.get(bk.id);
  let buf = null;
  try { buf = await kvGet('pdf:' + bk.id); } catch {}
  if (!buf) {
    status('Lehrbuch wird aus deinem Google Drive geladen … (nur beim ersten Mal)');
    const r = await drive.downloadFile({ id: bk.id, mimeType: 'application/pdf', name: bk.name });
    buf = r.buffer;
    try { await kvSet('pdf:' + bk.id, buf); } catch (e) { console.warn(e); }
  }
  status('Seite wird geöffnet …');
  const doc = await loadPdfDoc(buf);
  docs.set(bk.id, doc);
  return doc;
}

export async function openBook(b, rz) {
  const bk = BOOKS[b]; if (!bk) return;
  const start = pageFor(b, rz) || 1;
  const card = openModal(`
    <div class="bv-head">
      <div class="bv-t"><b>${esc(bk.name)}</b><span data-info>Rz ${esc(rz)}</span></div>
      <div class="bv-btns">
        <button class="btn secondary small" data-prev title="vorige Seite">‹</button>
        <input data-pg type="number" min="1" inputmode="numeric" aria-label="Seite">
        <span data-of></span>
        <button class="btn secondary small" data-next title="nächste Seite">›</button>
        <button class="btn secondary small" data-zo title="kleiner">−</button>
        <button class="btn secondary small" data-zi title="größer">+</button>
        <button class="btn secondary small" data-rzback title="zurück zur Randzahl">↺ Rz</button>
        <button class="btn small" data-x title="schließen">✕</button>
      </div>
    </div>
    <div class="bv-body" data-body><div class="bv-msg" data-msg>Lehrbuch wird geöffnet …</div><div class="bv-pg" data-wrap><canvas></canvas><div class="bv-hl" hidden></div></div></div>`);
  card.classList.add('book-full', 'bv');
  const $ = s => card.querySelector(s);
  const body = $('[data-body]'), canvas = $('canvas'), hl = $('.bv-hl'), msg = $('[data-msg]');
  let doc = null, page = start, zoom = 1, busy = false, queued = null, alive = true;
  const status = t => { msg.hidden = !t; msg.innerHTML = t || ''; };
  const close = () => { alive = false; document.removeEventListener('keydown', onKey); closeModal(); };
  $('[data-x]').onclick = close;

  async function render(n, scrollToRz) {
    if (!doc) return;
    n = Math.max(1, Math.min(doc.numPages, n));
    if (busy) { queued = [n, scrollToRz]; return; }
    busy = true; page = n;
    $('[data-pg]').value = n; $('[data-of]').textContent = '/ ' + doc.numPages;
    try {
      const p = await doc.getPage(n);
      const base = p.getViewport({ scale: 1 });
      const w = Math.min(body.clientWidth - 16, 1100) * zoom;
      const scale = w / base.width, dpr = window.devicePixelRatio || 1;
      const vp = p.getViewport({ scale: scale * dpr });
      canvas.width = vp.width; canvas.height = vp.height;
      canvas.style.width = (vp.width / dpr) + 'px'; canvas.style.height = (vp.height / dpr) + 'px';
      await p.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise;
      hl.hidden = true;
      if (scrollToRz) {
        const tc = await p.getTextContent();
        const it = tc.items.find(i => (i.str || '').trim() === rz);
        if (it) {
          const v1 = p.getViewport({ scale });
          const [x, y] = v1.convertToViewportPoint(it.transform[4], it.transform[5]);
          const h = (it.height || 10) * scale;
          Object.assign(hl.style, { left: (x - 6) + 'px', top: (y - h - 4) + 'px', width: ((it.width || 30) * scale + 12) + 'px', height: (h + 8) + 'px' });
          hl.hidden = false;
          body.scrollTop = Math.max(0, y - h - 90);
        } else body.scrollTop = 0;
      } else body.scrollTop = 0;
    } finally {
      busy = false;
      if (queued && alive) { const q = queued; queued = null; render(...q); }
    }
  }
  $('[data-prev]').onclick = () => render(page - 1);
  $('[data-next]').onclick = () => render(page + 1);
  $('[data-zi]').onclick = () => { zoom = Math.min(3, zoom * 1.25); render(page); };
  $('[data-zo]').onclick = () => { zoom = Math.max(0.5, zoom / 1.25); render(page); };
  $('[data-rzback]').onclick = () => render(start, true);
  $('[data-pg]').onchange = e => render(parseInt(e.target.value, 10) || 1);
  const onKey = e => {
    if (e.target.matches && e.target.matches('input')) return;
    if (e.key === 'ArrowRight' || e.key === 'PageDown') render(page + 1);
    else if (e.key === 'ArrowLeft' || e.key === 'PageUp') render(page - 1);
    else if (e.key === 'Escape') close();
  };
  document.addEventListener('keydown', onKey);
  let tx = null, ty = null;
  body.addEventListener('touchstart', e => { if (e.touches.length === 1) { tx = e.touches[0].clientX; ty = e.touches[0].clientY; } else tx = null; }, { passive: true });
  body.addEventListener('touchend', e => {
    if (tx == null || zoom > 1) return;
    const dx = e.changedTouches[0].clientX - tx, dy = e.changedTouches[0].clientY - ty; tx = null;
    if (Math.abs(dx) > 70 && Math.abs(dx) > 2 * Math.abs(dy)) render(page + (dx < 0 ? 1 : -1));
  }, { passive: true });

  async function load() {
    try {
      doc = await getDoc(b, status);
      if (!alive) return;
      status('');
      await render(start, true);
    } catch (e) {
      console.warn(e);
      status(`Das Lehrbuch konnte nicht geladen werden. Bist du mit Google angemeldet?<br><small>${esc(e.message || String(e))}</small><br><button class="btn small" data-login>Mit Google anmelden</button>`);
      const btn = card.querySelector('[data-login]');
      if (btn) btn.onclick = async () => { try { await drive.signIn(); status('Lehrbuch wird geöffnet …'); load(); } catch (er) { status('Anmeldung fehlgeschlagen: ' + esc(er.message || String(er))); } };
    }
  }
  load();
}
