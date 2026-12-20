import { AppHeader } from './common';
import { toast } from '../store';
import spvsLogo from '../assets/supervision-logo.png';
import zuno3d from '../assets/zuno-3d.png';
import zuno3dOn from '../assets/zuno-3d-on.png';
import igIcon from '../assets/ig-icon.png';

/** ACE 탭 (CLUB ACE): 클럽 공연용 도구. 순서 = AutoText · DJ LOGO · DJ 인스타 · 3D 로고 · ACE 인풋 · SPVS 보고서
 *  컴퓨터: 4:3 큰 타일 여러 줄 / 폰: 낮은 가로 타일로 여섯 개가 한 화면에 */
type Item = { href?: string; title: string; sub: string; art: 'input' | 'logo' | 'spvs' | 'text' | 'dj' | 'ig' };
const ITEMS: Item[] = [
  { href: '/club/autotext', title: 'AutoText', sub: '전광 문구 · 사진 송출 (OBS → NDI)', art: 'text' },
  { href: '/club/djlogo', title: 'DJ LOGO', sub: 'DJ 프레임 로고 PNG (1700×350 · 프리셋)', art: 'dj' },
  { href: '/club/insta', title: 'DJ 인스타', sub: '인스타 배지 영상 · 글씨만 바꿔서 알파', art: 'ig' },
  { href: '/club/logo', title: '3D 로고', sub: '메탈 로고 루프 영상 · 알파', art: 'logo' },
  { href: '/club/input', title: 'ACE 인풋', sub: '인풋맵 4416×2164 · 가이드 · 보더 라인', art: 'input' },
  { href: '/club/report', title: 'SPVS 보고서', sub: '근무일지 · 보고서 PDF', art: 'spvs' },
];

/** DJ LOGO 아이콘: DJ 컨트롤러 (양쪽 플래터 + 가운데 믹서 · 패드 · 페이더), 민트 라인 */
const WAVE = [4.5, 6, 10.5, 21.5, 15, 30, 15, 21.5, 10.5, 6, 4.5];
function DjIcon() {
  return (
    <svg class="dj-icon" viewBox="8 15 76 59" aria-label="DJ">
      <path d="M15.5 50 V47 A30.5 30.5 0 0 1 76.5 47 V50 H71.5 V47 A25.5 25.5 0 0 0 20.5 47 V50 Z" fill="currentColor" />
      <rect x="15.5" y="45.5" width="7.5" height="24.5" rx="3" fill="currentColor" />
      <rect x="9.5" y="48.7" width="4.5" height="18.1" rx="2.2" fill="currentColor" />
      <rect x="69" y="45.5" width="7.5" height="24.5" rx="3" fill="currentColor" />
      <rect x="78" y="48.7" width="4.5" height="18.1" rx="2.2" fill="currentColor" />
      {WAVE.map((h, i) => <rect key={i} x={25.7 + i * 3.82} y={57.8 - h / 2} width="2.2" height={h} rx="1.1" fill="currentColor" />)}
    </svg>
  );
}

/** ACE 인풋 아이콘: 인풋맵 면 배치 */
const MAP = [[14, 13, 15, 6], [30, 10, 30, 11], [61, 13, 15, 6], [19, 22.5, 25, 4], [46, 22.5, 25, 4], [19, 28, 25, 4], [46, 28, 25, 4], [30, 33.5, 30, 11], [61, 37, 16, 6], [1, 48, 88, 3], [14, 52.5, 62, 3], [26, 57, 38, 3]];
function InputIcon() {
  return (
    <svg class="dj-icon" viewBox="0 8 90 54" aria-label="ACE 인풋맵" fill="currentColor">
      {MAP.map(([x, y, w, h], i) => <rect key={i} x={x} y={y} width={w} height={h} rx="0.8" />)}
    </svg>
  );
}

function Art({ art }: { art: Item['art'] }) {
  if (art === 'input') return <InputIcon />;
  if (art === 'dj') return <DjIcon />;
  if (art === 'text') return <span class="zuno-text-logo">ZUNO TEXT</span>;
  if (art === 'logo') return <span class="logo3d-wrap"><img class="logo3d" src={zuno3d} alt="ZUNO 3D" /><img class="logo3d on" src={zuno3dOn} alt="" /></span>;
  if (art === 'ig') return <img class="ig-icon tint" src={igIcon} alt="Instagram" />;
  if (art === 'spvs') return <img class="spvs-logo tint" src={spvsLogo} alt="SUPERVISION" />;
  return <span class="club-word">Aa</span>;
}

export function Club() {
  return (
    <div class="screen has-header">
      <AppHeader title="ACE" />
      <div class="club-grid">
        {ITEMS.map((it) => (
          <a key={it.title} class={'club-tile' + (it.href ? '' : ' soon')} href={it.href ? '#' + it.href : undefined}
            onClick={it.href ? undefined : (e) => { e.preventDefault(); toast('준비 중이에요'); }}>
            <div class="club-art"><Art art={it.art} /></div>
            <div class="club-txt">
              <div class="club-title">{it.title}{!it.href && <span class="club-soon">준비 중</span>}</div>
              <div class="club-sub">{it.sub}</div>
            </div>
          </a>
        ))}
      </div>
    </div>
  );
}
