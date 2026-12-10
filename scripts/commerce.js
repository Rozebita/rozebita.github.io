// FANTASIA STUDIO — commerce: prices + purchases (episode ownership)
// Load after animation-data.js (and collection.js if purchases should go to 나의 보관함).
//
// PRICES — edit here (KRW). Separate from content data so pricing can change independently.
// These are TEST prices for the test checkout; replace with real prices before launch.
// Example test prices removed (backup: backup/commerce.example.js). Registered works use the price set per episode in 작품 관리.
window.FANTASIA_PRICES = Object.assign({}, window.FANTASIA_PRICES || {});

(function () {
  const KEY = 'fantasia.purchases.v1';
  // MODE: 'test' records purchases locally with no payment. Set to 'live' only after a real
  // payment provider is wired into providers.live.charge() and ownership is verified server-side.
  const MODE = 'test';
  const read = () => { try { const v = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; } };
  const write = list => { try { localStorage.setItem(KEY, JSON.stringify(list)); } catch (e) {} };
  const subs = new Set();
  const emit = () => { subs.forEach(fn => { try { fn(); } catch (e) {} }); try { window.dispatchEvent(new CustomEvent('fantasia:change', { detail: { source: 'commerce' } })); } catch (e) {} };
  const k = (w, n) => w + ':' + n;

  const providers = {
    // Test checkout: no money moves. Records are tagged mode:'test'.
    test: { async charge(order) { return { ok: true, txId: 'TEST-' + Date.now(), mode: 'test' }; } },
    // Live checkout: connect PG (e.g. Toss Payments / PortOne) here; return { ok, txId, mode:'live' }.
    live: { async charge(order) { return { ok: false, error: 'payment-not-connected' }; } }
  };

  const api = {
    MODE,
    isTest: MODE === 'test',
    price(worldId, epNo) {
      // admin-managed work → the episode's own price (free → 0 is not sold)
      const Adm = window.FantasiaAdmin, A = window.FantasiaAnim;
      if (Adm && Adm.read().works[worldId] && A) {
        const w = A.world(worldId); const e = w && (w.allEpisodes || w.episodes || []).find(x => x.no === epNo);
        return e && e.access === 'paid' && typeof e.price === 'number' ? e.price : null;
      }
      const p = ((window.FANTASIA_PRICES || {})[worldId] || {})[epNo]; return typeof p === 'number' ? p : null;
    },
    owned(worldId, epNo) { return read().some(x => k(x.worldId, x.epNo) === k(worldId, epNo)); },
    ownedList() { const seen = new Set(); return read().filter(x => { const kk = k(x.worldId, x.epNo); if (seen.has(kk)) return false; seen.add(kk); return true; }); },
    // items: [{ worldId, epNo, title }] → { ok, bought: [...], skipped: [...] }
    async purchase(items) {
      const fresh = [], skipped = [];
      const seen = new Set();
      for (const it of items) {
        const key = k(it.worldId, it.epNo);
        if (seen.has(key) || api.owned(it.worldId, it.epNo)) { skipped.push(it); continue; } // no duplicate purchase
        seen.add(key); fresh.push({ ...it, price: api.price(it.worldId, it.epNo) || 0 });
      }
      if (!fresh.length) return { ok: true, bought: [], skipped };
      const total = fresh.reduce((a, x) => a + x.price, 0);
      const res = await providers[MODE].charge({ items: fresh, total });
      if (!res.ok) return { ok: false, error: res.error, bought: [], skipped };
      const now = Date.now();
      const list = read();
      fresh.forEach(x => list.push({ worldId: x.worldId, epNo: x.epNo, price: x.price, txId: res.txId, mode: res.mode, at: now, status: 'paid', buyer: null, refundAmount: 0 }));
      write(list);
      // register in 나의 보관함
      const C = window.FantasiaCollection, A = window.FantasiaAnim;
      if (C) fresh.forEach(x => {
        const w = A && A.world(x.worldId);
        C.add({ id: 'animation:' + x.worldId + ':ep' + x.epNo, type: 'animation-episode',
          title: (w ? w.name + ' ' : '') + (A ? A.epLabel(x.epNo) : 'EP.' + x.epNo) + (x.title && x.title !== (A && A.epLabel(x.epNo)) ? ' · ' + x.title : ''),
          info: '오리지널 애니메이션 · 소장 완료' + (res.mode === 'test' ? ' (테스트 구매)' : ''),
          href: 'AnimationEpisode.dc.html#' + x.worldId + '/' + x.epNo, thumb: null });
      });
      emit();
      return { ok: true, bought: fresh, skipped, txId: res.txId, mode: res.mode };
    },
    subscribe(fn) { subs.add(fn); return () => subs.delete(fn); },
    // Developer tool: removes ONLY mode:'test' purchases and the 보관함 items they created.
    // Records with any other mode (real payments) are never touched.
    clearTest() {
      const list = read();
      const test = list.filter(x => x.mode === 'test');
      if (!test.length) return 0;
      const keep = list.filter(x => x.mode !== 'test');
      write(keep);
      const C = window.FantasiaCollection;
      if (C) test.forEach(x => { if (!keep.some(k => k.worldId === x.worldId && k.epNo === x.epNo)) C.remove('animation:' + x.worldId + ':ep' + x.epNo); });
      emit();
      try { window.dispatchEvent(new CustomEvent('fantasia:change', { detail: { source: 'commerce' } })); } catch (e) {}
      return test.length;
    }
  };
  window.addEventListener('storage', e => { if (e.key === KEY) emit(); });
  window.FantasiaCommerce = api;

  // Sync with 나의 보관함 (test mode): the collection entry id 'animation:<world>:ep<no>' is the
  // shared episode key. Removing it from the collection releases the test ownership, so the
  // episode shows '소장하기' again and can be re-added. Live mode must NOT do this — a real
  // purchase is not refunded by removing it from the collection.
  const epId = x => 'animation:' + x.worldId + ':ep' + x.epNo;
  function syncWithCollection() {
    const C = window.FantasiaCollection;
    if (!C || MODE !== 'test') return false;
    const list = read();
    const next = list.filter(x => x.mode !== 'test' || C.has(epId(x)));
    if (next.length === list.length) return false;
    write(next); emit(); return true;
  }
  api.sync = syncWithCollection;
  if (window.FantasiaCollection) {
    syncWithCollection(); // fix stale state on page load / revisit
    window.FantasiaCollection.subscribe(() => syncWithCollection()); // same page + other tabs
  }

  // Hook ownership into the existing access layer (animation-data.js)
  if (window.FantasiaAccess) {
    window.FantasiaAccess.hasPurchased = (worldId, epNo) => api.owned(worldId, epNo);
    window.FantasiaAccess.paymentConnected = MODE === 'live';
  }
})();
