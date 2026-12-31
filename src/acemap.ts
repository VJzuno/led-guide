/** CLUB ACE 인풋맵 좌표 (면 id = ace-input-f1 ~ f9)
 *  원본 ACE_Input_261220 에서 서클 6면(f10~f15)을 빼고, 간격을 모두 20px 로, DJ_Back 을 MAIN 과 같은 크기로 맞춤.
 *  MAIN 의 가운데 = 캔버스 가운데 (Sub_Bar 가 오른쪽 끝, 왼쪽은 그만큼 64px 비움) */
import type { Led, BorderSet, BorderWin } from './types';

export const ACE_ID = 'ace-input';
export const ACE_W = 3172, ACE_H = 1404;
type Rect = [number, number, number, number];
export const ACE_FACES: [string, ...Rect][] = [
  ['Main_L', 64, 129, 766, 254],
  ['MAIN', 850, 0, 1472, 512],
  ['Main_R', 2342, 129, 766, 254],
  ['Side_L', 296, 532, 1280, 160],
  ['Side_R', 1596, 532, 1280, 160],
  ['BAR_L', 296, 712, 1280, 160],
  ['BAR_R', 1596, 712, 1280, 160],
  ['DJ_Back', 850, 892, 1472, 512],
  ['Sub_Bar', 2342, 1054, 830, 251],
];

/* ---------- 예전 배치로 저장된 데이터 → 지금 배치 ----------
 * aceV 표시가 없거나 낮으면, 캔버스 크기나 면을 직접 고친 상태라도 무조건 지금 배치로 맞춤.
 * 저장된 데이터는 건드리지 않고 꺼낼 때만 바꿔서, 기기끼리 덮어쓸 일이 없음. 한 번 고쳐 저장하면 표시도 같이 저장되어 그 뒤로는 직접 고친 값이 남음 */
export const ACE_V = 4;
const N = ACE_FACES.length;
const norm = (s: string) => (s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const NAMES = ACE_FACES.map((f) => norm(f[0]));
/** 몇 번째 면인지: 0~8 = 지금 면, -1 = 서클(뺌), null = 직접 추가한 면 */
const which = (f: { id: string; name: string }): number | null => {
  const m = /^ace-input-f(\d+)$/.exec(f.id), i = m ? +m[1] - 1 : NAMES.indexOf(norm(f.name));
  if (i >= N || norm(f.name).startsWith('circle')) return -1;
  return i >= 0 ? i : null;
};

const cache = new WeakMap<object, any>();
const once = <T extends object>(o: T, make: () => T): T => { let v = cache.get(o); if (!v) cache.set(o, v = make()); return v; };

export function viewLed(l: Led): Led {
  if (l.id !== ACE_ID + '-led' || (l.aceV || 0) >= ACE_V) return l;
  return once(l, () => {
    const manual: Record<string, { x: number; y: number }> = {}, used = new Set<number>();
    const faces = l.faces.flatMap((f) => {
      const i = which(f);
      if (i === -1) return [];
      if (i === null || used.has(i)) { if (l.input.manual?.[f.id]) manual[f.id] = l.input.manual[f.id]; return [f]; }
      used.add(i);
      const [, x, y, w, h] = ACE_FACES[i];
      manual[f.id] = { x, y };
      return [{ ...f, w, h }];
    });
    return { ...l, aceV: ACE_V, faces, input: { ...l.input, canvas: { mode: 'custom', w: ACE_W, h: ACE_H }, manual } };
  });
}

/** 예전 서클 창 (가로 4416·3072·1920 / 4406, 세로 96·90) */
const isCircleWin = (w: BorderWin) => (w.h === 96 || w.h === 90) && [4416, 4406, 3072, 1920].includes(w.w);
/** 창이 어느 면 것인지: 위치가 밀려 있어도 알 수 있게 크기로 묶고, 같은 크기끼리는 위→아래, 왼쪽→오른쪽 순서로 짝지음 */
const SIZES: [number, number, number[]][] = [[766, 254, [0, 2]], [1280, 160, [3, 4, 5, 6]], [1472, 512, [1, 7]], [1472, 507, [1, 7]], [830, 251, [8]]];
function placeWins(wins: BorderWin[]): BorderWin[] {
  const out = wins.filter((w) => !isCircleWin(w)), to = new Map<BorderWin, number>();
  for (const idx of [[0, 2], [3, 4, 5, 6], [1, 7], [8]]) {
    const same = out.filter((w) => SIZES.some(([sw, sh, ix]) => ix[0] === idx[0] && sw === w.w && sh === w.h)).sort((a, b) => a.y - b.y || a.x - b.x);
    if (same.length === idx.length) same.forEach((w, k) => to.set(w, idx[k]));
  }
  // 짝을 못 찾은 창(직접 추가한 것)은 다른 창들이 옮겨간 만큼 같이 옮김
  const first = [...to][0], dx = first ? ACE_FACES[first[1]][1] - first[0].x : 0;
  return out.map((w) => {
    const i = to.get(w);
    if (i === undefined) return { ...w, x: w.x + dx };
    const [, x, y, ww, hh] = ACE_FACES[i];
    return { ...w, x, y, w: ww, h: hh };
  });
}
export function viewBorder(b: BorderSet): BorderSet {
  if (b.id !== ACE_ID + '-border' || (b.aceV || 0) >= ACE_V) return b;
  return once(b, () => ({ ...b, aceV: ACE_V, W: ACE_W, H: ACE_H, layers: b.layers.map((l) => ({ ...l, wins: placeWins(l.wins) })) }));
}
