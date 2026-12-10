// FANTASIA STUDIO — 나의 보관함 (My Collection) store
// Current backend: localStorage (per browser). When a member system exists, replace the
// `backend` object with API calls (e.g. GET/POST/DELETE /api/me/collection) — pages only use
// FantasiaCollection.{list, has, add, remove, toggle, subscribe}.
//
// Item shape: { id, type, title, subtitle, info, href, thumb, savedAt }
//   id    : unique content key, e.g. 'animation:apple-world' (prevents duplicates)
//   href  : page to re-open the content
(function () {
  const KEY = 'fantasia.collection.v1';
  const backend = {
    // userId is reserved for the member system; localStorage keeps one shared list for now
    read(userId) {
      try { const v = JSON.parse(localStorage.getItem(KEY + (userId ? ':' + userId : '')) || '[]'); return Array.isArray(v) ? v : []; }
      catch (e) { return []; }
    },
    write(list, userId) { try { localStorage.setItem(KEY + (userId ? ':' + userId : ''), JSON.stringify(list)); } catch (e) {} }
  };
  const subs = new Set();
  const emit = () => { subs.forEach(fn => { try { fn(api.list()); } catch (e) {} }); try { window.dispatchEvent(new CustomEvent('fantasia:change', { detail: { source: 'collection' } })); } catch (e) {} };
  const api = {
    userId: null, // set when login exists
    list() { return backend.read(api.userId).slice().sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0)); },
    has(id) { return backend.read(api.userId).some(x => x.id === id); },
    add(item) {
      if (!item || !item.id) return false;
      const list = backend.read(api.userId);
      if (list.some(x => x.id === item.id)) return false; // no duplicates
      list.push({ ...item, savedAt: Date.now() });
      backend.write(list, api.userId); emit(); return true;
    },
    remove(id) {
      const list = backend.read(api.userId);
      const next = list.filter(x => x.id !== id);
      if (next.length !== list.length) { backend.write(next, api.userId); emit(); }
      return true;
    },
    toggle(item) { return api.has(item.id) ? (api.remove(item.id), false) : (api.add(item), true); },
    subscribe(fn) { subs.add(fn); return () => subs.delete(fn); }
  };
  // keep other tabs/pages in sync
  window.addEventListener('storage', e => { if (e.key && e.key.indexOf(KEY) === 0) emit(); });
  window.FantasiaCollection = api;
})();
