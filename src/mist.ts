/** 가운데 원의 마법: 원에 붙어 하얗게 타는 불꽃 고리 + 바깥으로 말려 퍼지며 검은 안개로 변하는 불길 + 작은 불씨. 검은 그을음과, 철가루가 곤두선 끈적한 검은 덩어리가 같이 생김.
 *  그림은 한 번만 만들어 두고, 매 프레임에는 키우고 돌리고 겹치기만 함 (가벼움).
 *  모든 요소가 한 주기 안에서 나타났다 사라지므로 루프가 끊기지 않음 */
import { fbm, smooth } from './metal';

const N = 768, KINDS = 3, EMBERS = 90;
const HOLE = 0.42;                    // 고리 그림에서 로고 원이 차지하는 반지름
type RGB = [number, number, number];
interface Magic { ring: HTMLCanvasElement[]; fire: HTMLCanvasElement[]; smoke: HTMLCanvasElement[]; tar: HTMLCanvasElement[]; ember: HTMLCanvasElement; glow: RGB }
const cache = new Map<string, Magic>();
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
    const th = Math.atan2(b, a) + r * 0.5, s = 1.6 + r * 1.5, ux = Math.cos(th) * s + 90, uy = Math.sin(th) * s + 90;
    const w = fbm(ux * 1.6 + o, uy * 1.6, 3) - 0.5, z = fbm(ux * 1.6 + 44, uy * 1.6 + o, 3) - 0.5;
    // 원에서 멀어질수록 줄어드는 덩어리. 가장자리는 잘게 너덜너덜
    F[j * S + i] = fbm(ux * 2 + w * 2.2 + o, uy * 2 + z * 2.2, 4) + (fbm(a * 26 + o, b * 26 + 70, 2) - 0.5) * 0.09 - 0.53 - 0.2 * smooth(0.55, 0.95, r) - 0.25 * (1 - smooth(0.4, 0.5, r));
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

function build(tint: string): Magic {
  const hit = cache.get(tint);
  if (hit) return hit;
  const ramp = heatRamp(tint), out: Magic = { ring: [], fire: [], smoke: [], tar: [], ember: canvas(64), glow: ramp[2] };
  const put = (d: Uint8ClampedArray, q: number, heat: number, a: number) => {
    const u = Math.min(3.999, Math.max(0, heat * 4)), k = u | 0;
    for (let c = 0; c < 3; c++) d[q + c] = ramp[k][c] + (ramp[k + 1][c] - ramp[k][c]) * (u - k);
    d[q + 3] = 255 * Math.min(1, Math.max(0, a));
  };
  for (let v = 0; v < KINDS; v++) {
    const ring = canvas(N), fire = canvas(N), smoke = canvas(N), o = 37 * v + 9;
    const X = [ring, fire, smoke].map((c) => c.getContext('2d')!), D = X.map((x) => x.createImageData(N, N));
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = ((i + 0.5) / N) * 2 - 1, y = ((j + 0.5) / N) * 2 - 1, r = Math.hypot(x, y), q = (j * N + i) * 4;
      if (r > 1 || r < 0.26) continue;
      // 바깥으로 갈수록 느슨하게 샘플링 + 크게 휘저어서 뭉게뭉게 말리는 결
      const th = Math.atan2(y, x) + r * 0.35, s = 1.5 + r * 2.4, ux = Math.cos(th) * s + 60, uy = Math.sin(th) * s + 60;
      const wx = fbm(ux * 1.25 + o, uy * 1.25, 3) - 0.5, wy = fbm(ux * 1.25 + 31, uy * 1.25 + o + 21, 3) - 0.5;
      const px = ux * 1.7 + wx * 3.4, py = uy * 1.7 + wy * 3.4;
      const f = fbm(px + o, py, 5), curl = 1 - Math.abs(2 * fbm(px * 1.5 + 80, py * 1.5 + o + 40, 4) - 1);   // curl = 말린 가장자리의 밝은 실
      const fold = smooth(0.8, 0.99, curl);
      const grit = (rnd(i + j * 1.37, v + 3) - 0.5) * 0.5 + (fbm(x * 95 + 200, y * 95 + 200, 2) - 0.5) * 0.9;      // 거친 알갱이 노이즈
      const soot = smooth(0.44, 0.55, fbm(px * 1.25 + 140, py * 1.25 + o, 4));                                       // 검게 그을린 덩어리

      const mist = smooth(0.3, 0.66, fbm(ux * 1.1 + wx * 1.6 + 170, uy * 1.1 + wy * 1.6 + o, 4));                   // 부드러운 안개 결

      // 1) 원에 붙은 고리: 원 가까이는 하얗게, 멀어지며 혀처럼 갈라지고, 끝은 검은 안개로 서서히 변함
      const d = Math.max(0, (r - HOLE) / (1 - HOLE)), h = 1.04 - d * 3.3 + (f - 0.5) * 4.2 * smooth(0, 0.2, d) + (fold - 0.4) * 0.3 * smooth(0.03, 0.2, d);
      const s0 = soot * smooth(0.015, 0.13, d);
      put(D[0].data, q, (h * 0.9 + grit * 0.22) * (1 - 0.93 * s0) * (1 - 0.97 * smooth(0.12, 0.42, d)),
        Math.max(smooth(0.02, 0.5 - 0.3 * s0, h + 0.25 * s0) * (1 - smooth(0.4, 0.8, d)) * (1 + grit * 0.25), 0.8 * mist * smooth(0.06, 0.3, d) * (1 - smooth(0.35, 1, d))));

      // 2) 퍼지는 불길과, 같은 모양이 식은 연기
      const band = smooth(0.4, 0.62, r) * (1 - smooth(0.74, 0.99, r)), cut = 0.4 + 0.16 * Math.abs(r - 0.68) * 2;
      const body = smooth(cut, cut + 0.2, f);
      put(D[1].data, q, (0.3 + body * 0.36 + fold * 0.3 * body + grit * 0.26) * (1 - 0.85 * soot) * (1 - 0.92 * smooth(0.72, 0.93, r)), band * body * (0.3 + 0.7 * fold + 0.3 * smooth(0.55, 0.7, f)));
      put(D[2].data, q, (0.02 + body * 0.2 + fold * 0.14 + grit * 0.14) * (1 - 0.95 * soot) * (1 - 0.95 * smooth(0.62, 0.86, r)), Math.max(0.6 * mist * smooth(0.6, 0.8, r) * (1 - smooth(0.7, 1, r)), band * (smooth(cut - 0.04, cut + 0.22, f) * (0.5 + 0.35 * fold) * (1 - soot) + 0.82 * soot * smooth(0.34, 0.46, f))));
    }
    X.forEach((x, k) => x.putImageData(D[k], 0, 0));
    out.ring.push(ring); out.fire.push(fire); out.smoke.push(smoke); out.tar.push(tarMass(v, ramp));
  }
  const e = out.ember.getContext('2d')!, g = e.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, css(ramp[4], 1)); g.addColorStop(0.2, css(ramp[3], 0.9)); g.addColorStop(0.45, css(ramp[2], 0.3)); g.addColorStop(1, css(ramp[2], 0));
  e.fillStyle = g; e.fillRect(0, 0, 64, 64);
  if (cache.size > 3) cache.delete(cache.keys().next().value!);
  cache.set(tint, out);
  return out;
}

/** phase = 루프 안에서 지금 위치 (0..1), bursts = 루프 한 번에 몇 번 퍼지는지, seed = 면마다 다른 배치.
 *  고리는 늘 타고 있고, 불길은 한 번에 하나씩만 퍼짐: 끝까지 퍼지고 사라진 뒤 다음 것 → 지나간 자리에는 픽셀 가이드가 보임 */
export function drawMagic(ctx: CanvasRenderingContext2D, cx: number, cy: number, r0: number, rMax: number, phase: number, bursts: number, alpha: number, tint: string, seed: number) {
  if (alpha <= 0.01) return;
  const at = phase * bursts, n0 = Math.floor(at) % bursts, p0 = at % 1;                        // 지금 몇 번째, 얼마나 퍼졌는지
  const M = build(tint), base = ctx.getTransform();
  ctx.save();
  const put = (img: HTMLCanvasElement, rot: number, size: number, al: number, op: GlobalCompositeOperation) => {
    if (al <= 0.01) return;
    ctx.setTransform(base); ctx.translate(cx, cy); ctx.rotate(rot);
    ctx.globalAlpha = Math.min(1, al); ctx.globalCompositeOperation = op;
    ctx.drawImage(img, -size, -size, size * 2, size * 2);
  };

  // 퍼지는 불길: 뜨거운 불꽃으로 나와서 검은 안개로 변하며 사라짐
  const p = Math.min(1, p0 / 0.96);
  if (p < 1) {
    const e = 1 - Math.pow(1 - p, 1.6), R = r0 * 1.3 + e * (rMax * 1.25 - r0 * 1.3), v = n0 % KINDS, turn = n0 * 2.1 + seed;
    const a = alpha * smooth(0, 0.08, p) * Math.pow(1 - p, 0.75), hot = 1 - smooth(0.2, 0.75, p);
    put(M.smoke[v], turn + p * 0.3, R * 1.04, a, 'source-over');
    put(M.smoke[(v + 1) % KINDS], turn + 2.6 + p * 0.5, R * 0.86, a * 0.6, 'source-over');
    put(M.fire[v], turn + p * 0.3, R * 1.04, a * (0.12 + 0.88 * hot), 'source-over');
    put(M.fire[(v + 2) % KINDS], turn + 1.3 + p * 0.55, R * 0.9, a * 0.5 * hot, 'lighter');
    put(M.tar[v], turn + 0.8 + p * 0.38, R * 1.0, a * (0.9 - 0.5 * p), 'source-over');
  }

  // 원 둘레의 빛 + 늘 타고 있는 고리 (두 장이 번갈아 나타나 끊임없이 일렁임)
  ctx.setTransform(base); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = alpha;
  const beat = 0.6 + 0.4 * (smooth(0.82, 1, p0) + (1 - smooth(0, 0.35, p0)));                  // 퍼지기 직전에 세지고 퍼지며 잦아듦
  const halo = ctx.createRadialGradient(cx, cy, r0 * 0.9, cx, cy, r0 * 2.1);
  halo.addColorStop(0, css(M.glow, 0.5 * beat)); halo.addColorStop(0.35, css(M.glow, 0.18 * beat)); halo.addColorStop(1, css(M.glow, 0));
  ctx.fillStyle = halo; ctx.fillRect(cx - r0 * 2.2, cy - r0 * 2.2, r0 * 4.4, r0 * 4.4);
  for (const k of [0, 0.5]) {
    const n = Math.floor(at + k) % bursts, w = (at + k) % 1, al = Math.sqrt(Math.sin(Math.PI * w) ** 2);
    put(M.ring[(n + (k ? 1 : 0)) % KINDS], n * 1.7 + (k ? 2.4 : 0) + seed + w * 0.35, (r0 / HOLE) * (0.9 + 0.2 * w + 0.08 * (beat - 0.6)), alpha * al, 'source-over');
    put(M.tar[(n + (k ? 2 : 1)) % KINDS], n * 2.3 + (k ? 1.1 : 0) + seed * 1.7 + w * 0.5, (r0 / HOLE) * (0.92 + 0.3 * w), alpha * al, 'source-over');
  }

  // 불씨
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < EMBERS; i++) {
    const n = i + seed * 131 + n0 * 977, q = (p0 - rnd(n, 1) * 0.35) / (0.4 + rnd(n, 7) * 0.24);     // 조금씩 시차를 두고 출발
    if (q <= 0 || q >= 1) continue;
    const e = 1 - Math.pow(1 - q, 1.7), rr = r0 + e * (0.3 + rnd(n, 2) * 0.7) * (rMax - r0), th = rnd(n, 3) * Math.PI * 2 + e * (0.15 + 0.4 * rnd(n, 4)) + Math.sin(q * 7 + i) * 0.03;
    const size = r0 * (0.015 + rnd(n, 6) ** 2 * 0.045);
    ctx.setTransform(base); ctx.translate(cx + Math.cos(th) * rr, cy + Math.sin(th) * rr); ctx.rotate(th);
    ctx.globalAlpha = Math.min(1, alpha * smooth(0, 0.08, q) * Math.pow(1 - q, 0.7) * (0.5 + 0.5 * Math.sin(q * 34 + i * 2.4) ** 2));
    ctx.drawImage(M.ember, -size * (1 + 1.6 * (1 - q)), -size, size * 2 * (1 + 1.6 * (1 - q)), size * 2);   // 빠를수록 길게
  }
  ctx.restore();
}
