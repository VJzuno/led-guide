/* 프레임 딜레이 테스트 영상(FrameSun) 추출: LED 가이드 캔버스 크기 그대로 (또는 면마다 하나씩)
 * 그리는 코드는 도구(public/tools/framesun.js)와 같은 파일을 씀 */
import type { Led, GuideKind } from './types';
import { safeName } from './layout';
import { layoutFor, deliver } from './export';
import { encodeProRes } from './prores';
import { getProject, showsOf, showKey } from './store';

type DrawFn = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, frame: number, fps: number, o?: { border?: boolean; label?: string }) => void;
let mod: Promise<{ drawFrameSun: DrawFn }> | null = null;
const load = () => (mod ||= import(/* @vite-ignore */ new URL('tools/framesun.js', location.origin + import.meta.env.BASE_URL).href));

export type SunLayout = 'canvas' | 'faces';
export const SUN_FPS = [60, 59.94, 50, 30, 25, 24] as const;

export async function exportFrameSun(l: Led, kind: GuideKind, fps: number, seconds: number, mode: SunLayout, onProgress: (p: number) => void) {
  const { drawFrameSun } = await load();
  await document.fonts?.load('800 100px Pretendard').catch(() => undefined);
  const lay = layoutFor(l, kind);
  const frames = Math.round(seconds * fps);
  // ProRes: 해상도 제한 없음 → LED 캔버스 크기 그대로
  const blob = await encodeProRes(lay.W, lay.H, fps, frames, (ctx, i) => {
    const w = ctx.canvas.width, h = ctx.canvas.height;
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h);
    if (mode === 'canvas') drawFrameSun(ctx, 0, 0, lay.W, lay.H, i, fps);
    else for (const f of lay.faces) drawFrameSun(ctx, f.x, f.y, f.w, f.h, i, fps, { label: f.face.name });
  }, onProgress);
  const name = `${safeName(showName(l))}_${String(fps).replace('.', '_')}fps_ProRes.mov`;
  await deliver(blob, name);
}

/** 파일 이름용 공연명 (기본 이름 "공연 1"이면 프로젝트명) */
function showName(l: Led) {
  const p = getProject(l.projectId);
  if (!p) return l.name;
  const sid = showKey(p, l.showId);
  const sh = showsOf(p).find((s) => s.id === sid);
  return sh && !/^공연\s*\d+$/.test(sh.name) ? sh.name : p.name;
}
