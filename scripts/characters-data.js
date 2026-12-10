// FANTASIA STUDIO — characters (one source for the world detail page and the full character list)
// Source of truth: the world's `characters` list saved in 작품관리 → 갤러리 이미지 → 캐릭터 이미지
// (window.FANTASIA_ANIMATION worlds, via admin-store.js). Until a world has been saved there, the
// starter list below is used. Character images never appear in Gallery, and gallery images never here.
window.FANTASIA_CHARACTERS = Object.assign({
  'apple-world': [
    { key: 'cheon-yu-seong', name: 'CHEON YU-SEONG', ko: '천유성', intro: null, image: null, featured: true },
    { key: 'cha-do-un', name: 'CHA DO-UN', ko: '차도운', intro: null, image: null, featured: true }
  ]
}, window.FANTASIA_CHARACTERS || {});
window.FantasiaCharacters = {
  // accepts the world slug ('apple-world') or the admin id ('wrd-0001') via the shared world lookup.
  // Returns public characters with `src` resolved for display (null until an image exists) and a stable `slotId`.
  list(worldKey) {
    const C = window.FANTASIA_CHARACTERS, A = window.FantasiaAnim, M = window.FantasiaMedia;
    const slug = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const w = A && A.world ? A.world(worldKey) : null;
    const base = w ? slug(w.name) : worldKey;
    let list;
    if (w && Array.isArray(w.characters)) list = w.characters.filter(c => c.public !== false);
    else list = (C[worldKey] || (w && (C[w.id] || C[base])) || []);
    return list.map(c => ({ ...c, src: !c.image ? null : M && M.isLocal(c.image) ? M.url(c.image) : c.image, slotId: c.slotId || (base + '-character-' + c.key) }));
  }
};
