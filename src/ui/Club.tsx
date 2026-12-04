import { AppHeader } from './common';
import { toast } from '../store';
import { DEFAULT_LOGO_URL } from '../render';
import spvsLogo from '../assets/supervision-logo.png';
import igIcon from '../assets/ig-icon.png';

/** ACE 탭 (CLUB ACE): 클럽 공연용 도구. 순서 = AutoText · DJ LOGO · DJ 인스타 · 3D 로고 · SPVS 보고서
 *  컴퓨터: 4:3 큰 타일 여러 줄 / 폰: 낮은 가로 타일로 다섯 개가 한 화면에 */
type Item = { href?: string; title: string; sub: string; art: 'logo' | 'spvs' | 'text' | 'dj' | 'ig' };
const ITEMS: Item[] = [
  { href: '/club/autotext', title: 'AutoText', sub: '전광 문구 · 사진 송출 (OBS → NDI)', art: 'text' },
  { href: '/club/djlogo', title: 'DJ LOGO', sub: 'DJ 프레임 로고 PNG (1700×350 · 프리셋)', art: 'dj' },
  { href: '/club/insta', title: 'DJ 인스타', sub: '인스타 배지 영상 · 글씨만 바꿔서 알파', art: 'ig' },
  { href: '/club/logo', title: '3D 로고', sub: '메탈 로고 루프 영상 · 알파', art: 'logo' },
  { href: '/club/report', title: 'SPVS 보고서', sub: '근무일지 · 보고서 PDF', art: 'spvs' },
];

function Art({ art }: { art: Item['art'] }) {
  if (art === 'logo') return <img class="tint" src={DEFAULT_LOGO_URL} alt="" />;
  if (art === 'ig') return <img class="ig-icon tint" src={igIcon} alt="Instagram" />;
  if (art === 'spvs') return <img class="spvs-logo tint" src={spvsLogo} alt="SUPERVISION" />;
  return <span class="club-word">{art === 'text' ? 'Aa' : 'DJ'}</span>;
}

export function Club() {
  return (
    <div class="screen has-header">
      <AppHeader title="ACE" />
      <div class="club-grid">
        {ITEMS.map((it) => (
          <a key={it.title} class={'club-tile' + (it.href ? '' : ' soon')} href={it.href ? '#' + it.href : undefined}
            onClick={it.href ? undefined : (e) => { e.preventDefault(); toast('DJ 인스타는 준비 중이에요'); }}>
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
