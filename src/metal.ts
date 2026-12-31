/** 가운데 로고 원: 테두리 = 두드리고 갈아 만든 낡은 철 + 리벳, 안쪽 = 철제 문양 스테인드글라스, 로고 = 같은 유광 철, 모서리는 반듯하게.
 *  높이맵 → 법선 → 조명으로 직접 계산해서 그림. 이미지 파일을 쓰지 않아 어떤 크기에서도 선명함.
 *  base = 어디서나 같은 바탕, lights = 오른쪽·아래·왼쪽·위에서 비춘 빛 4장.
 *  4장을 섞는 비율만 바꾸면 빛이 원을 한 바퀴 돎 (매 프레임 다시 계산하지 않음).
 *  gloss = 철(테두리·로고)에서만 반짝이는 부분. 그 위로 빛 띠가 천천히 미끄러짐 */
export interface MetalDisc { base: HTMLCanvasElement; lights: HTMLCanvasElement[]; gloss: HTMLCanvasElement }

const RIVETS = 12, RIVET_AT = 0.905, RIVET_R = 0.036;
const RIM = 0.81;               // 강철 테두리 안쪽 반지름
const LOGO_W = 1.4;             // 로고 폭 (반지름 대비)

/* 씨앗 고정 노이즈: 볼 때마다 같은 무늬 */
const T = 256;
const table = (() => {
  let s = 20261218;
  const a = new Float32Array(T * T);
  for (let i = 0; i < a.length; i++) {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    a[i] = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  return a;
})();
function noise(x: number, y: number) {
  const xi = Math.floor(x), yi = Math.floor(y);
  let u = x - xi, v = y - yi;
  u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
  const x0 = xi & 255, x1 = (xi + 1) & 255, y0 = (yi & 255) * T, y1 = ((yi + 1) & 255) * T;
  const a = table[y0 + x0], b = table[y0 + x1], c = table[y1 + x0], d = table[y1 + x1];
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export const fbm = (x: number, y: number, oct: number) => {
  let s = 0, a = 0.5, n = 0;
  for (let i = 0; i < oct; i++) { s += a * noise(x, y); n += a; a *= 0.5; x = x * 2.03 + 17.3; y = y * 2.03 + 9.1; }
  return s / n;
};
export const smooth = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

const canvasOf = (N: number) => { const c = document.createElement('canvas'); c.width = c.height = N; return c; };
const alphaOf = (c: HTMLCanvasElement, N: number) => {
  const d = c.getContext('2d')!.getImageData(0, 0, N, N).data, a = new Float32Array(N * N);
  for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3] / 255;
  return a;
};
/** 모양까지의 거리 (반지름 = 1) */
function distance(a: Float32Array, N: number) {
  const t = new Float32Array(N * N), D = Math.SQRT2;
  // 윤곽의 반투명 픽셀로 소수점 거리까지 맞춰 계단 현상을 줄임
  for (let i = 0; i < t.length; i++) { const v = a[i]; t[i] = v > 0.99 ? 0 : v > 0.01 ? 1 - v : 1e6; }
  for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const k = j * N + i; t[k] = Math.min(t[k], t[k - 1] + 1, t[k - N] + 1, t[k - N - 1] + D, t[k - N + 1] + D); }
  for (let j = N - 2; j > 0; j--) for (let i = N - 2; i > 0; i--) { const k = j * N + i; t[k] = Math.min(t[k], t[k + 1] + 1, t[k + N] + 1, t[k + N + 1] + D, t[k + N - 1] + D); }
  for (let i = 0; i < t.length; i++) t[i] *= 2 / N;
  return t;
}
/** 첨부한 로고에서 모양만 뽑음: 투명 배경이면 그 모양, 배경이 꽉 찬 그림(JPG·배지)이면 가장자리 색을 배경으로 보고 지움. 빈 여백은 잘라냄 */
function logoShape(logo: HTMLImageElement): HTMLCanvasElement | null {
  const W = logo.naturalWidth, H = logo.naturalHeight, c = document.createElement('canvas');
  c.width = W; c.height = H;
  const x = c.getContext('2d', { willReadFrequently: true })!;
  x.drawImage(logo, 0, 0);
  const D = x.getImageData(0, 0, W, H), d = D.data;
  const box = () => {
    let x0 = W, y0 = H, x1 = -1, y1 = -1, n = 0;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (d[(j * W + i) * 4 + 3] > 40) { n++; if (i < x0) x0 = i; if (i > x1) x1 = i; if (j < y0) y0 = j; if (j > y1) y1 = j; }
    return { x0, y0, w: x1 - x0 + 1, h: y1 - y0 + 1, n };
  };
  let b = box();
  if (!b.n) return null;
  if (b.n / (b.w * b.h) > 0.7) {
    // 가장자리 바로 안쪽 색 = 배경 (여러 점의 가운데값)
    const edge: number[][] = [];
    const walk = (i: number, j: number, di: number, dj: number, max: number) => {
      for (let s = 0; s < max; s++, i += di, j += dj) if (d[(j * W + i) * 4 + 3] > 200) { const q = (Math.min(b.y0 + b.h - 1, Math.max(b.y0, j + dj * 3)) * W + Math.min(b.x0 + b.w - 1, Math.max(b.x0, i + di * 3))) * 4; edge.push([d[q], d[q + 1], d[q + 2]]); return; }
    };
    for (let s = 0; s < 24; s++) {
      const i = b.x0 + Math.floor(((s + 0.5) / 24) * b.w), j = b.y0 + Math.floor(((s + 0.5) / 24) * b.h);
      walk(i, b.y0, 0, 1, b.h); walk(i, b.y0 + b.h - 1, 0, -1, b.h); walk(b.x0, j, 1, 0, b.w); walk(b.x0 + b.w - 1, j, -1, 0, b.w);
    }
    const bg = [0, 1, 2].map((k) => edge.map((e) => e[k]).sort((p, q) => p - q)[edge.length >> 1] ?? 0);
    const dist = (q: number) => Math.hypot(d[q] - bg[0], d[q + 1] - bg[1], d[q + 2] - bg[2]);
    let far = 0, hit = 0;
    for (let q = 0; q < d.length; q += 4) if (d[q + 3] > 200) far = Math.max(far, dist(q));
    if (far > 40) {
      const old = new Uint8ClampedArray(W * H);
      for (let k = 0; k < W * H; k++) { const q = k * 4; old[k] = d[q + 3]; d[q + 3] *= smooth(far * 0.18, far * 0.42, dist(q)); if (d[q + 3] > 128) hit++; }
      if (hit < b.n * 0.004) for (let k = 0; k < W * H; k++) d[k * 4 + 3] = old[k];   // 남는 게 없으면 원래 모양
      else { x.putImageData(D, 0, 0); b = box(); }
    }
  }
  const out = document.createElement('canvas');
  out.width = b.w; out.height = b.h;
  out.getContext('2d')!.drawImage(c, b.x0, b.y0, b.w, b.h, 0, 0, b.w, b.h);
  return out;
}

/** 로고 모양을 감싸는 가장 작은 원의 중심 (그림 크기 대비 0..1). 여기를 원 중심에 맞추면 사방 여백이 같아짐
 *  (사각형 가운데로 맞추면 위가 좁고 아래가 넓은 로고는 처져 보임). 흐린 그림자·먼지 같은 점은 무시 */
const centers = new WeakMap<object, [number, number]>();
export function logoCenter(src: HTMLImageElement | HTMLCanvasElement): [number, number] {
  const hit = centers.get(src);
  if (hit) return hit;
  const sw = src instanceof HTMLImageElement ? src.naturalWidth : src.width, sh = src instanceof HTMLImageElement ? src.naturalHeight : src.height;
  const k = Math.min(1, 512 / Math.max(sw, sh)), W = Math.max(1, Math.round(sw * k)), H = Math.max(1, Math.round(sh * k));
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d', { willReadFrequently: true })!;
  x.drawImage(src, 0, 0, W, H);
  const d = x.getImageData(0, 0, W, H).data, on = (i: number, j: number) => d[(j * W + i) * 4 + 3] > 110;
  const rows = new Array(H).fill(0), cols = new Array(W).fill(0);
  let n = 0;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (on(i, j)) { rows[j]++; cols[i]++; n++; }
  let out: [number, number] = [0.5, 0.5];
  if (n) {
    const ends = (a: number[]) => { const lim = n * 0.0006; let p = 0, q = a.length - 1; for (let s = a[p]; s <= lim && p < q; s += a[++p]); for (let s = a[q]; s <= lim && q > p; s += a[--q]); return [p, q]; };
    const [x0, x1] = ends(cols), [y0, y1] = ends(rows), pts: number[] = [];
    for (let j = y0; j <= y1; j++) {
      let l = x0, r = x1;
      while (l <= r && !on(l, j)) l++;
      while (r > l && !on(r, j)) r--;
      if (l <= r) pts.push(l, j, r + 1, j, l, j + 1, r + 1, j + 1);
    }
    let cx = (x0 + x1 + 1) / 2, cy = (y0 + y1 + 1) / 2;
    for (let s = 1; s <= 1500; s++) {   // 가장 먼 점 쪽으로 조금씩 옮기면 감싸는 원의 중심으로 모임
      let far = -1, fx = cx, fy = cy;
      for (let q = 0; q < pts.length; q += 2) { const e = (pts[q] - cx) ** 2 + (pts[q + 1] - cy) ** 2; if (e > far) { far = e; fx = pts[q]; fy = pts[q + 1]; } }
      cx += (fx - cx) / (s + 1); cy += (fy - cy) / (s + 1);
    }
    out = [cx / W, cy / H];
  }
  centers.set(src, out);
  return out;
}

function logoMask(img: HTMLImageElement, N: number) {
  const own = img.src.startsWith('data:') ? logoShape(img) : null, logo = own || img;
  const ratio = own ? own.height / own.width : img.naturalHeight / img.naturalWidth;
  // 세로로 긴 로고도 원 밖으로 나가지 않게: 대각선 길이를 기본 로고에 맞춤
  const w = (N / 2) * LOGO_W * (own ? Math.min(1, 1.026 / Math.hypot(1, ratio)) : 1), h = w * ratio;
  const c = canvasOf(N), x = c.getContext('2d', { willReadFrequently: true })!;
  x.imageSmoothingQuality = 'high';
  // 획을 살짝 굵게: 문양 위에서도 잘 읽히게
  const f = N * 0.003, [mx, my] = own ? logoCenter(own) : [0.5, 0.5];
  for (const dx of [-f, 0, f]) for (const dy of [-f, 0, f]) x.drawImage(logo, N / 2 - w * mx + dx, N / 2 - h * my + dy, w, h);
  const sharp = alphaOf(c, N);
  return { sharp, out: distance(sharp, N) };
}
/** 유리 사이 철제 문양: 폭이 제각각인 세로 기둥 사이에 무늬 칸을 무작위로 쌓음 (대칭·반복 없음, 씨앗 고정이라 늘 같은 그림).
 *  굵은 선을 흐렸다가 다시 잘라 이음매를 둥글게 녹임 */
function ironwork(N: number) {
  const c = canvasOf(N), x = c.getContext('2d', { willReadFrequently: true })!;
  let n = 4021;
  const rnd = (a = 0, b = 1) => a + table[(n = (n + 6151) % table.length)] * (b - a);
  x.setTransform(N / 2, 0, 0, N / 2, N / 2, N / 2);
  x.lineCap = 'round'; x.lineJoin = 'round'; x.strokeStyle = '#000';
  const line = (w: number, ...p: number[]) => { x.lineWidth = w; x.beginPath(); x.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) x.lineTo(p[i], p[i + 1]); x.stroke(); };
  const curve = (w: number, a: number, b: number, ...q: number[]) => { x.lineWidth = w; x.beginPath(); x.moveTo(a, b); for (let i = 0; i < q.length; i += 6) x.bezierCurveTo(q[i], q[i + 1], q[i + 2], q[i + 3], q[i + 4], q[i + 5]); x.stroke(); };
  /** 살짝 흔들리는 세로 기둥 */
  const post = (w: number, u: number) => curve(w, u, -0.86, u + rnd(-0.012, 0.012), -0.5, u + rnd(-0.012, 0.012), -0.2, u + rnd(-0.006, 0.006), 0, u + rnd(-0.012, 0.012), 0.3, u + rnd(-0.012, 0.012), 0.6, u, 0.86);
  let u = -0.86, prev = -1;
  while (u < 0.86) {
    post(rnd(0.017, 0.024), u);
    if (rnd() < 0.42) { u += rnd(0.03, 0.042); post(0.012, u); }                            // 가는 겹기둥
    const w = rnd(0.105, 0.175), a = u, b = u + w, m = a + w * rnd(0.42, 0.58), T1 = 0.0125;
    for (let v = -0.9 - rnd(0, 0.15); v < 0.86;) {
      let k = Math.floor(rnd(0, 7)); if (k === prev) k = (k + 1 + Math.floor(rnd(0, 5))) % 7; prev = k;
      const h = [rnd(0.1, 0.2), rnd(0.2, 0.3), rnd(0.13, 0.22), rnd(0.15, 0.22), rnd(0.19, 0.27), rnd(0.12, 0.2), rnd(0.16, 0.24)][k], e = v + h;
      if (k === 1) {                                                                       // 화살깃: 위 또는 아래로 겹겹이
        const d = (rnd() < 0.5 ? 1 : -1) * w * rnd(0.32, 0.5), st = rnd(0.045, 0.062);
        line(T1, m, v, m, e);
        for (let q = v + Math.abs(d) + 0.012; q < e - Math.abs(d) * 0.3; q += st) line(T1, a, q, m, q - d, b, q);
      } else if (k === 2) {                                                                // 한쪽으로 기운 사선
        const d = (rnd() < 0.5 ? 1 : -1) * rnd(0.04, 0.075);
        for (let q = v + 0.06; q < e - 0.03; q += rnd(0.045, 0.07)) line(T1, a, q + d / 2, b, q - d / 2);
      } else if (k === 3) {                                                                // 뾰족 아치
        curve(T1, a, e, a, v + h * 0.4, m - w * 0.1, v + h * 0.3, m, v + 0.015); curve(T1, b, e, b, v + h * 0.4, m + w * 0.1, v + h * 0.3, m, v + 0.015);
        if (rnd() < 0.6) line(0.01, m, v + h * 0.35, m, e);
      } else if (k === 4) {                                                                // 잎사귀
        curve(T1, m, v, a + w * 0.08, v + h * 0.35, a + w * 0.12, v + h * 0.65, m, e); curve(T1, m, v, b - w * 0.08, v + h * 0.35, b - w * 0.12, v + h * 0.65, m, e);
      } else if (k === 5) {                                                                // 안쪽 가는 기둥
        const q = a + w * rnd(0.25, 0.75); line(0.011, q, v, q, e);
      } else if (k === 6) {                                                                // 한쪽으로 휘어 흐르는 곡선
        const f = rnd() < 0.5, p0 = f ? a : b, p1 = f ? b : a;
        curve(T1, p0, v + h * 0.1, p0, v + h * 0.6, m, v + h * 0.55, m, e); line(0.011, (m + p1) / 2, v, (m + p1) / 2, v + h * rnd(0.4, 0.9));
      }
      line(rnd(0.012, 0.018), a, e, b, e);
      v = e;
      if (rnd() < 0.3) { v += rnd(0.028, 0.04); line(0.012, a, v, b, v); }                   // 겹 가로대
    }
    u = b;
  }
  return blur(alphaOf(c, N), N, Math.max(1, Math.round(N * 0.0032)));
}
/** 상자 흐림 두 번 (사파리에는 canvas filter 가 없어 직접 계산) */
function blur(src: Float32Array, N: number, rad: number) {
  let a = src;
  for (let pass = 0; pass < 2; pass++) for (const [st, ln] of [[1, N], [N, 1]]) {
    const b = new Float32Array(N * N);
    for (let l = 0; l < N; l++) {
      let sum = 0;
      for (let i = 0; i < N + rad; i++) {
        if (i < N) sum += a[l * ln + i * st];
        if (i > 2 * rad) sum -= a[l * ln + (i - 2 * rad - 1) * st];
        if (i >= rad) b[l * ln + (i - rad) * st] = sum / (2 * rad + 1);
      }
    }
    a = b;
  }
  return a;
}

const cache = new Map<string, MetalDisc>();

/** 낡은 철의 긁힘 (-1 어두운 골 .. +1 하얗게 까진 자국). 작게 줄여도 뭉개지지 않게 굵은 선 위주로 그림 */
function scratches(N: number) {
  let n = 977;
  const rnd = (a = 0, b = 1) => a + table[(n = (n + 6151) % table.length)] * (b - a);
  const layer = (draw: (x: CanvasRenderingContext2D) => void) => {
    const c = canvasOf(N), x = c.getContext('2d', { willReadFrequently: true })!;
    x.setTransform(N / 2, 0, 0, N / 2, N / 2, N / 2); x.lineCap = 'round'; draw(x);
    return alphaOf(c, N);
  };
  const cut = (x: CanvasRenderingContext2D, w: number, a: number, len: number, dir: number) => {
    const px = rnd(-1, 1), py = rnd(-1, 1), dx = Math.cos(dir) * len / 2, dy = Math.sin(dir) * len / 2, k = rnd(-0.05, 0.05);
    x.strokeStyle = `rgba(0,0,0,${a})`; x.lineWidth = w; x.beginPath(); x.moveTo(px - dx, py - dy); x.quadraticCurveTo(px + dy * k * 4, py - dx * k * 4, px + dx, py + dy); x.stroke();
  };
  const dark = layer((x) => {
    for (let i = 0; i < 46; i++) cut(x, rnd(0.005, 0.0085), rnd(0.35, 0.85), rnd(0.3, 1.1), rnd() < 0.6 ? rnd(-0.25, 0.45) : rnd(1.2, 1.9));
  });
  const light = layer((x) => {
    for (let i = 0; i < 40; i++) cut(x, rnd(0.005, 0.009), rnd(0.45, 1), rnd(0.12, 0.6), rnd() < 0.5 ? rnd(-0.5, 0.3) : rnd(0.6, 2.4));
    // 까진 점들: 몇 군데에 몰려 있음
    x.fillStyle = 'rgba(0,0,0,0.9)';
    for (let g = 0; g < 26; g++) {
      const a = rnd(0, Math.PI * 2), d = rnd() < 0.6 ? rnd(0.83, 0.97) : rnd(0, 0.7), gx = Math.cos(a) * d, gy = Math.sin(a) * d * (d < 0.8 ? 0.3 : 1);
      for (let i = 0; i < 12; i++) { x.beginPath(); x.ellipse(gx + rnd(-0.07, 0.07), gy + rnd(-0.05, 0.05), rnd(0.0025, 0.0065), rnd(0.0025, 0.0045), rnd(0, 3), 0, Math.PI * 2); x.fill(); }
    }
  });
  return light.map((v, i) => v - dark[i]);
}

/** radiusPx = 화면(캔버스)에 그려질 반지름, tint = 유리 색 (포인트 컬러) */
export function metalDisc(radiusPx: number, tint: string, logo: HTMLImageElement | null = null, tintLogo = false): MetalDisc {
  const N = radiusPx * 2 <= 560 ? 512 : 1024;
  const key = N + tint + (logo ? logo.src.slice(-64) + tintLogo : '');
  const hit = cache.get(key);
  if (hit) return hit;

  const M = N * N, px = 2 / N;               // px = 픽셀 하나의 길이 (반지름 = 1)
  const f32 = () => new Float32Array(M);
  const H = f32(), occ = f32(), rust = f32(), wear = f32(), glass = f32(), heat = f32(), iron = f32(), emb = f32();
  const mask = logo ? logoMask(logo, N) : null, bars = ironwork(N), scr = scratches(N);
  const ms = (i: number, j: number) => mask!.sharp[Math.min(N - 1, Math.max(0, j)) * N + Math.min(N - 1, Math.max(0, i))], ew = Math.max(2, Math.round(N * 0.0048));
  const rv = Array.from({ length: RIVETS }, (_, i) => { const a = ((i + 0.5) / RIVETS) * Math.PI * 2; return [Math.cos(a) * RIVET_AT, Math.sin(a) * RIVET_AT]; });

  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = (i + 0.5) * px - 1, y = (j + 0.5) * px - 1, r = Math.hypot(x, y), k = j * N + i;
    if (r > 1.02) continue;
    const big = fbm(x * 2.2 + 40, y * 2.2 + 11, 4), mid = fbm(x * 9 + 5, y * 9 + 70, 3), fine = fbm(x * 42 + 90, y * 42 + 30, 3);
    let h = 0, o = 1;
    // 낡은 철: 큼직한 얼룩 + 또렷한 긁힘 (테두리와 로고가 같이 씀)
    const old = 1.25 * (fbm(x * 3.4 + 61, y * 3.4 + 17, 5) - 0.5) + 0.8 * (mid - 0.5) + 0.8 * (fine - 0.5), sc = scr[k];
    if (r > RIM) {
      // 테두리: 평평한 윗면 + 안팎으로 비스듬히 깎은 턱 + 가는 홈 + 리벳
      h = 0.062 * Math.max(0, Math.min(1, (r - RIM) / 0.026, (1 - r) / 0.036));
      h -= 0.012 * (1 - smooth(0.002, 0.007, Math.min(Math.abs(r - RIM - 0.036), Math.abs(r - 0.953))));
      let ru = 0;
      for (const [rx, ry] of rv) {
        const d = Math.hypot(x - rx, y - ry) / RIVET_R;
        if (d > 2.4) continue;
        if (d < 1) h += 0.03 * Math.sqrt(1 - d * d * 0.92);
        o *= 0.4 + 0.6 * smooth(0, 0.42, Math.abs(d - 1.1));
        ru = Math.max(ru, (1 - smooth(1.0, 1.75, d)) * smooth(0.9, 1.05, d) * smooth(0.32, 0.6, mid));
      }
      // 두드려 만든 굴곡 + 패인 점 + 원을 따라 갈린 결 + 녹, 그 위에 낡은 철의 얼룩과 긁힘
      const th = Math.atan2(y, x), grain = fbm(r * 120, Math.cos(th) * 5 + 20, 2) * 0.5 + fbm(r * 120 + 50, Math.sin(th) * 5 + 20, 2) * 0.5;
      const sheen = 0.5 + 0.5 * Math.cos(th * 4 + 1.1 + (big - 0.5) * 3);
      h += (big - 0.5) * 0.045 + (mid - 0.5) * 0.013 + (fine - 0.5) * 0.004 - 0.0035 * smooth(0.6, 0.76, fine) + sc * 0.0018;
      rust[k] = Math.max(ru, 0.42 * smooth(0.58, 0.74, fbm(x * 6 + 130, y * 6 + 44, 4)));
      wear[k] = Math.max(0, Math.min(1, 0.27 + 0.36 * sheen + 1.0 * (grain - 0.5) + 0.2 * smooth(0.34, 0.66, big * 0.6 + mid * 0.4) + 0.3 * old + (sc > 0 ? 0.6 : 0.42) * sc));
      // 엠보스: 바깥 턱은 왼쪽 위가 밝고 오른쪽 아래가 어두움, 안쪽 턱은 반대
      emb[k] = ((x * -0.6 + y * -0.8) / r) * (smooth(0.95, 0.968, r) - (1 - smooth(RIM + 0.018, RIM + 0.034, r)));
    } else {
      // 유리 + 철제 문양
      const bar = bars[k];                                                                 // 문양은 로고 뒤로 끊김 없이 이어짐
      const b = smooth(0.3, 0.56, bar), wall = smooth(0, 0.05, RIM - r);
      let g = 1 - b;
      h = 0.014 * smooth(0.3, 0.95, bar) + (fine - 0.5) * 0.002 * b;
      iron[k] = b;
      // 뒤에서 드는 빛: 오른쪽 위가 가장 밝고, 유리마다 얼룩과 흘러내린 때
      const sun = Math.max(0, 1 - Math.hypot(x - 0.3, y + 0.34) / 1.25), streak = fbm(x * 17 + 7, y * 2.6 + 60, 4), stain = fbm(x * 5 + 20, y * 5 + 90, 4);
      let ht = (0.24 + 0.46 * sun) * (0.42 + 0.62 * streak + 0.62 * (stain - 0.25)) + (fine - 0.5) * 0.16;
      ht *= 1 - 0.45 * smooth(0.15, 0.3, bar);                                         // 납선 가까이는 그을림
      o = 0.35 + 0.65 * wall; ht *= 0.4 + 0.6 * wall;
      if (mask) {
        const m = mask.sharp[k];
        // 로고가 떠 있는 그림자: 유리만 어둡게 하고 문양은 그대로 이어짐
        const sh = Math.round(N * 0.012), ks = Math.min(M - 1, Math.max(0, j - sh) * N + Math.max(0, i - sh * 0.6 | 0));
        const shade = 1 - (0.5 * (1 - smooth(0, 0.045, mask.out[ks])) + 0.5 * (1 - smooth(0.05, 0.22, mask.out[k]))) * (1 - m);
        ht *= shade; o *= shade;
        if (m > 0) {
          // 윗면은 평평하고 모서리는 깎지 않음
          h = h * (1 - m) + (0.03 + (mid - 0.5) * 0.002 + (fine - 0.5) * 0.0012) * m;
          g *= 1 - m; o = o * (1 - m) + m; iron[k] = Math.max(iron[k] * (1 - m), m * 2);
          // 세로로 크게 지는 반사광 위에 낡은 철 질감
          const refl = 0.5 + 0.5 * Math.cos(x * 9.4 + 1.9 + (fbm(x * 2 + 23, y * 0.4 + 8, 2) - 0.5) * 5);
          wear[k] = m * Math.max(0, Math.min(1, 0.4 + 0.42 * refl + 0.36 * old + (sc > 0 ? 0.55 : 0.5) * sc));
          h += sc * 0.0016 * m;
          emb[k] = m * (ms(i + ew, j + ew) - ms(i - ew, j - ew));                              // 글자 가장자리도 같은 방향으로
        }
      }
      glass[k] = g; heat[k] = Math.max(0, ht);
    }
    H[k] = h; occ[k] = o;
  }

  const tn = parseInt(tint.replace('#', '').slice(0, 6), 16), C = [(tn >> 16) & 255, (tn >> 8) & 255, tn & 255];
  const isGreen = C[1] > C[0] * 1.3 && C[1] > C[2] * 1.3;
  // 유리 색 단계: 그늘 → 포인트 컬러 → 누르스름한 초록 → 거의 흰 빛 (다른 포인트 컬러면 그 색의 밝은 단계)
  const ramp = [C.map((v) => v * 0.12), isGreen ? [46, 88, 50] : C.map((v) => v * 0.6), isGreen ? [122, 152, 92] : C.map((v) => v + (255 - v) * 0.3), isGreen ? [218, 234, 194] : C.map((v) => v + (255 - v) * 0.75)];
  const at = (t: number, c: number) => { const u = Math.min(2.999, Math.max(0, t * 3)), n = u | 0; return ramp[n][c] + (ramp[n + 1][c] - ramp[n][c]) * (u - n); };
  const base = canvasOf(N), lights = [0, 0, 0, 0].map(() => canvasOf(N)), gloss = canvasOf(N), gx = gloss.getContext('2d')!, gd = gx.createImageData(N, N);
  const bx = base.getContext('2d')!, bd = bx.createImageData(N, N), lx = lights.map((c) => c.getContext('2d')!), ld = lx.map((c) => c.createImageData(N, N));
  // 빛 방향 (화면 좌표, 아래 = +y). 시선은 정면이라 하프 벡터 = 빛과 정면의 중간
  const dirs = [[1, 0], [0, 1], [-1, 0], [0, -1]].map(([dx, dy]) => { const hx = dx * 0.56, hy = dy * 0.56, hz = 0.83 + 1, n = Math.hypot(hx, hy, hz); return [hx / n, hy / n, hz / n, dx, dy]; });

  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = (i + 0.5) * px - 1, y = (j + 0.5) * px - 1, r = Math.hypot(x, y), k = j * N + i, q = k * 4;
    const edge = Math.max(0, Math.min(1, (1 - r) / px + 0.5));
    if (!edge) continue;
    const L = i ? H[k - 1] : H[k], R = i < N - 1 ? H[k + 1] : H[k], U = j ? H[k - N] : H[k], D = j < N - 1 ? H[k + N] : H[k];
    let nx = (L - R) / (2 * px), ny = (U - D) / (2 * px), nz = 1;
    const n = Math.hypot(nx, ny, nz); nx /= n; ny /= n; nz /= n;
    const o = occ[k], w = wear[k], ru = rust[k], g = glass[k], solid = 1 - g, steel = r > RIM, slab = Math.max(0, iron[k] - 1);
    const iw = [20 + 178 * w, 23 + 181 * w, 25 + 180 * w];                                  // 테두리·로고가 같이 쓰는 철 색 (어두운 곳과 밝은 곳 차이가 큼)
    let a = iw;
    if (steel) a = [a[0] + (124 - a[0]) * ru * 0.75, a[1] + (46 - a[1]) * ru * 0.75, a[2] + (34 - a[2]) * ru * 0.75];
    else a = tintLogo && slab ? C.map((v) => v * (0.6 + 0.4 * w)) : slab ? iw : [18, 23, 20];
    const up = Math.max(0, nx * -0.35 + ny * -0.5 + nz * 0.79), slope = Math.min(1, Math.hypot(nx, ny) * 1.5);
    const f = (0.12 + 0.88 * up * up) * o * solid;
    // 유리빛이 옆면에 되비침: 테두리는 안쪽 면에만, 로고와 납선은 비스듬한 면마다
    const spill = steel ? Math.max(0, -(nx * x + ny * y) / r) * (1 - smooth(RIM, RIM + 0.07, r)) * 0.9 : slope * 0.2 * (1 - slab) * solid;
    const ht = heat[k], em = emb[k];
    // 철 입자: 자글자글한 알갱이 + 드문드문 패인 검은 점과 반짝이는 점. 줄여 그려도 남도록 2픽셀 안팎 크기
    let gr = 0;
    if (steel || slab) {
      const n1 = noise(i * 0.62 + 3, j * 0.62 + 9) - 0.5, n2 = noise(i * 0.31 + 90, j * 0.31 + 40) - 0.5, sp = noise(i * 0.45 + 150, j * 0.45 + 77);
      gr = (n1 * 0.95 + n2 * 0.5 - 0.75 * smooth(0.8, 0.93, sp) + 0.75 * smooth(0.82, 0.94, 1 - sp)) * (steel ? 1 : Math.min(1, slab));
    }
    const grit = Math.max(0.15, 1 + gr * 0.48);
    for (let c = 0; c < 3; c++) {
      let v = a[c] * f * (steel ? 0.74 : slab ? 1.05 : 1) + ramp[2][c] * spill * 0.55 + g * at(ht, c);
      v = (em > 0 ? v + em * 78 * [1, 0.98, 0.9][c] : v * (1 + em * 0.62)) * grit + Math.max(0, gr) * 8;
      bd.data[q + c] = v;
    }
    bd.data[q + 3] = 255 * edge;
    gd.data[q] = 255; gd.data[q + 1] = 247; gd.data[q + 2] = 224;
    gd.data[q + 3] = 255 * edge * o * Math.min(1.3, grit) * (steel ? (1 - ru * 0.7) * Math.min(1, 0.3 + 0.95 * w) * (1 - Math.min(1, Math.abs(emb[k])) * 0.6) : Math.min(1, slab) * (0.1 + 0.9 * w) * (1 + Math.min(0, emb[k]) * 0.6));
    for (let d = 0; d < 4; d++) {
      const v = dirs[d], s = Math.max(0, nx * v[0] + ny * v[1] + nz * v[2]), df = Math.max(0, (nx * v[3] + ny * v[4]) * 0.56 + nz * 0.83);
      const s2 = s * s, s4 = s2 * s2, s8 = s4 * s4, near = 0.55 + 0.45 * (x * v[3] + y * v[4]);
      const sp = steel
        ? (s8 * s8 * s8 * 120 * (0.15 + 0.85 * w) * slope * 0.5 + df * df * 5 + 8 * Math.max(0, near) * w) * o * (1 - ru * 0.6)
        : (slab ? df * df * 20 + 30 * Math.max(0, near) * (0.15 + 0.85 * w) : s8 * 26 * slope + df * df * 3) * o * solid * (0.6 + 0.4 * near);
      const lit = g * Math.max(0, near) ** 2 * ht * 40;                                    // 유리 뒤 빛도 같이 돎
      const dd = ld[d].data;
      dd[q] = sp + lit * (ramp[3][0] / 255); dd[q + 1] = sp * 0.97 + lit * (ramp[3][1] / 255); dd[q + 2] = sp * (steel || slab ? 0.86 : 0.9) + lit * (ramp[3][2] / 255); dd[q + 3] = 255 * edge;
    }
  }
  bx.putImageData(bd, 0, 0); gx.putImageData(gd, 0, 0); lx.forEach((c, i) => c.putImageData(ld[i], 0, 0));
  const out = { base, lights, gloss };
  if (cache.size > 5) cache.delete(cache.keys().next().value!);
  cache.set(key, out);
  return out;
}

let sweep: HTMLCanvasElement | null = null;
/** 로고 원 그리기. ang = 빛이 오는 방향 (라디안, 0 = 오른쪽, 시계 방향) */
export function drawMetal(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, ang: number, tint: string, logo: HTMLImageElement | null = null, tintLogo = false) {
  const m = metalDisc(r, tint, logo, tintLogo), a = ctx.globalAlpha;
  ctx.save();
  ctx.imageSmoothingQuality = 'high';
  // 바닥에서 떠 있는 두께감: 오른쪽 아래로 지는 그림자
  const sx = cx + r * 0.022, sy = cy + r * 0.035, sh = ctx.createRadialGradient(sx, sy, r * 0.94, sx, sy, r * 1.12);
  sh.addColorStop(0, 'rgba(0,0,0,0.8)'); sh.addColorStop(0.4, 'rgba(0,0,0,0.42)'); sh.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = sh; ctx.beginPath(); ctx.arc(sx, sy, r * 1.12, 0, Math.PI * 2); ctx.fill();
  ctx.drawImage(m.base, cx - r, cy - r, r * 2, r * 2);
  ctx.globalCompositeOperation = 'lighter';
  m.lights.forEach((c, i) => {
    const k = Math.max(0, Math.cos(ang - (i * Math.PI) / 2));   // 비율 합(제곱)이 항상 1 → 밝기가 일정하게 이어짐
    if (k < 0.01) return;
    ctx.globalAlpha = a * k * k;
    ctx.drawImage(c, cx - r, cy - r, r * 2, r * 2);
  });
  // 철 위로 미끄러지는 빛 띠 2개: 한 바퀴 동안 왼쪽 밖 → 오른쪽 밖. 밖에서 이어지므로 루프가 끊기지 않음
  const S = Math.max(2, Math.ceil(r * 2)), sw = (sweep ??= document.createElement('canvas'));
  sw.width = sw.height = S;                  // 크기를 다시 넣으면 지워짐
  const x = sw.getContext('2d')!, turn = (ang + Math.PI * 0.75) / (Math.PI * 2);
  x.imageSmoothingQuality = 'high';
  const half = S / 2;
  x.save(); x.beginPath(); x.arc(half, half, half * RIM, 0, Math.PI * 2); x.clip();            // 로고 위
  for (const o of [0, 0.5]) {
    const at = -1.5 + 3 * ((((turn + o) % 1) + 1) % 1), h = S / 2, w = 0.36, dx = 0.98, dy = 0.17;    // 거의 세로로 선 띠
    const g = x.createLinearGradient(h + (at - w) * h * dx, h + (at - w) * h * dy, h + (at + w) * h * dx, h + (at + w) * h * dy);
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.3, 'rgba(255,255,255,0.22)'); g.addColorStop(0.5, 'rgba(255,255,255,0.7)');
    g.addColorStop(0.7, 'rgba(255,255,255,0.22)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, S, S);
  }
  x.restore();
  // 테두리 위: 원을 따라 도는 부채꼴 반사광. 마주 보는 두 갈래라 한 루프에 반 바퀴만 돌아도 이어짐
  if (x.createConicGradient) {
    const g = x.createConicGradient(ang / 2 - 0.35, half, half);
    for (const o of [0, 0.5]) for (const [p, v] of [[0, 1], [0.03, 0.74], [0.085, 0.24], [0.14, 0.05], [0.2, 0.12], [0.245, 0.42], [0.285, 0.12], [0.35, 0], [0.42, 0.22], [0.47, 0.72], [0.4999, 1]])
      g.addColorStop(o + p, `rgba(255,255,255,${v * 0.62})`);
    x.fillStyle = g; x.beginPath(); x.arc(half, half, half, 0, Math.PI * 2); x.arc(half, half, half * RIM, 0, Math.PI * 2, true); x.fill();
  }
  x.globalCompositeOperation = 'source-in';
  x.drawImage(m.gloss, 0, 0, S, S);
  ctx.globalAlpha = a * 0.8;
  ctx.drawImage(sw, cx - r, cy - r, r * 2, r * 2);
  ctx.restore();
}

const studs = new Map<number, HTMLCanvasElement>();
/** 작은 철 리벳 (원 테두리와 같은 철): 갈린 둥근 받침 + 볼록한 머리. sizePx = 화면에서의 지름 */
export function metalStud(sizePx: number) {
  const S = Math.max(6, Math.min(256, Math.ceil(sizePx))), hit = studs.get(S);
  if (hit) return hit;
  const N = 256, H = new Float32Array(N * N), px = 2 / N;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = (i + 0.5) * px - 1, y = (j + 0.5) * px - 1, r = Math.hypot(x, y);
    H[j * N + i] = 0.14 * smooth(0.6, 0.68, r) * (1 - smooth(0.86, 0.96, r)) + (r < 0.52 ? 0.42 * Math.sqrt(1 - (r / 0.52) ** 2 * 0.95) : 0) + (fbm(x * 9 + 30, y * 9 + 30, 3) - 0.5) * 0.03;
  }
  let c = canvasOf(N);
  const cx = c.getContext('2d')!, d = cx.createImageData(N, N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = (i + 0.5) * px - 1, y = (j + 0.5) * px - 1, r = Math.hypot(x, y), k = j * N + i, th = Math.atan2(y, x);
    const at = (a: number, b: number) => H[Math.min(N - 1, Math.max(0, b)) * N + Math.min(N - 1, Math.max(0, a))];
    const nx = (at(i - 1, j) - at(i + 1, j)) / (2 * px), ny = (at(i, j - 1) - at(i, j + 1)) / (2 * px), n = Math.hypot(nx, ny, 1);
    const df = Math.max(0, (-nx * 0.4 - ny * 0.52 + 0.75) / n), sp = Math.max(0, (-nx * 0.22 - ny * 0.29 + 0.93) / n) ** 30;
    const w = smooth(0.1, 0.95, 0.45 + 0.16 * Math.cos(th * 2 + 1) + 0.9 * (fbm(r * 40, th * 1.2 + 9, 2) - 0.5));
    const o = 0.25 + 0.75 * smooth(0.02, 0.1, Math.abs(r - 0.56));                          // 머리와 받침 사이 그늘
    for (let q = 0; q < 3; q++) d.data[k * 4 + q] = ([20, 23, 25][q] + 135 * w) * (0.15 + 0.95 * df) * o + sp * 130 * [1, 0.97, 0.88][q] * o;
    d.data[k * 4 + 3] = 255 * Math.max(0, Math.min(1, (0.97 - r) / px));
  }
  cx.putImageData(d, 0, 0);
  while (c.width > S) {                       // 반씩 줄여서 매끈하게
    const t = canvasOf(Math.max(S, Math.ceil(c.width / 2))), x = t.getContext('2d')!;
    x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, t.width, t.width); c = t;
  }
  if (studs.size > 12) studs.clear();
  studs.set(S, c);
  return c;
}
