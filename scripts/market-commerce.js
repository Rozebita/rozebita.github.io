// FANTASIA STUDIO — market-commerce: test purchases for Fantasia Market products (/shop).
// Separate from commerce.js on purpose: commerce.js is episode ownership (worldId+epNo) tied
// into 나의 보관함. Market products aren't episodes and aren't added to the collection, so they
// get their own small test-purchase record instead of overloading that schema.
window.FantasiaMarketCommerce = (function () {
  const KEY = 'fantasia.market-purchases.v1';
  // MODE: 'test' records a purchase locally with no payment, same convention as commerce.js.
  // Switch to a real flow only once a payment provider is wired in before launch.
  const MODE = 'test';
  const read = () => { try { const v = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; } };
  const write = (list) => { try { localStorage.setItem(KEY, JSON.stringify(list)); } catch (e) {} };
  const emit = () => { try { window.dispatchEvent(new CustomEvent('fantasia:change', { detail: { source: 'market-commerce' } })); } catch (e) {} };

  const api = {
    MODE,
    isTest: MODE === 'test',
    owned(id) { return read().some((x) => x.id === id); },
    async purchase(item) {
      if (api.owned(item.id)) return { ok: true, already: true };
      await new Promise((r) => setTimeout(r, 400)); // test checkout, no real charge
      const list = read();
      list.push({ id: item.id, title: item.title, price: item.price, txId: 'TEST-' + Date.now(), mode: MODE, at: Date.now() });
      write(list);
      emit();
      return { ok: true };
    },
  };
  window.addEventListener('storage', (e) => { if (e.key === KEY) emit(); });
  return api;
})();
