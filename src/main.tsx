import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { registerSW } from 'virtual:pwa-register';

import './theme.css';
import { startClickSound } from './click';
startClickSound();

import { state, set, useStore, applyAccent, answer, createProject, newBorderSet, addBorder, updateBorder, defaultBorderName, uid, toast, getLed, getBorder, getProject, ACE_ID } from './store';
import { loadAll, requestPersist } from './db';
import { isUnlocked } from './lock';
import { loadGuideFonts } from './render';
import { restoreSyncMeta, needsBackup } from './sync';
import { startAutoSync, handleDriveRedirect, isLinked } from './gdrive';
import { startCloud, onFirebaseHost } from './cloud';

// 구글 로그인(아이폰 리디렉션)에서 돌아온 경우: 라우터가 주소를 읽기 전에 토큰부터 처리
handleDriveRedirect();
import { createSample } from './sample';
import { ensureAce } from './ace';
import { Icon, CalcBar } from './ui/common';
import { Lock } from './ui/Lock';
import { Projects, ProjectView } from './ui/Projects';
import { BorderEditor } from './ui/BorderEditor';
import { Club } from './ui/Club';
import { Home } from './ui/Home';
import { ToolFrame } from './ui/ToolFrame';
import { InputGuide } from './ui/InputGuide';
import { OutputGuide } from './ui/OutputGuide';
import { Recent } from './ui/Recent';
import { Menu } from './ui/Menu';
import { Favs } from './ui/Favs';

/* ---------- 서비스 워커: 새 버전이 있으면 배너 ---------- */
let updateSW: ((reload?: boolean) => Promise<void>) | undefined;
/* firebaseapp.com 주소는 로그인 창 전용: 앱 캐시(서비스 워커)를 지우고 진짜 앱 주소로 보냄 */
const loginHelperHost = location.hostname.endsWith('.firebaseapp.com');
if (loginHelperHost) {
  navigator.serviceWorker?.getRegistrations().then((rs) => Promise.all(rs.map((r) => r.unregister()))).finally(() => {
    if (!location.pathname.startsWith('/__/')) location.replace('https://zuno-workspace.web.app/' + location.hash);
    else location.reload();
  });
}
if ('serviceWorker' in navigator && import.meta.env.PROD && !loginHelperHost) {
  updateSW = registerSW({
    onNeedRefresh() { set({ updateReady: true }); },
    onRegisteredSW(_url, reg) {
      // 앱이 열려 있는 동안 1시간마다 업데이트 확인 (온라인일 때만)
      if (reg) setInterval(() => { if (navigator.onLine) reg.update().catch(() => {}); }, 60 * 60 * 1000);
    },
  });
}

addEventListener('online', () => set({ online: true }));
addEventListener('offline', () => set({ online: false }));

function useRoute() {
  const [h, setH] = useState(location.hash.slice(1) || '/');
  useEffect(() => {
    const f = () => { setH(location.hash.slice(1) || '/'); window.scrollTo(0, 0); };
    addEventListener('hashchange', f);
    return () => removeEventListener('hashchange', f);
  }, []);
  return h;
}

/** 예전 따로 쓰던 Border Maker(tools/border-maker.html) 설정을 프로젝트 안 보더 묶음으로 한 번만 옮김 */
function importOldBorderMaker() {
  try {
    if (localStorage.getItem('zuno.borderImported')) return;
    const raw = localStorage.getItem('borderMaker.v3');
    localStorage.setItem('zuno.borderImported', '1');
    if (!raw) return;
    const o = JSON.parse(raw);
    if (!o || !Array.isArray(o.wins) || !o.wins.length) return;
    const p = createProject('이전 Border Maker');
    const b = newBorderSet(p.id);
    b.W = o.W || 1920; b.H = o.H || 1080; b.follow = false;
    b.name = '이전 Border';
    b.layers = [{
      id: uid(), name: '레이어 1', visible: true,
      wins: o.wins.map((w: any) => ({ t: w.t === 'block' ? 'block' : 'hole', x: +w.x || 0, y: +w.y || 0, w: +w.w || 1, h: +w.h || 1, b: +w.b || 0, f: +w.f || 0, r: +w.r || 0 })),
      dir: ['center', 'out', 'in'].includes(o.dir) ? o.dir : 'center', curve: ['gauss', 'smooth', 'linear'].includes(o.curve) ? o.curve : 'gauss',
      edgeOpen: o.edgeOpen !== false, mode: o.mode === 'matte' ? 'matte' : 'overlay', color: o.color || '#000000',
      opacity: typeof o.opacity === 'number' ? o.opacity : 100, invert: !!o.invert,
    }];
    addBorder(b);
  } catch { /* 저장소 차단 등 */ }
}

/** 바깥 화면 경로: 홈 · 행사 목록 · ACE · 더보기 첫 화면 */
const OUTER = /^\/?(projects|club|menu)?\/?$/;
/** 내용 맨 아래가 하단바 위에 들어오면 문서 스크롤을 잠금 (아이폰용으로 문서를 화면보다 길게 잡아 둔 여분 때문에 살짝 스크롤되는 것도 막음) */
function fitLock(outer: boolean) {
  const html = document.documentElement;
  if (!outer) { html.classList.remove('fit-lock'); return; }
  requestAnimationFrame(() => {
    const sc = document.querySelector('.screen');
    const bar = document.querySelector('.tabbar') as HTMLElement | null;
    if (!sc) return;
    let bottom = 0;
    for (const c of Array.from(sc.children)) bottom = Math.max(bottom, c.getBoundingClientRect().bottom + scrollY);
    const side = bar && bar.getBoundingClientRect().width < innerWidth / 2 && bar.getBoundingClientRect().height > innerHeight / 2; // PC 왼쪽 세로 바
    const limit = innerHeight - (bar && !side ? bar.getBoundingClientRect().height : 0);
    const fits = bottom <= limit + 2;
    html.classList.toggle('fit-lock', fits);
    if (fits && scrollY) scrollTo(0, 0);
  });
}

/** ACE 탭 → 인풋: 없으면 만들고 프로젝트 화면으로 */
function AceInput() {
  useEffect(() => { ensureAce(); }, []);
  return getProject(ACE_ID) ? <ProjectView id={ACE_ID} /> : null;
}

function App() {
  const s = useStore();
  const [unlocked, setUnlocked] = useState<boolean | null>(null);
  const route = useRoute();

  useEffect(() => { isUnlocked().then(setUnlocked); }, []);
  // 바깥 화면(홈 · 행사 목록 · ACE · 더보기): 내용이 한 화면에 다 들어가면 위아래 스크롤을 막음
  useEffect(() => { fitLock(OUTER.test(route)); });
  useEffect(() => { const f = () => fitLock(OUTER.test(location.hash.replace(/^#/, '') || '/')); addEventListener('resize', f); return () => removeEventListener('resize', f); }, []);

  if (unlocked === null || !s.ready) return null;
  if (!unlocked) return <Lock onUnlock={() => setUnlocked(true)} />;

  const parts = route.split('/').filter(Boolean);
  let page;
  let tab = 'projects';
  if (parts[0] === 'project' && parts[1]) page = <ProjectView id={parts[1]} key={parts[1]} />;
  else if (parts[0] === 'led' && parts[1]) {
    page = parts[2] === 'out' ? <OutputGuide id={parts[1]} key={parts[1] + 'o'} /> : <InputGuide id={parts[1]} key={parts[1] + 'i'} />;
  }
  else if (parts[0] === 'border' && parts[1]) page = <BorderEditor id={parts[1]} key={parts[1]} />;
  else if (parts[0] === 'club' && parts[1] === 'logo' || parts[0] === 'logo') { page = <ToolFrame src="tools/metal-logo.html" title="3D 로고" back="/club" />; tab = 'club'; }
  else if (parts[0] === 'club' && parts[1] === 'insta') { page = <ToolFrame src="tools/dj-insta.html" title="DJ 인스타" back="/club" />; tab = 'club'; }
  else if (parts[0] === 'club' && parts[1] === 'djlogo') { page = <ToolFrame src="tools/dj-logo.html" title="DJ LOGO" back="/club" />; tab = 'club'; }
  else if (parts[0] === 'club' && parts[1] === 'autotext') { page = <ToolFrame src="tools/autotext/panel.html" title="AutoText" back="/club" />; tab = 'club'; }
  else if (parts[0] === 'club' && parts[1] === 'report' || parts[0] === 'report') { page = <ToolFrame src="tools/worklog.html" title="SPVS 보고서" back="/club" />; tab = 'club'; }
  else if (parts[0] === 'club' && parts[1] === 'input') { page = <AceInput />; tab = 'club'; }
  else if (parts[0] === 'club') { page = <Club />; tab = 'club'; }
  else if (parts[0] === 'tool' && parts[1] === 'cuesheet') { page = <ToolFrame src="tools/cuesheet.html" title="큐시트 메이커" back="/menu" />; tab = 'menu'; }
  else if (parts[0] === 'tool' && parts[1] === 'previz') page = <ToolFrame src="tools/stage-previz.html" title="STAGE PREVIZ" back="/projects" />;
  else if (parts[0] === 'tool' && parts[1] === 'framedelay') { page = <ToolFrame src="tools/frame-delay.html" title="프레임 딜레이 테스트" back="/menu" />; tab = 'menu'; }
  else if (parts[0] === 'recent') { page = <Recent />; tab = 'menu'; }
  else if (parts[0] === 'menu') { page = <Menu sub={parts[1]} />; tab = 'menu'; }
  else if (parts[0] === 'projects') page = <Projects />;
  else { page = <Home />; tab = 'home'; }

  if ((parts[0] === 'project' ? parts[1] : parts[0] === 'led' ? getLed(parts[1])?.projectId : parts[0] === 'border' ? getBorder(parts[1])?.projectId : '') === ACE_ID) tab = 'club';

  // 하단바: 홈 / 행사(프로젝트: LED 가이드·Border·큐시트) / ACE(CLUB ACE: 3D 로고 · SPVS 보고서 · AutoText) / 더보기
  const tabs: [string, string, 'home' | 'folder' | 'club' | 'doc' | 'more' | 'ace' | 'spvs', string][] = [
    ['home', '/', 'home', '홈'], ['projects', '/projects', 'spvs', '행사'], ['club', '/club', 'ace', 'ACE'],
    ['menu', '/menu', 'more', '더보기'],
  ];

  return (
    <>
      {page}
      <nav class="tabbar">
        {tabs.map(([k, href, ic, label]) => (
          <a key={k} href={'#' + href} class={tab === k ? 'on' : ''}><span class="tab-ic"><Icon name={ic} />{k === 'menu' && !onFirebaseHost() && !isLinked() && needsBackup() && <i class="dot" />}</span>{label}</a>
        ))}
        <Favs route={route} />
      </nav>
      {s.updateReady && (
        /* 하단 토스트 (상단은 다이내믹 아일랜드 근처라 잘 안 눌림). 토스트 전체를 눌러도 새로고침 */
        <div class="update-toast" role="button" onClick={() => { updateSW?.(true); setTimeout(() => location.reload(), 1500); }}>
          <div class="grow small"><b>새 버전이 있어요</b><br /><span class="muted">눌러서 새로고침 · 데이터는 그대로</span></div>
          <span class="btn primary">새로고침</span>
          <button class="btn icon ghost" aria-label="닫기" onClick={(e) => { e.stopPropagation(); set({ updateReady: false }); }}>✕</button>
        </div>
      )}
      {s.ask && (
        <div class="modal" onClick={() => answer(false)}>
          <div class="modal-box" onClick={(e) => e.stopPropagation()}>
            <div style="white-space:pre-line">{s.ask.msg}</div>
            <div class="row" style="margin-top:16px">
              {!s.ask.info && <button class="btn grow" onClick={() => answer(false)}>취소</button>}
              <button class={'btn grow ' + (s.ask.info ? 'primary' : 'danger-fill')} onClick={() => answer(true)}>{s.ask.ok}</button>
            </div>
          </div>
        </div>
      )}
      <CalcBar />
      {s.toast && <div class="toast">{s.toast}</div>}
      {s.saveFallback && (
        <div class="fallback">
          <div class="row"><div class="grow small"><b>{s.saveFallback.type.startsWith('video') ? '최근 탭에서 "저장"을 다시 눌러 공유 → "비디오 저장"' : '이미지를 길게 눌러 "사진에 저장"'}</b><br /><span class="mono muted">{s.saveFallback.name}</span></div>
            <button class="btn" onClick={() => { URL.revokeObjectURL(s.saveFallback!.url); set({ saveFallback: null }); }}>닫기</button></div>
          {s.saveFallback.type.startsWith('video')
            ? <video src={s.saveFallback.url} controls playsInline loop muted autoPlay style="flex:1;min-height:0;width:100%" />
            : <img src={s.saveFallback.url} alt={s.saveFallback.name} />}
        </div>
      )}
    </>
  );
}

async function boot() {
  try {
    const d = await loadAll();
    Object.assign(state, { projects: d.projects, leds: d.leds, borders: d.borders, settings: d.settings, exportsMeta: d.exportsMeta });
    applyAccent();
    // 첫 실행: 샘플 프로젝트 1개
    if (d.fresh && d.projects.length === 0) createSample();
    requestPersist();
    await restoreSyncMeta();
    importOldBorderMaker();
    // Border 기본 이름 → 기준LED이름_Border (예전 "보더 1", "Border 1", "프로젝트명_Border 2")
    for (const b of state.borders) {
      const pn = (state.projects.find((p) => p.id === b.projectId)?.name || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const m = /^(?:보더|Border)\s*(\d+)$/.exec(b.name || '') || (pn ? new RegExp(`^${pn}_Border(?:\\s+(\\d+))?$`).exec(b.name || '') : null);
      if (!m) continue;
      const nn = defaultBorderName(b.projectId, +(m[1] || 1), b.showId);
      if (nn !== b.name) updateBorder(b.id, (x) => { x.name = nn; });
    }
  } catch (e) {
    console.error(e);
    alert('저장소를 열 수 없습니다. 개인정보 보호 모드인지 확인하세요.');
  }
  set({ ready: true });
  loadGuideFonts().then(() => set({ fontsReady: state.fontsReady + 1 }));
  // 새 주소(Firebase): 실시간 클라우드 동기화. 예전 주소(GitHub Pages)에선 이전용으로 드라이브 동기화만 유지
  if (onFirebaseHost()) startCloud(); else startAutoSync();
}

render(<App />, document.getElementById('app')!);
boot();
