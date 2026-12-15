// Fallprüfungs-Training: Karten, Wiederholungen (Spaced Repetition), Wissensstand pro Thema
import { store, uid } from './store.js';

const DAY = 86400000;
export const trainSub = () => store.state.subjects.find(s => s.training) || null;
export const training = () => trainSub()?.training || null;
const P = () => store.state.progress;

export function fk() { return P().fk || {}; }
export function userCards() { return P().fkUser || []; }      // Fehlerkartei + eigene Karten
export function focus() { return P().fkFocus || []; }
export function setFocus(ids) { store.update(s => { s.progress.fkFocus = ids; }); }

export function allCards() {
  const t = training();
  return [...(t?.cards || []), ...userCards().filter(c => !c.deleted)];
}
export const topicById = id => training()?.topics.find(t => t.id === id);

// Abrufwahrscheinlichkeit: 90 % genau am Fälligkeitstag
function recall(st, now = Date.now()) {
  if (!st?.last) return 0;
  const ivl = Math.max(st.ivl || 0.02, 0.02);
  return Math.exp(Math.log(0.9) * ((now - st.last) / DAY) / ivl);
}
// Wissen pro Karte: wie sicher abrufbar × wie gefestigt (langes Intervall = gefestigt)
export function cardKnow(st, now) {
  if (!st?.last) return 0;
  return recall(st, now) * Math.min(1, 0.35 + (st.ivl || 0) / 25);
}
export function topicStats(topicId, now = Date.now()) {
  const cs = allCards().filter(c => c.t === topicId && c.typ !== 'fehler');
  const f = fk();
  const seen = cs.filter(c => f[c.id]?.last);
  const know = cs.length ? cs.reduce((a, c) => a + cardKnow(f[c.id], now), 0) / cs.length : 0;
  const due = cs.filter(c => f[c.id]?.last && f[c.id].due <= now).length;
  return { total: cs.length, seen: seen.length, pct: Math.round(know * 100), due };
}

export function isDue(c, now = Date.now()) { const s = fk()[c.id]; return !!(s?.last && s.due <= now); }
export function isNew(c) { return !fk()[c.id]?.last; }

// Lernrunde zusammenstellen
export function buildSession({ mode = 'mix', topic = null, max = 25, newMax = 12 } = {}) {
  const now = Date.now();
  let cs = allCards();
  if (mode === 'kodex') cs = cs.filter(c => c.typ === 'kodex');
  if (mode === 'fehler') cs = cs.filter(c => c.typ === 'fehler');
  if (topic) cs = cs.filter(c => c.t === topic);
  const due = cs.filter(c => isDue(c, now)).sort((a, b) => fk()[a.id].due - fk()[b.id].due);
  const foc = topic ? [topic] : focus();
  let fresh = cs.filter(c => isNew(c) && (topic || mode === 'fehler' || foc.includes(c.t)));
  // neue Karten in sinnvoller Reihenfolge: erst Anspruchsgrundlage/Voraussetzungen, dann Fälle, Fallen, Vernetzung
  const ord = { ag: 0, vor: 1, kodex: 2, fall: 3, falle: 4, netz: 5, fehler: 6 };
  fresh.sort((a, b) => (foc.indexOf(a.t) - foc.indexOf(b.t)) || (ord[a.typ] ?? 9) - (ord[b.typ] ?? 9) || (a.o || 0) - (b.o || 0));
  if (mode === 'fehler') fresh = fresh.slice(0, max);
  const out = [...due.slice(0, max), ...fresh.slice(0, Math.max(0, Math.min(newMax, max - Math.min(due.length, max))))];
  return out;
}

// Bewertung: 0 nochmal, 1 schwer, 2 gut, 3 leicht
export function nextState(st = {}, g, now = Date.now()) {
  let { ivl = 0, ef = 2.5, n = 0, lapses = 0 } = st;
  if (g === 0) { lapses++; n = 0; ef = Math.max(1.3, ef - 0.2); ivl = 0; }
  else if (g === 1) { ivl = n === 0 ? 1 : Math.max(1, Math.round(ivl * 1.2)); ef = Math.max(1.3, ef - 0.15); n++; }
  else if (g === 2) { ivl = n === 0 ? 1 : n === 1 ? 3 : Math.round(ivl * ef); n++; }
  else { ivl = n === 0 ? 4 : Math.round(Math.max(ivl, 1) * ef * 1.3); ef += 0.15; n++; }
  ivl = Math.min(ivl, 120);
  const due = g === 0 ? now + 10 * 60000 : now + ivl * DAY - 3 * 3600000; // morgens fällig, nicht erst zur selben Uhrzeit
  return { ivl, ef: Math.round(ef * 100) / 100, n, lapses, last: now, due };
}
export function previewIvl(st, g) { const x = nextState(st, g); return g === 0 ? 'gleich nochmal' : x.ivl === 1 ? 'morgen' : `in ${x.ivl} Tagen`; }

export function grade(card, g) {
  store.update(s => {
    s.progress.fk ||= {};
    s.progress.fk[card.id] = nextState(s.progress.fk[card.id], g);
    s.progress.fkLog ||= [];
    s.progress.fkLog.push({ id: card.id, g, at: Date.now() });
    if (s.progress.fkLog.length > 3000) s.progress.fkLog = s.progress.fkLog.slice(-3000);
  }, { silent: true });
}

export function addUserCard({ t, q, a, typ = 'fehler', src = '' }) {
  const c = { id: uid('fu_'), t, q, a, typ, src, at: Date.now(), user: true };
  store.update(s => { s.progress.fkUser ||= []; s.progress.fkUser.push(c); });
  return c;
}
export function deleteUserCard(id) { store.update(s => { const c = (s.progress.fkUser || []).find(x => x.id === id); if (c) c.deleted = Date.now(); }); }

// Wie viele Karten heute (fällig / neu im Fokus)
export function todayCounts() {
  const now = Date.now(), cs = allCards(), foc = focus();
  return { due: cs.filter(c => isDue(c, now)).length, fresh: cs.filter(c => isNew(c) && foc.includes(c.t)).length, fehler: cs.filter(c => c.typ === 'fehler' && (isNew(c) || isDue(c, now))).length };
}

// Kodex-Antwort prüfen: § / Art Nummern vergleichen
export function checkNorm(input, expected) {
  const nums = s => [...String(s || '').matchAll(/(\d+[a-z]?)/gi)].map(m => m[1].toLowerCase());
  const got = new Set(nums(input));
  const want = (expected || []).map(e => nums(e)[0]).filter(Boolean);
  const hit = want.filter(w => got.has(w));
  return { ok: hit.length > 0, all: hit.length === want.length, hit, want };
}

export function topicForChapter(chId) { return training()?.topics.find(t => (t.ch || []).includes(chId))?.id || null; }
// automatisch in die Fehlerkartei (aus Multiple Choice / Mini-Fällen)
export function autoFehler({ chId, q, a, src }) {
  const t = topicForChapter(chId); if (!t || !q) return;
  if (userCards().some(c => !c.deleted && c.q === q)) return;
  addUserCard({ t, q, a, typ: 'fehler', src });
}

// Kartenpaket automatisch laden/aktualisieren (liegt verschlüsselt neben der App)
const PACK_KEY = '4ZVd10sYY67Mk8n63gUaIeFCy6QBEdrBIUQgfSoE+/E=';
export async function ensureTraining() {
  try {
    const sub = trainSub() || store.state.subjects.find(s => /bürgerlich/i.test(s.name)) || store.state.subjects[0];
    if (!sub) return false;
    const res = await fetch('/import.bin', { cache: 'no-store' }); if (!res.ok) return false;
    const buf = new Uint8Array(await res.arrayBuffer());
    const k = await crypto.subtle.importKey('raw', Uint8Array.from(atob(PACK_KEY), c => c.charCodeAt(0)), 'AES-GCM', false, ['decrypt']);
    const data = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: buf.slice(0, 12) }, k, buf.slice(12))));
    // Falllösungs-Skript nur lokal ablegen (groß, kommt auf jedem Gerät aus dem Paket)
    if (data.ak) { try { if ((+localStorage.getItem('akAt') || 0) < (data.at || 0) || !localStorage.getItem('akSkript')) { localStorage.setItem('akSkript', JSON.stringify(data.ak)); localStorage.setItem('akAt', String(data.at || 0)); window.__akUpdated = true; } } catch (e) { console.warn('Skript', e); } delete data.ak; }
    if (data.vorb) { try { if ((+localStorage.getItem('akVorbAt') || 0) < (data.at || 0) || !localStorage.getItem('akVorb')) { localStorage.setItem('akVorb', JSON.stringify(data.vorb)); localStorage.setItem('akVorbAt', String(data.at || 0)); window.__akUpdated = true; } } catch (e) { console.warn('Vorbereitung', e); } delete data.vorb; }
    if (data.ueb) { try { if ((+localStorage.getItem('akUebAt') || 0) < (data.at || 0) || !localStorage.getItem('akUeb')) { localStorage.setItem('akUeb', JSON.stringify(data.ueb)); localStorage.setItem('akUebAt', String(data.at || 0)); window.__akUpdated = true; } } catch (e) { console.warn('Übung', e); } delete data.ueb; }
    if (data.lern) { try { if ((+localStorage.getItem('akLernAt') || 0) < (data.at || 0) || !localStorage.getItem('akLern')) { localStorage.setItem('akLern', JSON.stringify(data.lern)); localStorage.setItem('akLernAt', String(data.at || 0)); window.__lernUpdated = true; } } catch (e) { console.warn('Lernprogramm', e); } delete data.lern; }
    if (sub.training && (sub.training.at || 0) >= (data.at || 0)) return false;
    store.update(s => { const x = s.subjects.find(y => y.id === sub.id); x.training = data; if (!s.progress.fkFocus) s.progress.fkFocus = []; });
    return true;
  } catch (e) { console.warn('Kartenpaket', e); return false; }
}

export function akLern() { try { return JSON.parse(localStorage.getItem('akLern') || 'null'); } catch { return null; } }
export function akUeb() { try { return JSON.parse(localStorage.getItem('akUeb') || 'null'); } catch { return null; } }
export function akVorb() { try { return JSON.parse(localStorage.getItem('akVorb') || 'null'); } catch { return null; } }
export function akSkript() { try { return JSON.parse(localStorage.getItem('akSkript') || 'null'); } catch { return null; } }
