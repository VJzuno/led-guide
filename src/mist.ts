/** 가운데 원의 마법. 불꽃은 flame.ts(WebGL)가 그리고, 여기서는 시간과 불씨를 맡음.
 *  아래 그림 방식의 안개는 WebGL 을 못 쓰는 기기에서만 대신 나옴:
 *  뭉게뭉게 말리는 연기 고리 두 겹 (직선 결 없음). 검은 안개·철가루 덩어리·불씨가 같이 튐.
 *  중간에 흐려지지 않고 같은 진하기로 면 밖까지 완전히 빠져나감 → 지나간 가운데는 비어서 픽셀 가이드가 보임.
 *  그림은 한 번만 만들어 두고, 매 프레임에는 키우고 겹치기만 함 (가벼움).
 *  한 번의 폭발이 완전히 빠져나간 뒤 다음 것이 나오므로 루프가 끊기지 않음 */
import { fbm, smooth } from './metal';
import { drawFlame } from './flame';

const N = 1024, KINDS = 3, EMBERS = 90;
const EDGE = 0.8;                     // 그림 안에서 폭발 가장자리의 평균 반지름
type RGB = [number, number, number];
interface Magic { blast: HTMLCanvasElement[]; tar: HTMLCanvasElement[]; glow: RGB }
const cache = new Map<string, Magic>(), embers = new Map<string, HTMLCanvasElement>();
const mix = (a: RGB, b: RGB, k: number) => a.map((v, i) => Math.round(v + (b[i] - v) * k)) as RGB;
const css = (c: RGB, a: number) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
const rnd = (i: number, k: number) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); };
const canvas = (n: number) => { const c = document.createElement('canvas'); c.width = c.height = n; return c; };

/** 식은 연기 → 불꽃 → 가장 뜨거운 곳. 초록 계열이면 둠의 네온 초록, 다른 색이면 그 색으로 */
function heatRamp(tint: string): RGB[] {
  const n = parseInt(tint.replace('#', '').slice(0, 6), 16), c: RGB = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  if (c[1] > c[0] * 1.3 && c[1] > c[2] * 1.3) return [[1, 6, 3], [16, 92, 38], [34, 196, 66], [122, 252, 118], [234, 255, 218]];
  return [mix(c, [0, 0, 0], 0.86), mix(c, [0, 0, 0], 0.5), c, mix(c, [255, 255, 255], 0.45), mix(c, [255, 255, 255], 0.88)];
}

/** 끈적한 검은 덩어리: 두툼하게 찢어진 막 + 가장자리에 자석처럼 곤두선 철가루 + 떨어져 나간 가루 */
function tarMass(v: number, ramp: RGB[]) {
  const S = 768, c = canvas(S), x = c.getContext('2d')!, d = x.createImageData(S, S), F = new Float32Array(S * S), o = 53 * v + 17;
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const a = ((i + 0.5) / S) * 2 - 1, b = ((j + 0.5) / S) * 2 - 1, r = Math.hypot(a, b);
    if (r > 1 || r < 0.3) { F[j * S + i] = -1; continue; }
    const ux = a * 2.5 + 90, uy = b * 2.5 + 90;                             // 어느 쪽으로도 늘어나지 않은 덩어리
    const w = fbm(ux * 1.6 + o, uy * 1.6, 3) - 0.5, z = fbm(ux * 1.6 + 44, uy * 1.6 + o, 3) - 0.5;
    // 원에서 멀어질수록 줄어드는 덩어리. 가장자리는 잘게 너덜너덜
    F[j * S + i] = fbm(ux * 2 + w * 2.2 + o, uy * 2 + z * 2.2, 4) + (fbm(a * 26 + o, b * 26 + 70, 2) - 0.5) * 0.09 - 0.575 - 0.2 * smooth(0.55, 0.95, r) - 0.25 * (1 - smooth(0.4, 0.5, r));
  }
  for (let j = 1; j < S - 1; j++) for (let i = 1; i < S - 1; i++) {
    const k = j * S + i, f = F[k]; if (f < -0.02) continue;
    // 젖은 막처럼 비스듬한 면에만 초록빛이 살짝 비침
    const gx = (F[k + 1] - F[k - 1]) * 20, gy = (F[k + S] - F[k - S]) * 20, wet = Math.max(0, 1 - Math.abs(Math.hypot(gx, gy) - 0.75) * 2.4) * Math.max(0, -(gx * 0.5 + gy * 0.8) + 0.25), g = rnd(i * 0.73 + j * 1.91, v) * 9;
    for (let q = 0; q < 3; q++) d.data[k * 4 + q] = 3 + g + ramp[2][q] * wet * 0.34 + (q === 1 ? 4 : 0);
    d.data[k * 4 + 3] = 246 * smooth(-0.008, 0.012, f);
  }
  x.putImageData(d, 0, 0);
  x.lineCap = 'butt';
  for (let n = 0; n < 130000; n++) {
    const i = 2 + Math.floor(rnd(n, 11 + v) * (S - 4)), j = 2 + Math.floor(rnd(n, 23 + v) * (S - 4)), k = j * S + i, f = F[k];
    if (f < -0.12 || rnd(n, 31) > (f > 0 ? 0.3 : Math.exp(f * 48))) continue;                 // 가장자리에 몰리고 멀어지면 드문드문
    const t = Math.atan2(F[k + 2 * S] - F[k - 2 * S], F[k + 2] - F[k - 2]) + (rnd(n, 41) - 0.5) * 1.3, l = 0.7 + rnd(n, 43) ** 3 * 2.6, m = rnd(n, 47);
    // 대부분 검정, 일부만 금속처럼 반짝
    const col: RGB = m > 0.95 ? mix([128, 136, 132], ramp[3], 0.3) : m > 0.75 ? [44, 51, 47] : [6, 9, 7];
    x.strokeStyle = css(col, f > 0 ? 0.75 : 0.95); x.lineWidth = 0.6 + rnd(n, 53) * 0.7;
    x.beginPath(); x.moveTo(i - Math.cos(t) * l, j - Math.sin(t) * l); x.lineTo(i + Math.cos(t) * l, j + Math.sin(t) * l); x.stroke();
  }
  return c;
}

function ember(tint: string) {
  const hit = embers.get(tint);
  if (hit) return hit;
  const ramp = heatRamp(tint), c = canvas(64), e = c.getContext('2d')!, g = e.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, css(ramp[4], 1)); g.addColorStop(0.2, css(ramp[3], 0.9)); g.addColorStop(0.45, css(ramp[2], 0.3)); g.addColorStop(1, css(ramp[2], 0));
  e.fillStyle = g; e.fillRect(0, 0, 64, 64);
  embers.set(tint, c);
  return c;
}

function build(tint: string): Magic {
  const hit = cache.get(tint);
  if (hit) return hit;
  const ramp = heatRamp(tint), out: Magic = { blast: [], tar: [], glow: ramp[2] };
  const put = (d: Uint8ClampedArray, q: number, heat: number, a: number) => {
    const u = Math.min(3.999, Math.max(0, heat * 4)), k = u | 0;
    for (let c = 0; c < 3; c++) d[q + c] = ramp[k][c] + (ramp[k + 1][c] - ramp[k][c]) * (u - k);
    d[q + 3] = 255 * Math.min(1, Math.max(0, a));
  };
  for (let v = 0; v < KINDS; v++) {
    const c = canvas(N), o = 37 * v + 9;
    const X = c.getContext('2d')!, D = X.createImageData(N, N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = ((i + 0.5) / N) * 2 - 1, y = ((j + 0.5) / N) * 2 - 1, r = Math.hypot(x, y), q = (j * N + i) * 4;
      if (r > 1 || r < 0.14) continue;
      const cx = x / r, cy = y / r;
      // 크게 휘저어서 뭉게뭉게 말리는 연기 결 (방향 없이 고르게)
      const wx = fbm(x * 2.6 + o, y * 2.6 + 60, 3) - 0.5, wy = fbm(x * 2.6 + 90, y * 2.6 + o, 3) - 0.5;
      const px = x * 4.2 + wx * 4.4, py = y * 4.2 + wy * 4.4, puff = fbm(px + o + 20, py + 20, 5);
      const u = r / (EDGE + (fbm(cx * 1.5 + o + 40, cy * 1.5 + 40, 2) - 0.5) * 0.26 + (puff - 0.5) * 0.34);                  // u = 울퉁불퉁한 연기 윤곽까지의 비율
      if (u > 1.4) continue;
      const curl = 1 - Math.abs(2 * fbm(px * 1.3 + 80, py * 1.3 + o + 40, 4) - 1), fold = smooth(0.66, 1, curl);
      const soot = smooth(0.46, 0.6, fbm(px * 0.9 + 150, py * 0.9 + o, 4)), veil = smooth(0.3, 0.62, fbm(px * 0.6 + 170, py * 0.6 + o, 3));
      const grit = (rnd(i + j * 1.37, v + 3) - 0.5) * 0.5 + (fbm(x * 95 + 200, y * 95 + 200, 2) - 0.5) * 0.9;           // 거친 알갱이 노이즈
      const fog = 0.72 * smooth(0.8, 1, u) * (1 - smooth(0.98, 1.36, u)) * veil;                                        // 가장자리 밖의 검은 안개
      // 앞쪽은 짙고 안쪽으로 갈수록 성기게 풀리는 연기
      const body = smooth(0.52 - 0.26 * smooth(0.42, 0.8, u), 0.78 - 0.26 * smooth(0.42, 0.8, u), puff + 0.1 * fold) * smooth(0.4, 0.66, u) * (1 - smooth(0.9, 1.08, u));
      const heat = (0.2 + 0.42 * fold + 0.42 * smooth(0.38, 0.7, puff) + grit * 0.2) * (1 - 0.88 * soot) * (1 - 0.6 * smooth(0.86, 1.04, u));
      const a = body * (0.72 + 0.28 * fold);
      put(D.data, q, heat * Math.min(1, a / (fog + 0.001) * 0.8), Math.max(a * (1 + grit * 0.3), fog));
    }
    X.putImageData(D, 0, 0);
    out.blast.push(c); out.tar.push(tarMass(v, ramp));
  }
  if (cache.size > 3) cache.delete(cache.keys().next().value!);
  cache.set(tint, out);
  return out;
}

/** phase = 루프 안에서 지금 위치 (0..1), bursts = 루프 한 번에 몇 번 퍼지는지, seed = 면마다 다른 배치.
 *  한 번에 하나씩: 팡 터져서 같은 진하기로 면 밖까지 나가고, 다 빠져나간 뒤 다음 것 → 가운데에는 아무것도 남지 않음 */
export function drawMagic(ctx: CanvasRenderingContext2D, cx: number, cy: number, r0: number, rMax: number, phase: number, bursts: number, alpha: number, tint: string, seed: number, face: { x: number; y: number; w: number; h: number }, scale: number) {
  if (alpha <= 0.01) return;
  const at = phase * bursts, n0 = Math.floor(at) % bursts, p0 = at % 1;                        // 지금 몇 번째, 얼마나 퍼졌는지
  const spark = ember(tint), base = ctx.getTransform();
  ctx.save();
  const boom = (p: number) => 0.04 * (1 - Math.exp(-9 * p)) + 0.96 * Math.pow(p, 1.35);       // 천천히 피어나 약 1.5초에 면 끝에 닿고(4초 주기), 그대로 밀려 나감
  const put = (img: HTMLCanvasElement, rot: number, size: number, al: number, op: GlobalCompositeOperation) => {
    if (al <= 0.01) return;
    ctx.setTransform(base); ctx.translate(cx, cy); ctx.rotate(rot);
    ctx.globalAlpha = Math.min(1, al); ctx.globalCompositeOperation = op;
    ctx.drawImage(img, -size, -size, size * 2, size * 2);
  };

  const p = Math.min(1, p0 / 0.92);           // 마지막 8%는 비어 있는 틈
  if (p < 1 && !drawFlame(ctx, face.x, face.y, face.w, face.h, cx, cy, r0, rMax, p, alpha, heatRamp(tint), seed + n0 * 1.7, scale)) {
    const M = build(tint);
    const v = n0 % KINDS, turn = n0 * 2.1 + seed, born = smooth(0, 0.06, p);                    // turn = 폭발마다 다른 방향 (도는 것이 아님)
    // 터지는 순간 원 둘레에 번쩍이는 빛. 금방 꺼짐
    const flash = born * (1 - smooth(0.04, 0.24, p));
    if (flash > 0.01) {
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = alpha * flash;
      const halo = ctx.createRadialGradient(cx, cy, r0 * 0.9, cx, cy, r0 * 2.1);
      halo.addColorStop(0, css(M.glow, 0.5)); halo.addColorStop(0.35, css(M.glow, 0.18)); halo.addColorStop(1, css(M.glow, 0));
      ctx.fillStyle = halo; ctx.fillRect(cx - r0 * 2.2, cy - r0 * 2.2, r0 * 4.4, r0 * 4.4);
    }
    // 안쪽 연기까지 모두 면 밖으로 나가도록 면 반지름의 2.4배까지 커짐. 진하기는 처음부터 끝까지 그대로
    const size = (r0 * 0.9 + boom(p) * (rMax * 2.4 - r0 * 0.9)) / EDGE;
    // 뒤따르는 겹은 조금 느리게 커져서 두 겹이 서로 미끄러지며 뭉게뭉게 움직임
    put(M.blast[(v + 1) % KINDS], turn + 2.2, size * (0.92 - 0.12 * p), alpha * born * 0.8, 'source-over');
    put(M.blast[v], turn, size, alpha * born, 'source-over');
    put(M.tar[v], turn + 0.8, size * 0.96, alpha * born, 'source-over');
  }

  // 불씨
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < EMBERS; i++) {
    const n = i + seed * 131 + n0 * 977, q = (p0 - rnd(n, 1) * 0.1) / (0.5 + rnd(n, 7) * 0.38);     // 조금씩 시차를 두고 출발
    if (q <= 0 || q >= 1) continue;
    const e = 1 - Math.pow(1 - q, 1.15), rr = r0 + e * (1.2 * rMax - r0), th = rnd(n, 3) * Math.PI * 2;
    const size = r0 * (0.015 + rnd(n, 6) ** 2 * 0.045);
    ctx.setTransform(base); ctx.translate(cx + Math.cos(th) * rr, cy + Math.sin(th) * rr); ctx.rotate(th);
    ctx.globalAlpha = Math.min(1, alpha * smooth(0, 0.08, q) * (0.5 + 0.5 * Math.sin(q * 34 + i * 2.4) ** 2));
    ctx.drawImage(spark, -size, -size, size * 2, size * 2);
  }
  ctx.restore();
}
