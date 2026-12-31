/** CLUB ACE 인풋맵 좌표 (면 id = ace-input-f1 ~ f9)
 *  원본 ACE_Input_261220 에서 서클 6면(f10~f15)을 빼고, 간격을 모두 20px 로, DJ_Back 을 MAIN 과 같은 크기로 맞춤.
 *  MAIN 의 가운데 = 캔버스 가운데 (Sub_Bar 가 오른쪽 끝, 왼쪽은 그만큼 64px 비움) */
import type { Led, BorderSet } from './types';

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
 * 저장된 데이터는 건드리지 않고 꺼낼 때만 바꿔서, 기기끼리 덮어쓸 일이 없음. 한 번 고쳐 저장하면 지금 배치로 저장됨 */
const ORIGIN: Rect[] = [        // 원본 좌표 (4416×2164). 뒤 6개는 서클
  [684, 129, 766, 254], [1472, 0, 1472, 512], [2964, 129, 766, 254], [918, 532, 1280, 160], [2219, 532, 1280, 160],
  [918, 711, 1280, 160], [2219, 711, 1280, 160], [1472, 892, 1472, 507], [2951, 1054, 830, 251],
  [0, 1488, 4416, 96], [672, 1604, 3072, 96], [1248, 1721, 1920, 96], [10, 1841, 4406, 90], [672, 1955, 3072, 90], [1248, 2074, 1920, 90],
];
/** 예전 캔버스 크기별 면 좌표와, 면이 아닌 창(직접 추가한 보더)을 옮길 거리 */
const VERSIONS: { w: number; h: number; rects: Rect[]; move: number }[] = [
  { w: 4416, h: 2164, rects: ORIGIN, move: 64 - 684 },
  { w: 3098, h: 1400, rects: ORIGIN.slice(0, 9).map(([x, y, w, h]) => [x - 684, y, w, h]), move: 64 },          // 서클만 뺀 버전
  { w: 3108, h: 1404, rects: ACE_FACES.map(([, x, y, w, h]) => [x - 64, y, w, h]), move: 64 },                   // 간격 20, 왼쪽 끝부터
];
const N = ACE_FACES.length;
const faceNo = (id: string) => (id.startsWith(ACE_ID + '-f') ? +id.slice(ACE_ID.length + 2) : 0);
const isCircle = (id: string) => faceNo(id) > N;

const cache = new WeakMap<object, any>();
const once = <T extends object>(o: T, make: () => T): T => { let v = cache.get(o); if (!v) cache.set(o, v = make()); return v; };

export function viewLed(l: Led): Led {
  if (l.id !== ACE_ID + '-led') return l;
  const cv = l.input.canvas;
  if (!l.faces.some((f) => isCircle(f.id)) && !(cv?.mode === 'custom' && VERSIONS.some((v) => v.w === cv.w && v.h === cv.h))) return l;
  return once(l, () => {
    const manual = Object.fromEntries(Object.entries(l.input.manual || {}).filter(([k]) => !isCircle(k)));
    const faces = l.faces.filter((f) => !isCircle(f.id)).map((f) => {
      const n = ACE_FACES[faceNo(f.id) - 1];
      if (!n) return f;
      manual[f.id] = { x: n[1], y: n[2] };
      return { ...f, w: n[3], h: n[4] };
    });
    return { ...l, faces, input: { ...l.input, canvas: { mode: 'custom', w: ACE_W, h: ACE_H }, manual } };
  });
}

export function viewBorder(b: BorderSet): BorderSet {
  if (b.id !== ACE_ID + '-border') return b;
  const v = VERSIONS.find((v) => v.w === b.W && v.h === b.H);
  if (!v) return b;
  return once(b, () => ({
    ...b, W: ACE_W, H: ACE_H,
    layers: b.layers.map((l) => ({
      ...l,
      wins: l.wins.flatMap((w) => {
        const i = v.rects.findIndex((r) => r[0] === w.x && r[1] === w.y && r[2] === w.w && r[3] === w.h);
        if (i >= N) return [];
        const n = ACE_FACES[i];
        return [n ? { ...w, x: n[1], y: n[2], w: n[3], h: n[4] } : { ...w, x: w.x + v.move }];
      }),
    })),
  }));
}
