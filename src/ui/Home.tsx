import { AppHeader, Icon } from './common';
import { state, useStore } from '../store';

/** 홈: 큰 16:9 타일로 행사 · 클럽 들어가기 */
export function Home() {
  useStore();
  const n = state.projects.filter((p) => !p.deletedAt).length;
  const items: { href: string; title: string; sub: string; ic: 'folder' | 'club' }[] = [
    { href: '/projects', title: '행사', sub: `LED 가이드 · Border · 큐시트 · ${n}개`, ic: 'folder' },
    { href: '/club', title: '클럽', sub: '3D 로고 · SPVS 보고서 · AutoText', ic: 'club' },
  ];
  return (
    <div class="screen has-header">
      <AppHeader title="홈" />
      <div class="club-grid">
        {items.map((it) => (
          <a key={it.href} class="club-tile" href={'#' + it.href}>
            <div class="club-art"><span class="club-ic"><Icon name={it.ic} /></span></div>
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
