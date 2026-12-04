import { AppHeader } from './common';
import aceLogo from '../assets/ace-logo-wide.png';
import spvsLogo from '../assets/supervision-logo.png';

/** 홈: 큰 버튼 두 개 (행사 · CLUB ACE). 이름은 위, 로고는 가운데. 설명 없음 */
export function Home() {
  const items = [
    { href: '/projects', title: '행사', logo: spvsLogo, cls: 'spvs', alt: 'SUPERVISION' },
    { href: '/club', title: 'CLUB ACE', logo: aceLogo, cls: 'ace', alt: 'CLUB ACE' },
  ];
  return (
    <div class="screen has-header">
      <AppHeader title="홈" />
      <div class="home-grid">
        {items.map((it) => (
          <a key={it.href} class={`home-card ${it.cls}`} href={'#' + it.href}>
            <div class="home-title">{it.title}</div>
            <div class="home-art"><img class="tint" src={it.logo} alt={it.alt} /></div>
          </a>
        ))}
      </div>
    </div>
  );
}
