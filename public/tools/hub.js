/* ZUNO 도구 공통 (각 도구 <head>에서 defer 없이 먼저 실행)
   1) 저장값이 실제로 바뀐 시각 기록 → 앱의 백업·구글 드라이브 동기화가 "더 최근에 고친 기기"를 판단
   2) 앱 홈으로 돌아가는 버튼. LED GUIDE 앱 안(/tools/)에서 열렸을 때만 보임. 인쇄·PNG 출력에는 안 나옴 */
(() => {
  const TRACK = ['cuesheet_maker_v1', 'vjWorkLogSimple', 'borderMaker.v3', 'metalLogo.presets.v1', 'metalLogo.last.v1', 'djLogo.v1', 'djInsta.v1'];
  try {
    const proto = Storage.prototype, origSet = proto.setItem, origGet = proto.getItem;
    proto.setItem = function (k, v) {
      const track = this === window.localStorage && TRACK.includes(k) && origGet.call(this, k) !== String(v);
      origSet.call(this, k, v);
      if (track) origSet.call(this, 'zuno.toolstamp.' + k, String(Date.now()));
    };
  } catch (e) { /* 저장소 차단 환경 */ }
})();
/* 3) 파일 저장 공통: window.zunoSave(파일들)
   - 아이폰·아이패드: 공유 시트로 (→ "이미지 저장" = 사진 앱 / "파일에 저장" = iCloud Drive). 여러 장도 한 번에
     Safari는 "누른 직후"에만 공유 시트를 허용 → 렌더링이 길어 막히면 [저장하기] 버튼을 띄워 한 번 더 누르게 함
   - 그 외(PC): 일반 다운로드
   files: [{ blob, name }] 또는 (blob, name). 결과: 'shared' | 'downloaded' | 'cancelled' | 'folder'(지정한 폴더에 저장) */
(() => {
  const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const download = async (list) => {
    for (const f of list) {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(f.blob); a.download = f.name;
      document.body.appendChild(a); a.click(); a.remove();
      const u = a.href; setTimeout(() => URL.revokeObjectURL(u), 4000);
      if (list.length > 1) await new Promise((r) => setTimeout(r, 250));
    }
    return 'downloaded';
  };
  const askTap = (list, files) => new Promise((resolve) => {
    const st = document.createElement('style');
    st.textContent = `.zs-back{position:fixed;inset:0;z-index:2147483600;background:rgba(0,0,0,.72);display:flex;align-items:center;justify-content:center;padding:24px}
.zs-card{width:100%;max-width:340px;background:#2C2C2C;border:1px solid #383637;border-radius:6px;padding:18px;color:#D9D9D9;font:15px/1.45 'Paperlogy',-apple-system,system-ui,sans-serif}
.zs-card b{display:block;margin-bottom:4px}.zs-card p{margin:0 0 14px;color:#8E8E8E;font-size:13px;word-break:break-all}
.zs-card button{width:100%;min-height:48px;border-radius:4px;border:1px solid #383637;background:transparent;color:#fff;font:inherit;font-weight:600}
.zs-card button.go{background:#7FFFD2;border-color:#7FFFD2;color:#0B0B0B;margin-bottom:8px}`;
    const back = document.createElement('div'); back.className = 'zs-back';
    back.innerHTML = `<div class="zs-card"><b>${list.length > 1 ? list.length + '개 파일 준비됨' : '파일 준비됨'}</b><p></p><button class="go">사진 · 파일에 저장</button><button class="no">닫기</button></div>`;
    back.querySelector('p').textContent = list.map((f) => f.name).join(', ');
    const close = (v) => { back.remove(); st.remove(); resolve(v); };
    back.querySelector('.go').onclick = async () => {
      try { await navigator.share({ files }); close('shared'); }
      catch (e) { if (e && e.name === 'AbortError') close('cancelled'); else { close(await download(list)); } }
    };
    back.querySelector('.no').onclick = () => close('cancelled');
    document.head.appendChild(st); document.body.appendChild(back);
  });
  window.zunoSave = async (a, name) => {
    const list = a instanceof Blob ? [{ blob: a, name }] : a;
    if (!list || !list.length) return 'cancelled';
    if (window.zunoFolder && document.getElementById('saveDir')) { const r = await window.zunoFolder.write(list); if (r) return r; }
    if (isIOS() && navigator.canShare) {
      const files = list.map((f) => new File([f.blob], f.name, { type: f.blob.type || 'application/octet-stream' }));
      if (navigator.canShare({ files })) {
        try { await navigator.share({ files }); return 'shared'; }
        catch (e) {
          if (e && e.name === 'AbortError') return 'cancelled';
          return askTap(list, files); // 누른 직후가 지나서 막힘 → 버튼으로 한 번 더
        }
      }
    }
    return download(list);
  };
})();
/* 3-1) 저장 폴더: 이 PC 에서 고른 폴더에 바로 저장 (크롬·엣지만). <div id="saveDir"></div> 가 있는 도구에서만 씀
   폴더는 PC 마다 따로 기억(IndexedDB)하고 동기화하지 않음. 브라우저 규칙상 경로를 글자로 지정할 수는 없어서 처음 한 번 골라야 함 */
(() => {
  if (!('showDirectoryPicker' in window)) return;
  const db = () => new Promise((res, rej) => { const r = indexedDB.open('zuno-savedir', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const kv = async (mode, fn) => { const d = await db(); return new Promise((res, rej) => { const q = fn(d.transaction('kv', mode).objectStore('kv')); q.onsuccess = () => { res(q.result); d.close(); }; q.onerror = () => { rej(q.error); d.close(); }; }); };
  let dir = null, note = '';
  const loaded = kv('readonly', (s) => s.get('dir')).then((h) => { dir = h || null; }).catch(() => {});
  const exists = async (n) => { try { await dir.getFileHandle(n); return true; } catch (e) { if (e.name === 'NotFoundError') return false; throw e; } };
  const render = () => {
    const el = document.getElementById('saveDir'); if (!el) return;
    el.hidden = false; el.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;gap:6px;font-size:12px';
    el.innerHTML = '<span style="flex:1;min-width:110px;word-break:break-all"></span><button type="button" data-a="pick" class="btn ghost" style="width:auto;font-size:12px;padding:6px 10px"></button><button type="button" data-a="off" class="btn ghost" style="width:auto;font-size:12px;padding:6px 10px">해제</button><span data-n style="flex-basis:100%;color:#FFB86B"></span>';
    el.firstChild.textContent = dir ? `저장 폴더: ${dir.name}` : '저장 폴더: 다운로드';
    const pick = el.querySelector('[data-a=pick]'), off = el.querySelector('[data-a=off]'), n = el.querySelector('[data-n]');
    pick.textContent = dir ? '바꾸기' : '폴더 고르기'; off.hidden = !dir; if (!dir) off.style.display = 'none';
    n.textContent = note; if (!note) n.style.display = 'none';
    pick.onclick = async () => {
      try { dir = await window.showDirectoryPicker({ id: 'zuno-logo', mode: 'readwrite', startIn: 'desktop' }); note = ''; await kv('readwrite', (s) => s.put(dir, 'dir')); }
      catch (e) { if (e.name !== 'AbortError') note = '폴더를 지정하지 못했어요: ' + e.name; }
      render();
    };
    off.onclick = async () => { dir = null; note = ''; await kv('readwrite', (s) => s.delete('dir')).catch(() => {}); render(); };
  };
  window.zunoFolder = {
    get name() { return dir ? dir.name : ''; },
    /* 저장 권한 확인. 허용 창은 버튼을 누른 직후에만 뜨므로, 오래 걸리는 내보내기는 시작할 때 먼저 부름 */
    async ready() {
      await loaded; if (!dir) return false;
      const o = { mode: 'readwrite' };
      try { return (await dir.queryPermission(o)) === 'granted' || (await dir.requestPermission(o)) === 'granted'; } catch (e) { return false; }
    },
    /* 폴더에 저장. 폴더가 없거나 못 쓰면 null → 일반 다운로드로 넘어감 */
    async write(list) {
      await loaded; if (!dir) return null;
      if (!(await this.ready())) { note = '폴더 사용이 허용되지 않아서 다운로드로 저장했어요.'; render(); return null; }
      try {
        for (const f of list) {
          let n = f.name;
          if (await exists(n) && !confirm(`${dir.name} 폴더에 ${n} 파일이 이미 있어요.\n\n확인 = 덮어쓰기\n취소 = 번호를 붙여서 따로 저장`)) {
            const m = n.match(/^(.*?)(\.[^.]+)?$/); let k = 2;
            while (await exists(n = `${m[1]} (${k})${m[2] || ''}`)) k++;
          }
          const w = await (await dir.getFileHandle(n, { create: true })).createWritable();
          try { await w.write(f.blob); await w.close(); } catch (e) { await w.abort().catch(() => {}); throw e; }
        }
        note = ''; render(); return 'folder';
      } catch (e) { note = `폴더에 저장하지 못해서 다운로드로 저장했어요 (${e.name}).`; render(); return null; }
    },
  };
  const go = () => loaded.then(render);
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', go) : go();
})();
(() => {
  if (!/\/tools\/[^/]*$/.test(location.pathname)) return;
  // 앱 화면 안(하단바가 있는 iframe)에서는 홈 버튼이 필요 없음
  try { if (window.self !== window.top) return; } catch (e) { return; }
  const css = `
.zuno-home{position:fixed;z-index:2147483000;right:calc(12px + env(safe-area-inset-right,0px));bottom:calc(12px + env(safe-area-inset-bottom,0px));
  display:inline-flex;align-items:center;gap:6px;height:40px;padding:0 14px;border-radius:999px;
  background:rgba(44,44,44,.92);border:1px solid #7FFFD2;color:#fff;text-decoration:none;
  font:600 13px/1 'Paperlogy',-apple-system,system-ui,sans-serif;letter-spacing:.02em;
  -webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);box-shadow:0 4px 18px rgba(0,0,0,.5)}
.zuno-home:hover{background:#2A5345}
.zuno-home:focus-visible{outline:2px solid #8E8E8E;outline-offset:2px}
@media print{.zuno-home{display:none!important}}`;
  const st = document.createElement('style');
  st.textContent = css;
  document.head.appendChild(st);
  const a = document.createElement('a');
  a.className = 'zuno-home';
  a.href = '../';
  a.textContent = '← 홈';
  a.setAttribute('aria-label', 'ZUNO 앱 홈으로');
  const add = () => document.body.appendChild(a);
  document.body ? add() : addEventListener('DOMContentLoaded', add);
})();

/* 4) 공통 뉴모피즘 스타일: 도구 자체 <style> 뒤에 붙여서 덮어씀 */
(() => {
  const src = document.currentScript?.src || location.href;
  const go = () => {
    if (document.getElementById('zuno-neu')) return;
    const l = document.createElement('link');
    l.id = 'zuno-neu'; l.rel = 'stylesheet'; l.href = new URL('neu.css', src).href;
    document.head.appendChild(l);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
})();

/* 5) 클릭음: 앱 본체(src/click.ts)와 같은 소리. 설정 'zuno.click' = '0' 이면 끔 */
(() => {
  let ctx = null;
  const on = () => { try { return localStorage.getItem('zuno.click') !== '0'; } catch (e) { return true; } };
  const tick = () => {
    if (!on()) return;
    try {
      ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
      if (ctx.state === 'suspended') ctx.resume();
      const c = ctx, t = c.currentTime, o = c.createOscillator(), g = c.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(3400, t); o.frequency.exponentialRampToValueAtTime(2200, t + 0.018);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.07, t + 0.0015); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.026);
      o.connect(g).connect(c.destination); o.start(t); o.stop(t + 0.03);
      const n = c.createBuffer(1, Math.floor(c.sampleRate * 0.012), c.sampleRate), d = n.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3);
      const src = c.createBufferSource(), hp = c.createBiquadFilter(), ng = c.createGain();
      src.buffer = n; hp.type = 'highpass'; hp.frequency.value = 4500; ng.gain.value = 0.05;
      src.connect(hp).connect(ng).connect(c.destination); src.start(t);
    } catch (e) { /* 오디오 막힘 */ }
  };
  document.addEventListener('pointerdown', (e) => {
    const el = e.target && e.target.closest && e.target.closest('button, a[href], label.btn, .btn, .chip, [role="button"], summary');
    if (el && !el.disabled) tick();
  }, { capture: true, passive: true });
})();
