// FANTASIA STUDIO — 작품/회차 관리 데이터 + 연재 일정 자동 공개
// Load AFTER animation-data.js and BEFORE commerce.js on every page.
//
// Storage: localStorage 'fantasia.admin.v1' (this browser only). Replace `backend` with a CMS/API
// later; the shape below stays the same.
//
// Work (작품)
//   id, name, intro, keyVisual (image path/URL or data URL), type ('animation' …)
//   schedule: { mode: 'regular'|'irregular', days: [0-6] (0=일 … 6=토), time: 'HH:MM' (KST) }
//   runStatus: 'ongoing' (연재 중) | 'hiatus' (휴재) | 'completed' (완결) | 'private' (비공개)
//     hiatus/completed → regular-schedule slots are not assigned (individually reserved episodes still publish)
//     private → the work is hidden from all visitor pages (admin pages set window.FANTASIA_ADMIN_VIEW)
//   featured: true for the one world shown in the home "Universes" big card. Only one work may have
//     this at a time (saveWork clears every other work's featured when saving one as true); automatically
//     cleared when the work goes private (saveWork) or is archived (archiveWork).
//   publishedAt: ISO string, set once the first time runStatus is not 'private' (never updated after) —
//     used to pick the big card when no work is featured (most recently published wins).
//   episodes: [Episode]
// Episode (회차)
//   no, title, desc, poster, full (video path/URL), access: 'free'|'paid', price (KRW)
//   visibility: 'now' | 'schedule' | 'date' | 'private'
//   publishAt: ISO string (UTC) — set for 'schedule' (next slot at save time) and 'date'
//   savedAt: ISO string
// Prices: managed works read episode.price directly (FantasiaCommerce.price checks it first);
// unmanaged works keep the test prices in commerce.js. This file never touches FANTASIA_PRICES.
// Effective status (computed, never stored): 'public' | 'upcoming' | 'preparing' | 'private'
//   - no video → 'preparing' (never auto-published)
//   - 'private' → hidden from public pages
//   - publishAt reached → 'public' automatically (checked every 30s on open pages)
(function () {
  const KEY = 'fantasia.admin.v1';
  const backend = {
    read() { try { const v = JSON.parse(localStorage.getItem(KEY) || 'null'); return v && typeof v === 'object' && v.works ? v : { works: {} }; } catch (e) { return { works: {} }; } },
    write(db) { try { localStorage.setItem(KEY, JSON.stringify(db)); return true; } catch (e) { return false; } }
  };
  const KST = 9 * 60 * 60 * 1000;
  const base = JSON.parse(JSON.stringify((window.FANTASIA_ANIMATION && window.FANTASIA_ANIMATION.worlds) || []));
  const baseUniverses = JSON.parse(JSON.stringify((window.FANTASIA_ANIMATION && window.FANTASIA_ANIMATION.universes) || []));

  const S = {
    DAYS: ['일', '월', '화', '수', '목', '금', '토'],
    // KST wall-clock 'YYYY-MM-DD' + 'HH:MM' → ISO UTC
    kstToIso(date, time) {
      if (!date || !time) return null;
      const [y, m, d] = date.split('-').map(Number), [h, mi] = time.split(':').map(Number);
      if ([y, m, d, h, mi].some(isNaN)) return null;
      return new Date(Date.UTC(y, m - 1, d, h, mi) - KST).toISOString();
    },
    isoToKst(iso) {
      if (!iso) return { date: '', time: '' };
      const t = new Date(new Date(iso).getTime() + KST);
      const p = n => String(n).padStart(2, '0');
      return { date: t.getUTCFullYear() + '-' + p(t.getUTCMonth() + 1) + '-' + p(t.getUTCDate()), time: p(t.getUTCHours()) + ':' + p(t.getUTCMinutes()) };
    },
    formatKst(iso) { if (!iso) return ''; const k = S.isoToKst(iso); const wd = S.DAYS[new Date(new Date(iso).getTime() + KST).getUTCDay()]; return k.date.replace(/-/g, '.') + ' (' + wd + ') ' + k.time + ' KST'; },
    // next slot of a regular schedule strictly after `from`
    nextSlot(schedule, from) {
      if (!schedule || schedule.mode !== 'regular' || !schedule.days || !schedule.days.length || !schedule.time) return null;
      const [h, mi] = schedule.time.split(':').map(Number);
      const now = (from ? new Date(from) : new Date()).getTime();
      const k = new Date(now + KST);
      for (let i = 0; i <= 7; i++) {
        const day = new Date(Date.UTC(k.getUTCFullYear(), k.getUTCMonth(), k.getUTCDate() + i, h, mi));
        if (!schedule.days.includes(day.getUTCDay())) continue;
        const utc = day.getTime() - KST;
        if (utc > now) return new Date(utc).toISOString();
      }
      return null;
    },
    status(ep, now) {
      now = now || Date.now();
      if (!ep) return 'preparing';
      if (!ep.visibility) return ep.status || 'upcoming'; // base data not yet managed in admin
      if (ep.visibility === 'private') return 'private';
      if (!ep.full) return 'preparing';
      if (ep.visibility === 'now') return 'public';
      if (!ep.publishAt) return 'preparing';
      return new Date(ep.publishAt).getTime() <= now ? 'public' : 'upcoming';
    }
  };

  function apply() {
    const db = backend.read();
    const D = window.FANTASIA_ANIMATION || (window.FANTASIA_ANIMATION = { worlds: [], universes: [] });
    const ids = [...new Set([...base.map(w => w.id), ...Object.keys(db.works)])];
    const admin = !!window.FANTASIA_ADMIN_VIEW;
    D.worlds = ids.map(id => {
      const b = base.find(w => w.id === id) || {};
      const a = db.works[id];
      const w = a ? { ...b, ...a, id } : { ...b };
      const eps = (a ? a.episodes : b.episodes) || [];
      w.allEpisodes = eps.map(e => ({ ...e, status: S.status(e) }));
      w.episodes = w.allEpisodes.filter(e => e.status !== 'private').sort((x, y) => x.no - y.no);
      w.runStatus = (a && a.runStatus) || 'ongoing';
      w.archived = !!(a && a.archived);
      return w;
    }).filter(w => admin || (w.runStatus !== 'private' && !w.archived));
    D.universes = baseUniverses.slice();
    Object.keys(db.works).forEach(id => {
      const w = db.works[id];
      if (!admin && (w.runStatus === 'private' || w.archived)) { D.universes = D.universes.filter(x => x.id !== id); return; }
      const u = D.universes.find(x => x.id === id);
      if (u) { u.name = w.name || u.name; u.status = 'available'; if (w.intro) u.desc = w.intro; u.keyVisual = w.keyVisual || null; }
      else D.universes.splice(Math.max(0, D.universes.findIndex(x => x.status !== 'available')) , 0, { id, name: w.name || id, status: 'available', desc: w.intro || '', keyVisual: w.keyVisual || null });
    });
    return D;
  }

  const api = {
    S,
    read: () => backend.read(),
    // full work for editing: saved override, else a copy of the base data
    getWork(id) {
      const db = backend.read();
      if (db.works[id]) return JSON.parse(JSON.stringify(db.works[id]));
      const b = base.find(w => w.id === id);
      if (!b) return null;
      return { id: b.id, name: b.name, intro: b.intro || '', keyVisual: b.keyVisual || null, type: 'animation',
        schedule: { mode: 'irregular', days: [], time: '' },
        episodes: (b.episodes || []).map(e => ({ ...e, visibility: 'schedule', publishAt: null, price: ((window.FANTASIA_PRICES || {})[b.id] || {})[e.no] ?? e.price ?? null })) };
    },
    // Work codes: WRD-0001, WRD-0002 … issued from db.seq, which only ever increases, so codes of
    // deleted works are never reused. code = display/admin identifier; id = internal key used in links
    // and purchase records (never changed after creation; existing works keep their id).
    issueCode() {
      const db = backend.read();
      const used = Object.values(db.works).map(w => /^WRD-(\d+)$/.exec(w.code || '')).filter(Boolean).map(m => +m[1]);
      const n = Math.max(db.seq || 0, ...used, 0) + 1;
      db.seq = n; backend.write(db);
      return 'WRD-' + String(n).padStart(4, '0');
    },
    listWorks() { apply(); return window.FANTASIA_ANIMATION.worlds.map(w => ({ id: w.id, name: w.name, managed: !!backend.read().works[w.id], archived: !!w.archived })); },
    // "삭제" = archive: hidden from every visitor page and from the active admin list, nothing is
    // erased (episodes, videos, gallery, music, purchases and ownership all stay). Restorable.
    archiveWork(id) { const db = backend.read(); const w = db.works[id]; if (!w) return false; w.archived = true; w.archivedAt = new Date().toISOString(); w.featured = false; api.assignSlots(w); const ok = backend.write(db); apply(); fire(); return ok; },
    restoreWork(id) { const db = backend.read(); const w = db.works[id]; if (!w) return false; w.archived = false; delete w.archivedAt; api.assignSlots(w); const ok = backend.write(db); apply(); fire(); return ok; },
    // Regular schedule: future 'schedule' episodes get consecutive slots in episode order,
    // starting after the last already-published scheduled slot (or now). Re-run on every save,
    // so a changed day/time moves all not-yet-public scheduled episodes.
    assignSlots(work, now) {
      now = now || Date.now();
      const eps = (work.episodes || []).filter(e => e.visibility === 'schedule').sort((a, b) => a.no - b.no);
      const paused = (work.runStatus && work.runStatus !== 'ongoing') || work.archived || !!(work.schedule && work.schedule.paused); // 휴재 · 완결 · 비공개: no new regular slots
      if (work.schedule && work.schedule.mode === 'completed') work.schedule.mode = 'irregular'; // legacy value
      let cursor = now;
      eps.forEach(e => { if (e.publishAt && new Date(e.publishAt).getTime() <= now) cursor = Math.max(cursor, new Date(e.publishAt).getTime()); });
      eps.forEach(e => {
        if (e.publishAt && new Date(e.publishAt).getTime() <= now) return; // already public: keep
        if (!e.full || paused) { e.publishAt = null; return; } // no video / paused → no slot
        const slot = S.nextSlot(work.schedule, cursor);
        e.publishAt = slot; if (slot) cursor = new Date(slot).getTime();
      });
      return work;
    },
    nextRelease(work) { return !work || (work.runStatus && work.runStatus !== 'ongoing') || work.archived || (work.schedule && work.schedule.paused) ? null : S.nextSlot(work && work.schedule, Date.now()); },
    saveWork(work) {
      if (!work || !work.id) return false;
      const prev = backend.read().works[work.id];
      if (prev && prev.code) work.code = prev.code; // code is immutable once issued
      if ((work.runStatus || 'ongoing') === 'private') work.featured = false; // 비공개면 대표 지정 자동 해제
      else if (!work.publishedAt) work.publishedAt = new Date().toISOString(); // 처음 공개되는 시점 한 번만 기록
      api.assignSlots(work);
      const db = backend.read();
      if (work.featured) Object.keys(db.works).forEach(id => { if (id !== work.id && db.works[id]) db.works[id].featured = false; }); // 대표는 한 번에 하나만
      db.works[work.id] = work;
      const ok = backend.write(db);
      apply(); fire();
      return ok;
    },
    deleteWorkOverride(id) { const db = backend.read(); delete db.works[id]; backend.write(db); apply(); fire(); },
    apply
  };
  function fire() { try { window.dispatchEvent(new CustomEvent('fantasia:change', { detail: { source: 'admin' } })); } catch (e) {} }

  apply();
  window.FantasiaAdmin = api;
  window.FantasiaSchedule = S;

  // auto-publish: re-evaluate scheduled episodes while a page is open
  let sig = '';
  const tick = () => {
    const D = apply();
    const next = D.worlds.map(w => w.allEpisodes.map(e => e.status).join(',')).join('|');
    if (next !== sig) { const first = !sig; sig = next; if (!first) fire(); }
  };
  tick();
  setInterval(tick, 30000);
  window.addEventListener('storage', e => { if (e.key === KEY) { apply(); fire(); } });
})();
