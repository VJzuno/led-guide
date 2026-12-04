import { AppHeader } from './common';
import { state, useStore } from '../store';
import aceLogo from '../assets/ace-logo.png';
import spvsLogo from '../assets/supervision-logo.png';

/** 홈: 큰 카드 두 개 (행사 · ACE). 제목은 왼쪽 위, 할 수 있는 일은 왼쪽 아래 칩, 로고는 크게 */
export function Home() {
  useStore();
  const n = state.projects.filter((p) => !p.deletedAt).length;
  const items = [
    { href: '/projects', title: '행사', desc: '공연장 LED 가이드와 보더, 큐시트를 행사별로 관리해요.', count: `${n}개 행사`,
      chips: ['LED 가이드', 'Border', '큐시트'], logo: spvsLogo, cls: 'spvs', alt: 'SUPERVISION' },
    { href: '/club', title: 'ACE', desc: 'CLUB ACE 공연용 로고 영상, 보고서, 전광 문구 송출.', count: 'CLUB ACE',
      chips: ['3D 로고', 'SPVS 보고서', 'AutoText'], logo: aceLogo, cls: 'ace', alt: 'CLUB ACE' },
  ];
  return (
    <div class="screen has-header">
      <AppHeader title="홈" />
      <div class="home-hero">
        <h1>무엇을 열까요?</h1>
        <p>행사 준비는 <b>행사</b>, 클럽 공연은 <b>ACE</b>에서 시작해요.</p>
      </div>
      <div class="home-grid">
        {items.map((it) => (
          <a key={it.href} class={`home-card ${it.cls}`} href={'#' + it.href}>
            <div class="home-art"><img src={it.logo} alt={it.alt} /></div>
            <div class="home-top">
              <div class="home-count">{it.count}</div>
              <div class="home-title">{it.title}</div>
              <div class="home-desc">{it.desc}</div>
            </div>
            <div class="home-bottom">
              <div class="home-chips">{it.chips.map((c) => <span key={c}>{c}</span>)}</div>
              <span class="home-go">열기 →</span>
            </div>
          </a>
        ))}
      </div>
    </div>
  );
}
