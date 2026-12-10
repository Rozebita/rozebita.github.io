// FANTASIA STUDIO — media upload & storage
// One upload API for episode images, videos, gallery and music:
//   FantasiaMedia.upload(file, { workId, epNo, kind:'image'|'video', onProgress(pct), signal }) → { ok, ref, name, size } | { ok:false, error }
// The returned `ref` is what gets saved on the episode (poster / full).
//
// STORAGE BACKENDS
//  · UPLOAD_ENDPOINT = null (now): files are stored as Blobs in this browser's IndexedDB
//    ('idb:<workId>:<epNo>:<id>'). Survives reload and re-login in the SAME browser only.
//  · UPLOAD_ENDPOINT = '/api/media' (launch): files are POSTed (multipart: file, workId, epNo, kind)
//    with real progress; the server stores them (S3 / R2 / GCS …) and responds { url }.
//    That URL is saved on the episode and works for every visitor. No other code changes needed.
(function () {
  const UPLOAD_ENDPOINT = null;
  const LIMITS = {
    image: { types: ['image/jpeg', 'image/png', 'image/webp'], exts: ['jpg', 'jpeg', 'png', 'webp'], max: 10 * 1048576, label: 'JPG · JPEG · PNG · WEBP, 10MB 이하' },
    video: { types: ['video/mp4'], exts: ['mp4'], max: 2048 * 1048576, label: 'MP4, 2GB 이하' }
  };
  const DB = 'fantasia-media', STORE = 'videos';
  let dbp = null;
  const open = () => dbp || (dbp = new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  }));
  const tx = async (mode, fn) => { const db = await open(); return new Promise((res, rej) => { const t = db.transaction(STORE, mode); const out = fn(t.objectStore(STORE)); t.oncomplete = () => res(out && out.result !== undefined ? out.result : out); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error || new Error('aborted')); }); };
  const urls = {}, loading = {}, types = {};
  const fire = () => { try { window.dispatchEvent(new CustomEvent('fantasia:change', { detail: { source: 'media' } })); } catch (e) {} };
  const mb = n => (n / 1048576).toFixed(n < 10485760 ? 1 : 0) + 'MB';
  const ext = name => (String(name).split('.').pop() || '').toLowerCase();
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) {} // ask the browser not to evict uploads

  const M = {
    LIMITS, endpoint: UPLOAD_ENDPOINT, mb,
    isLocal: v => typeof v === 'string' && v.startsWith('idb:'),
    keyFor: (workId, epNo) => 'idb:' + workId + ':' + epNo + ':' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
    belongsTo: (v, workId, epNo) => { const p = String(v).split(':'); return p[1] === workId && p[2] === String(epNo); },
    // display src for any ref (idb → object URL once loaded; URLs/paths/data: pass through)
    src(v) { return !v ? null : M.isLocal(v) ? M.url(v) : v; },
    validate(file, kind) {
      const L = LIMITS[kind];
      if (!file) return '파일을 선택해 주세요.';
      if (!(L.types.includes(file.type) || L.exts.includes(ext(file.name)))) return '지원하지 않는 형식입니다 (' + (file.name || '') + '). ' + L.label + '만 올릴 수 있습니다.';
      if (file.size > L.max) return '파일이 너무 큽니다 (' + mb(file.size) + '). ' + L.label + '만 올릴 수 있습니다.';
      if (!file.size) return '빈 파일입니다.';
      return null;
    },
    async upload(file, { workId, epNo, kind, onProgress, signal } = {}) {
      const err = M.validate(file, kind);
      if (err) return { ok: false, error: err };
      const prog = p => { try { onProgress && onProgress(Math.max(0, Math.min(100, Math.round(p)))); } catch (e) {} };
      if (UPLOAD_ENDPOINT) return M._uploadServer(file, { workId, epNo, kind, prog, signal });
      try {
        if (navigator.storage && navigator.storage.estimate) {
          const est = await navigator.storage.estimate();
          if (est.quota && est.usage != null && est.quota - est.usage < file.size * 1.1) return { ok: false, error: '브라우저 저장 공간이 부족합니다 (남은 공간 ' + mb(est.quota - est.usage) + ').' };
        }
        // 1) read the file with real progress (0–90%)
        const buf = await new Promise((res, rej) => {
          const r = new FileReader();
          r.onprogress = e => { if (e.lengthComputable) prog(e.loaded / e.total * 90); };
          r.onload = () => res(r.result); r.onerror = () => rej(r.error || new Error('read'));
          r.onabort = () => rej(new DOMException('aborted', 'AbortError'));
          if (signal) { if (signal.aborted) return rej(new DOMException('aborted', 'AbortError')); signal.addEventListener('abort', () => r.abort(), { once: true }); }
          r.readAsArrayBuffer(file);
        });
        if (signal && signal.aborted) throw new DOMException('aborted', 'AbortError');
        // 2) store (90–97%)
        prog(92);
        const key = M.keyFor(workId, epNo);
        const blob = new Blob([buf], { type: file.type || (kind === 'video' ? 'video/mp4' : 'image/jpeg') });
        await tx('readwrite', s => s.put({ blob, name: file.name, type: blob.type, size: file.size, kind, at: Date.now() }, key));
        // 3) verify it was really written (97–100%)
        prog(97);
        const check = await M.info(key);
        if (!check || check.size !== file.size) { await M.remove(key).catch(() => {}); return { ok: false, error: '저장 확인에 실패했습니다. 다시 시도해 주세요.' }; }
        if (signal && signal.aborted) { await M.remove(key).catch(() => {}); throw new DOMException('aborted', 'AbortError'); }
        prog(100);
        return { ok: true, ref: key, name: file.name, size: file.size };
      } catch (e) {
        if (e && e.name === 'AbortError') return { ok: false, aborted: true, error: '업로드를 취소했습니다.' };
        return { ok: false, error: e && e.name === 'QuotaExceededError' ? '브라우저 저장 공간이 부족합니다.' : '파일을 저장하지 못했습니다. 다시 시도해 주세요.' };
      }
    },
    _uploadServer(file, { workId, epNo, kind, prog, signal }) {
      return new Promise(res => {
        const x = new XMLHttpRequest(), fd = new FormData();
        fd.append('file', file); fd.append('workId', workId); fd.append('epNo', String(epNo)); fd.append('kind', kind);
        x.upload.onprogress = e => { if (e.lengthComputable) prog(e.loaded / e.total * 99); };
        x.onload = () => { try { const r = JSON.parse(x.responseText); if (x.status < 300 && r.url) { prog(100); res({ ok: true, ref: r.url, name: file.name, size: file.size }); } else res({ ok: false, error: r.error || '서버 업로드에 실패했습니다.' }); } catch (e) { res({ ok: false, error: '서버 응답을 확인할 수 없습니다.' }); } };
        x.onerror = () => res({ ok: false, error: '네트워크 오류로 업로드하지 못했습니다.' });
        x.onabort = () => res({ ok: false, aborted: true, error: '업로드를 취소했습니다.' });
        if (signal) signal.addEventListener('abort', () => x.abort(), { once: true });
        x.open('POST', UPLOAD_ENDPOINT); x.withCredentials = true; x.send(fd);
      });
    },
    // legacy direct put (gallery / music)
    async put(key, file) { await tx('readwrite', s => s.put({ blob: file, name: file.name, type: file.type, size: file.size, at: Date.now() }, key)); if (urls[key]) { URL.revokeObjectURL(urls[key]); delete urls[key]; } return key; },
    async remove(key) { if (!M.isLocal(key)) return; await tx('readwrite', s => s.delete(key)); if (urls[key]) { URL.revokeObjectURL(urls[key]); delete urls[key]; } delete loading[key]; },
    async info(key) { if (!M.isLocal(key)) return null; const r = await tx('readonly', s => s.get(key)); return r ? { name: r.name, size: r.size, type: r.type } : null; },
    // sync: object URL if already loaded, else null (starts loading and re-renders pages when ready)
    typeOf(key) { return types[key] || null; },
    url(key) {
      if (urls[key]) return urls[key];
      if (!loading[key]) loading[key] = tx('readonly', s => s.get(key)).then(r => { if (r && r.blob) { types[key] = r.type || r.blob.type || ''; urls[key] = URL.createObjectURL(r.blob); fire(); } else urls[key] = null; }).catch(() => {});
      return null;
    }
  };
  window.FantasiaMedia = M;
})();
