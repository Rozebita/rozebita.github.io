// FANTASIA STUDIO — 영상 시청 기록 수집 (playback events)
// Storage: localStorage 'fantasia.views.v1' (this browser only). At launch, send the same
// session objects to a server endpoint (see `sink`) and aggregate there.
//
// Session = one press of play on an episode:
//   { id, worldId, epNo, viewer, start, watched (sec actually played, seeking excluded),
//     duration (sec, null if unknown), measurable (false for YouTube/Vimeo embeds), mode }
// - 조회수   = number of sessions
// - 순 시청자 = distinct `viewer` (anonymous browser id; replace with member id when login exists)
// - 시청 시간 = sum of `watched`, only measurable sessions
// - 완료율   = avg(min(1, watched / duration)) over measurable sessions with known duration
// mode: 'test' while commerce is in test mode, 'live' after launch. Test sessions are never
// counted in the operating (live) dashboard.
(function () {
  const KEY = 'fantasia.views.v1', VKEY = 'fantasia.viewer.id';
  const read = () => { try { const v = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; } };
  const write = l => { try { localStorage.setItem(KEY, JSON.stringify(l)); } catch (e) {} };
  const sink = null; // e.g. s => navigator.sendBeacon('/api/analytics/view', JSON.stringify(s))
  const viewer = () => {
    try { let v = localStorage.getItem(VKEY); if (!v) { v = 'v-' + Math.random().toString(36).slice(2) + Date.now().toString(36); localStorage.setItem(VKEY, v); } return v; }
    catch (e) { return 'v-anon'; }
  };
  const mode = () => (window.FantasiaCommerce && window.FantasiaCommerce.MODE === 'live') ? 'live' : 'test';
  const save = s => { const l = read(); const i = l.findIndex(x => x.id === s.id); if (i >= 0) l[i] = s; else l.push(s); write(l); if (sink) try { sink(s); } catch (e) {} };

  // start(): call when the viewer presses play. Returns a tracker; for <video>, pass its events.
  function start(worldId, epNo, opts) {
    const s = { id: 's-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), worldId, epNo,
      viewer: viewer(), start: Date.now(), watched: 0, duration: null, measurable: !!(opts && opts.measurable), mode: mode() };
    save(s);
    let last = null, dirty = false, lastSave = 0;
    const flush = force => { if (dirty && (force || Date.now() - lastSave > 5000)) { save(s); dirty = false; lastSave = Date.now(); } };
    const t = {
      onTimeUpdate(e) {
        const v = e.currentTarget || e.target; if (!v) return;
        if (isFinite(v.duration) && v.duration > 0) s.duration = Math.round(v.duration * 10) / 10;
        const now = v.currentTime;
        if (last != null && !v.paused) { const d = now - last; if (d > 0 && d < 2.5) { s.watched = Math.round((s.watched + d) * 10) / 10; dirty = true; } } // skips/seeks excluded
        last = now; flush(false);
      },
      onPlay(e) { const v = e.currentTarget || e.target; last = v ? v.currentTime : null; },
      onPause() { last = null; flush(true); },
      onSeeking() { last = null; },
      onEnded() { last = null; flush(true); },
      onLoadedMetadata(e) { const v = e.currentTarget || e.target; if (v && isFinite(v.duration)) { s.duration = Math.round(v.duration * 10) / 10; dirty = true; flush(true); } },
      end() { flush(true); }
    };
    window.addEventListener('pagehide', () => flush(true), { once: true });
    return t;
  }

  window.FantasiaAnalytics = {
    start,
    sessions: () => read(),
    clearTest() { const l = read(); const keep = l.filter(s => s.mode !== 'test'); write(keep); return l.length - keep.length; }
  };
})();
