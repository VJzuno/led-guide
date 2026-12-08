/* 프레임 딜레이 테스트 영상(FrameSun) 추출: LED 가이드 캔버스 크기 그대로 (또는 면마다 하나씩)
 * 그리는 코드는 도구(public/tools/framesun.js)와 같은 파일을 씀 */
import type { Led, GuideKind } from './types';
import { safeName } from './layout';
import { layoutFor, deliver } from './export';
import { encodeProRes } from './prores';
import { encodeCandidates, encodeFrames } from './video';
import { toast } from './store';
import { getProject, showsOf, showKey } from './store';

type DrawFn = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, frame: number, fps: number, o?: { border?: boolean; label?: string }) => void;
let mod: Promise<{ drawFrameSun: DrawFn }> | null = null;
const load = () => (mod ||= import(/* @vite-ignore */ new URL('tools/framesun.js', location.origin + import.meta.env.BASE_URL).href));

export type SunLayout = 'canvas' | 'faces';
export const SUN_FPS = [60, 59.94, 50, 30, 25, 24] as const;

export async function exportFrameSun(l: Led, kind: GuideKind, fps: number, seconds: number, mode: SunLayout, onProgress: (p: number) => void, format: 'prores' | 'mp4' = 'prores') {
  const { drawFrameSun } = await load();
  await document.fonts?.load('800 100px Pretendard').catch(() => undefined);
  const lay = layoutFor(l, kind);
  const frames = Math.round(seconds * fps); // 패턴이 1초마다 반복 → 정수 초면 끊김 없이 루프
  const paint = (ctx: CanvasRenderingContext2D, i: number, sx: number, sy: number) => {
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    if (mode === 'canvas') drawFrameSun(ctx, 0, 0, lay.W * sx, lay.H * sy, i, fps);
    else for (const f of lay.faces) drawFrameSun(ctx, f.x * sx, f.y * sy, f.w * sx, f.h * sy, i, fps, { label: f.face.name });
  };
  const tag = `${safeName(showName(l))}_${String(fps).replace('.', '_')}fps_${seconds}s`;
  if (format === 'prores') {
    // ProRes: 해상도 제한 없음 → LED 캔버스 크기 그대로
    const blob = await encodeProRes(lay.W, lay.H, fps, frames, (ctx, i) => paint(ctx, i, 1, 1), onProgress);
    return deliver(blob, `${tag}_ProRes.mov`);
  }
  let blob: Blob | null = null, used = { w: lay.W, h: lay.H, scale: 1 }, lastErr: unknown = null;
  for (const c of await encodeCandidates(lay.W, lay.H, fps)) {
    if (c.scale < 1) toast(`${lay.W}×${lay.H}은 MP4로 못 만들어서 ${c.w}×${c.h}로 줄여 만드는 중… (원본 크기는 ProRes로)`);
    try {
      blob = await encodeFrames(c.w, c.h, fps, frames, (ctx, i) => paint(ctx, i, c.w / lay.W, c.h / lay.H), onProgress);
      used = c;
      break;
    } catch (e) { lastErr = e; console.warn('FrameSun 인코딩 실패, 더 작은 크기로', c, e); }
  }
  if (!blob) throw lastErr instanceof Error ? lastErr : new Error('영상 만들기 실패');
  if (used.scale < 1) toast(`${used.w}×${used.h}로 줄여서 저장했어요 (원본 ${lay.W}×${lay.H})`);
  await deliver(blob, `${tag}.mp4`);
}

/** 파일 이름용 공연명 (기본 이름 "공연 1"이면 프로젝트명) */
function showName(l: Led) {
  const p = getProject(l.projectId);
  if (!p) return l.name;
  const sid = showKey(p, l.showId);
  const sh = showsOf(p).find((s) => s.id === sid);
  return sh && !/^공연\s*\d+$/.test(sh.name) ? sh.name : p.name;
}
