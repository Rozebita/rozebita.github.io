// FANTASIA STUDIO — ORIGINAL ANIMATION data
// Shared by AnimationUniverses / AnimationWorld / AnimationEpisode pages.
// Operators edit this file (later: replace with a CMS / API that returns the same shape).
//
// Episode fields
//   no        : episode number (EP.01 …)
//   title     : work title (null until confirmed — EP number is shown instead)
//   desc      : short intro shown on the episode card
//   synopsis  : longer story text on the preview page
//   poster    : thumbnail/poster image path (optional)
//   preview   : preview video — project file path or URL (mp4/webm, YouTube, Vimeo)
//   full      : full video — same formats. Paid full videos must be served through the
//               access-controlled endpoint once payment is connected (never a public URL).
//   access    : 'free' | 'paid'
//   price     : number in KRW (paid only), e.g. 3000
//   status    : 'upcoming' (공개 예정) | 'preparing' (준비 중) | 'public' (공개 — free: 영상 보러가기, paid: 소장 후 감상)
window.FANTASIA_ANIMATION = {
  // Example works were removed for the live upload test (backup: backup/animation-data.example.js).
  // Works are now registered in 작품 관리 (admin-store.js). Add base entries here only for fixed content.
  worlds: []
};

// Universe selection page. status: 'available' (clickable, needs a world above) | 'development' | 'coming'
window.FANTASIA_ANIMATION.universes = [
  // Registered works are inserted here automatically as 'available' (admin-store.js).
  { id: 'next-universe', name: 'Grape Lantern City', status: 'development', desc: '포도알 등불이 밤을 밝히는 덩굴의 도시', teaser: 'world-teaser-1.jpg' },
  { id: 'new-universe', name: 'Teacup Sea', status: 'coming', desc: '구름 위 찻잔마다 작은 바다가 담긴 섬들의 세계', teaser: 'world-teaser-2.jpg' },
  { id: 'more-worlds', name: 'Book Whale Sky', status: 'coming', desc: '하늘 도서관 위를 책고래가 헤엄치는 세계', teaser: 'world-teaser-3.jpg' }
];

// Access / purchase — integration points. Payment and entitlement checks are NOT implemented:
// connect these to the real payment provider + server-side entitlement API.
window.FantasiaAccess = {
  paymentConnected: false,
  // Must come from the server (logged-in user's entitlements). Always false until connected.
  hasPurchased(worldId, epNo) { return false; },
  // Start checkout for one episode. Returns false while payment is not connected.
  startPurchase(worldId, epNo) { return false; },
  // Future "내 콘텐츠": list of { worldId, epNo } the user owns, from the server.
  myContents() { return []; }
};

window.FantasiaAnim = {
  epLabel: n => 'EP.' + String(n).padStart(2, '0'),
  price: p => (typeof p === 'number' ? p.toLocaleString('ko-KR') + '원' : '가격 미정'),
  // Returns { kind: 'file'|'youtube'|'vimeo', src } or null
  parseVideo(v) {
    if (!v) return null;
    let m = v.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{11})/);
    if (m) return { kind: 'youtube', src: 'https://www.youtube.com/embed/' + m[1] + '?autoplay=1&rel=0' };
    m = v.match(/vimeo\.com\/(\d+)/);
    if (m) return { kind: 'vimeo', src: 'https://player.vimeo.com/video/' + m[1] + '?autoplay=1' };
    if (v.startsWith('idb:')) { const M = window.FantasiaMedia; const u = M && M.url(v); if (u && M.typeOf && !/^video\//.test(M.typeOf(v) || 'video/')) return null; return u ? { kind: 'file', src: u } : null; } // uploaded file (media-store.js) — videos only
    if (/\.(jpe?g|png|webp|gif|avif|svg)(\?|#|$)/i.test(v) || /^data:image\//.test(v)) return null; // never treat an image as a video
    return { kind: 'file', src: v };
  },
  // id lookup. Falls back by name for old links (e.g. '#apple-world' → the world named "APPLE WORLD"),
  // and to the first world when no id is given, so links keep working after a world is re-registered.
  world(id) {
    const d = window.FANTASIA_ANIMATION; if (!d || !d.worlds.length) return undefined;
    const slug = s => String(s || '').toLowerCase().replace(/[^a-z0-9가-힣]+/g, '-').replace(/^-|-$/g, '');
    if (!id) return d.worlds[0];
    return d.worlds.find(w => w.id === id) || d.worlds.find(w => slug(w.name) === slug(id) || slug(w.code) === slug(id));
  },
  // What a visitor may watch for an episode. Reads ownership straight from
  // commerce.js (the real local purchase record) instead of going through the
  // window.FantasiaAccess.hasPurchased patch — same result once commerce.js has
  // loaded, but no longer depends on script load order to be correct.
  access(worldId, ep) {
    const isPublic = ep.status === 'public';
    const CM = window.FantasiaCommerce;
    const purchased = CM ? CM.owned(worldId, ep.no) : !!(window.FantasiaAccess && window.FantasiaAccess.hasPurchased(worldId, ep.no));
    const owned = ep.access === 'free' || purchased;
    const price = CM ? CM.price(worldId, ep.no) : null;
    return {
      isPublic, owned,
      canPreview: isPublic && !!ep.preview,
      canWatchFull: isPublic && owned && !!ep.full,
      canBuy: isPublic && ep.access === 'paid' && !owned && typeof price === 'number'
    };
  }
};
