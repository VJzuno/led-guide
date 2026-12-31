/** 픽셀맵 칸을 채우는 갑옷 판: 밧줄 무늬 액자 + 구슬 띠 + 겹 다이아몬드를 눌러 새긴 가죽·금속 판.
 *  높이맵 → 법선 → 조명으로 계산하고, 크기·색마다 한 번만 만들어 재사용함 */
import { fbm, smooth } from './metal';

const N = 256, KINDS = 4;      // 판 하나를 계산하는 해상도, 흠집·얼룩이 다른 판의 수
type RGB = number[];
const cache = new Map<string, HTMLCanvasElement[]>();
const canvas = (w: number) => { const c = document.createElement('canvas'); c.width = c.height = Math.max(1, w); return c; };
/** 가운데가 p 이고 반폭이 w 인 둥근 능선 */
const ridge = (v: number, p: number, w: number) => { const d = (v - p) / w; return d > -1 && d < 1 ? Math.sqrt(1 - d * d) : 0; };

const heights: Float32Array[] = [];
function heightMap(k: number) {
  if (heights[k]) return heights[k];
  const H = new Float32Array(N * N), T = Math.PI * 2;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = ((i + 0.5) / N) * 2 - 1, y = ((j + 0.5) / N) * 2 - 1, ax = Math.abs(x), ay = Math.abs(y), q = Math.max(ax, ay), m = ax + ay;
    const along = ax > ay ? y : x;                                                       // 액자를 따라가는 방향
    const rope = (f: number, p: number) => 0.7 + 0.3 * Math.sin(T * (along * f + (q - p) * 5));   // 꼬인 밧줄
    let h = 0.12 * (1 - smooth(0.92, 0.98, q));                                          // 판과 판 사이 틈
    // 바깥 띠: 위아래는 구슬, 양옆은 세로 골
    if (q > 0.76 && q < 0.93) {
      if (ay >= ax) { const bx = ((x * 7) % 1 + 1) % 1 - 0.5; h += 0.09 * Math.sqrt(Math.max(0, 1 - (bx / 0.38) ** 2 - ((q - 0.85) / 0.058) ** 2)); }
      else h += 0.07 * (ridge(q, 0.815, 0.03) + ridge(q, 0.885, 0.03));
    }
    h += 0.15 * ridge(q, 0.69, 0.062) * rope(9, 0.69);                                   // 밧줄 액자
    h -= 0.075 * (1 - smooth(0.58, 0.62, q));                                            // 움푹한 안쪽 판
    // 다이아몬드: 굵은 밧줄 → 안쪽 줄 → 가운데 알
    const twist = 0.72 + 0.28 * Math.sin(T * ((ax - ay) * 6 + m * 4));
    h += 0.17 * ridge(m, 0.5, 0.082) * twist + 0.12 * ridge(m, 0.285, 0.055) * twist;
    h += 0.12 * Math.sqrt(Math.max(0, 1 - (m / 0.13) ** 2));
    // 가죽 주름과 찍힌 자국
    h += (fbm(x * 5 + 40 + k * 13, y * 5 + 20, 3) - 0.5) * 0.045 + (fbm(x * 26 + k * 29 + 60, y * 26 + 60, 2) - 0.5) * 0.02;
    H[j * N + i] = h;
  }
  return (heights[k] = H);
}

function plate(k: number, col: RGB, shine: RGB) {
  const H = heightMap(k), c = canvas(N), x = c.getContext('2d')!, d = x.createImageData(N, N);
  const at = (i: number, j: number) => H[Math.min(N - 1, Math.max(0, j)) * N + Math.min(N - 1, Math.max(0, i))];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const g = N / 7, nx = (at(i - 1, j) - at(i + 1, j)) * g, ny = (at(i, j - 1) - at(i, j + 1)) * g, n = Math.hypot(nx, ny, 1);
    // 왼쪽 위에서 비추는 빛. 파인 곳은 그늘, 솟은 모서리는 닳아서 반짝임
    const df = Math.max(0, (-nx * 0.5 - ny * 0.62 + 0.6) / n), sp = Math.max(0, (-nx * 0.29 - ny * 0.36 + 0.89) / n) ** 14;
    const h = H[j * N + i], low = smooth(-0.02, 0.14, h), worn = smooth(0.15, 0.27, h) * (0.45 + 0.9 * fbm(i * 0.045 + k * 7 + 20, j * 0.045 + 50, 3));
    const lit = (0.2 + 1.35 * df) * (0.28 + 0.72 * low), q = (j * N + i) * 4;
    for (let e = 0; e < 3; e++) d.data[q + e] = col[e] * lit * (1 + 0.7 * worn) + shine[e] * sp * (0.07 + 0.3 * worn) * low;
    d.data[q + 3] = 255;
  }
  x.putImageData(d, 0, 0);
  return c;
}

/** size = 판 하나가 화면(캔버스)에서 차지하는 픽셀, col = 칸 색, shine = 반사광 색 */
export function armorPlates(size: number, col: string, shine: string): HTMLCanvasElement[] {
  const S = Math.max(4, Math.min(N, Math.ceil(size))), key = `${S}${col}${shine}`, hit = cache.get(key);
  if (hit) return hit;
  const rgb = (h: string) => { const n = parseInt(h.replace('#', '').slice(0, 6), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const out = Array.from({ length: KINDS }, (_, k) => {
    let c = plate(k, rgb(col), rgb(shine));
    // 반씩 줄여서 잔무늬가 깨지지 않게
    while (c.width > S) {
      const n = canvas(Math.max(S, Math.ceil(c.width / 2))), x = n.getContext('2d')!;
      x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, n.width, n.width); c = n;
    }
    return c;
  });
  if (cache.size > 11) cache.delete(cache.keys().next().value!);
  cache.set(key, out);
  return out;
}
