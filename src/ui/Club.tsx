import { AppHeader } from './common';
import { DEFAULT_LOGO_URL } from '../render';
import spvsLogo from '../assets/supervision-logo.png';

/** ACE 탭 (CLUB ACE): 클럽 공연용 도구 모음 (3D 로고 · SPVS 보고서 · AutoText. 기능은 계속 추가)
 *  16:9 큰 타일. 컴퓨터는 여러 줄, 폰은 한 줄에 하나 */
type Item = { href: string; title: string; sub: string; art: 'logo' | 'spvs' | 'text' | 'dj' };
const ITEMS: Item[] = [
  { href: '/club/logo', title: '3D 로고', sub: '메탈 로고 루프 영상 · 알파', art: 'logo' },
  { href: '/club/report', title: 'SPVS 보고서', sub: '근무일지 · 보고서 PDF', art: 'spvs' },
  { href: '/club/djlogo', title: 'DJ LOGO', sub: 'DJ 프레임 로고 PNG (1700×350 · 프리셋)', art: 'dj' },
  { href: '/club/autotext', title: 'AutoText', sub: '전광 문구 · 사진 송출 (OBS → NDI)', art: 'text' },
];

export function Club() {
  return (
    <div class="screen has-header">
      <AppHeader title="ACE" />
      <div class="club-grid">
        {ITEMS.map((it) => (
          <a key={it.href} class="club-tile" href={'#' + it.href}>
            <div class="club-art">
              {it.art === 'logo' ? <img src={DEFAULT_LOGO_URL} alt="" /> : it.art === 'text' ? <span class="club-word">Aa</span> : it.art === 'dj' ? <span class="club-word">DJ</span> : <img class="spvs-logo" src={spvsLogo} alt="SUPERVISION" />}
            </div>
            <div class="club-txt">
              <div class="club-title">{it.title}</div>
              <div class="club-sub">{it.sub}</div>
            </div>
          </a>
        ))}
      </div>
    </div>
  );
}
