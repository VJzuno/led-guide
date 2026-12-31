import { useEffect, useState } from 'preact/hooks';
import { getProject, getLed, toast } from '../store';

/** 즐겨찾기: 컴퓨터에서 기능(타일·목록)을 우클릭하면 왼쪽 바 '더보기' 아래에 넣고 뺌
 *  - 이 컴퓨터(브라우저)에만 저장. 기기 동기화 목록(tools.ts)에 일부러 안 넣음 → PC마다 따로 */
const KEY = 'zuno.favs', EV = 'zuno-favs';
const PC = '(min-width: 1024px)';

const load = (): string[] => { try { const a = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(a) ? a.filter((x) => typeof x === 'string') : []; } catch { return []; } };
const save = (a: string[]) => { try { localStorage.setItem(KEY, JSON.stringify(a)); } catch { /* ignore */ } dispatchEvent(new Event(EV)); };

/** 주소 → [이름, 아이콘 선] */
const TOOLS: Record<string, [string, string]> = {
  '/club/autotext': ['AutoText', 'M5 6V4h14v2M12 4v16M9 20h6'],
  '/club/djlogo': ['DJ LOGO', 'M4 15v-3a8 8 0 0 1 16 0v3M4 14h3v6H5a1 1 0 0 1-1-1zM20 14h-3v6h2a1 1 0 0 0 1-1z'],
  '/club/insta': ['DJ 인스타', 'M7 3h10a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM17.5 6.5h.01'],
  '/club/logo': ['3D 로고', 'M12 3l8 4.5v9L12 21l-8-4.5v-9zM12 12l8-4.5M12 12v9M12 12L4 7.5'],
  '/club/input': ['ACE 인풋', 'M8 4h8v5H8zM2 5h4v3H2zM18 5h4v3h-4zM4 12h16M8 15h8v5H8z'],
  '/club/report': ['SPVS 보고서', 'M7 3h7l5 5v12a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM14 3v5h5M9 13h6M9 17h6'],
  '/tool/previz': ['STAGE PREVIZ', 'M3 5h18v9H3zM3 20l4-6M21 20l-4-6M7 20h10'],
  '/recent': ['최근 파일', 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2'],
  '/menu/trash': ['휴지통', 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5'],
  '/menu/backup': ['동기화', 'M4 12a8 8 0 0 1 14-5l2 2M20 4v5h-5M20 12a8 8 0 0 1-14 5l-2-2M4 20v-5h5'],
  '/menu/settings': ['설정', 'M4 7h10M18 7h2M4 17h2M10 17h10M16 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM8 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z'],
  '/menu/about': ['About', 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5M12 8h.01'],
};
const FOLDER = 'M3 6a1 1 0 0 1 1-1h5l2 2h9a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z';
const GRID = 'M4 5h16v14H4zM4 12h16M9.3 5v14M14.6 5v14';
/** 지워진 행사·LED 는 null (목록에서 숨김. 복구하면 다시 보임) */
function info(href: string): [string, string] | null {
  if (TOOLS[href]) return TOOLS[href];
  const [, kind, id, side] = href.split('/');
  if (kind === 'project') { const p = getProject(id); return p && !p.deletedAt ? [p.name, FOLDER] : null; }
  if (kind === 'led') { const l = getLed(id); return l && !l.deletedAt ? [`${l.name} ${side === 'out' ? 'OUT' : 'IN'}`, GRID] : null; }
  return null;
}

export function Favs({ route }: { route: string }) {
  const [list, setList] = useState(load);
  const [menu, setMenu] = useState<{ href: string; x: number; y: number } | null>(null);

  useEffect(() => {
    const sync = () => setList(load());
    const onMenu = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.('a[href^="#/"]');
      const href = a?.getAttribute('href')?.slice(1);
      if (!href || !info(href) || !matchMedia(PC).matches) { setMenu(null); return; }
      e.preventDefault();
      setMenu({ href, x: Math.min(e.clientX, innerWidth - 220), y: Math.min(e.clientY, innerHeight - 90) });
    };
    const close = (e: Event) => { if (!(e.target as Element | null)?.closest?.('.fav-menu')) setMenu(null); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenu(null); };
    const away = () => setMenu(null);
    addEventListener(EV, sync); addEventListener('storage', sync);
    document.addEventListener('contextmenu', onMenu);
    document.addEventListener('pointerdown', close, true);
    addEventListener('keydown', esc); addEventListener('hashchange', away); addEventListener('blur', away); addEventListener('scroll', away, true);
    return () => {
      removeEventListener(EV, sync); removeEventListener('storage', sync);
      document.removeEventListener('contextmenu', onMenu);
      document.removeEventListener('pointerdown', close, true);
      removeEventListener('keydown', esc); removeEventListener('hashchange', away); removeEventListener('blur', away); removeEventListener('scroll', away, true);
    };
  }, []);

  const shown = list.map((href) => ({ href, i: info(href) })).filter((x) => x.i);
  const has = !!menu && list.includes(menu.href);
  const toggle = () => {
    if (!menu) return;
    const name = info(menu.href)?.[0] ?? '', now = load();
    save(has ? now.filter((h) => h !== menu.href) : [...now.filter((h) => h !== menu.href), menu.href]);
    toast(has ? `${name} 즐겨찾기에서 뺐어요` : `${name} 즐겨찾기에 넣었어요`);
    setMenu(null);
  };
  return (
    <>
      {shown.length > 0 && (
        <div class="favs" role="group" aria-label="즐겨찾기">
          {shown.map(({ href, i }) => (
            <a key={href} href={'#' + href} class={route === href ? 'on' : ''} title={i![0]}>
              <span class="tab-ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d={i![1]} /></svg></span>
              <span class="fav-name">{i![0]}</span>
            </a>
          ))}
        </div>
      )}
      {menu && (
        <div class="fav-menu" style={{ left: menu.x + 'px', top: menu.y + 'px' }} onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); }}>
          <div class="fav-menu-t">{info(menu.href)?.[0]}</div>
          <button onClick={toggle}>{has ? '☆ 즐겨찾기에서 빼기' : '★ 즐겨찾기에 넣기'}</button>
        </div>
      )}
    </>
  );
}
