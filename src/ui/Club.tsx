import { AppHeader } from './common';

/** 클럽 탭: 클럽 공연용 도구 모음 (3D 로고 · SPVS 보고서. 기능은 계속 추가) */
const ITEMS: [string, string, string][] = [
  ['/club/logo', '3D 로고', '메탈 로고 루프 영상 · 알파'],
  ['/club/report', 'SPVS 보고서', '근무일지 · 보고서 PDF'],
];

export function Club() {
  return (
    <div class="screen has-header">
      <AppHeader title="클럽" />
      <div class="card">
        {ITEMS.map(([href, t, d]) => (
          <a key={href} class="list-item" href={'#' + href}>
            <div class="grow"><div style="font-weight:600">{t}</div><div class="small muted">{d}</div></div>
            <span class="muted">›</span>
          </a>
        ))}
      </div>
    </div>
  );
}
