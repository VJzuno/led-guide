/* FrameSun: 프레임 딜레이 테스트 패턴 (FrameSun_60fps.mp4 와 같은 모양)
 * - 1초 = fps 칸. 바늘(보라 쐐기)이 한 프레임에 한 칸씩 돌고, 가운데 원에 1~fps 번호
 * - 매초 첫 프레임(1)은 노란 원 + 노란 바늘 → 두 화면 사진을 찍어 칸 차이 = 딜레이 프레임
 * 앱(src/framesun.ts)과 도구(frame-delay.html)가 같이 씀. 어떤 크기 사각형에도 그릴 수 있음 */

export const FS = {
  bg: '#000000', border: '#D1D0E6', ray: '#3E3C5C', label: '#9B98D3', labelOn: '#FFFFFF',
  wedge: '#5A2DD6', yellow: '#EAED00', ring: '#FFFFFF', num: '#FFFFFF', numOn: '#000000',
};
const FONT = 'Pretendard, "JetBrains Mono", ui-monospace, Menlo, sans-serif';

/** 1초 안 칸 수: 59.94 → 60, 29.97 → 30 */
export const slotsFor = (fps) => Math.max(1, Math.round(fps));

/**
 * (x, y, w, h) 사각형 안에 FrameSun 한 장
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} frame 0부터 세는 전체 프레임 번호
 * @param {number} fps
 * @param {{border?: boolean, label?: string}} [o]
 */
export function drawFrameSun(ctx, x, y, w, h, frame, fps, o = {}) {
  const n = slotsFor(fps), k = ((frame % n) + n) % n; // 0..n-1 (화면 번호는 k+1)
  const first = k === 0;
  const cx = x + w / 2, cy = y + h / 2;
  const u = Math.min(w, h) / 1080; // 1080 높이 기준 크기
  const R = 150 * u;               // 가운데 원
  const LR = 470 * u;              // 숫자 링
  const far = Math.hypot(w, h);    // 바깥 끝 (클립됨)
  const ang = (i) => -Math.PI / 2 + (i * Math.PI * 2) / n;

  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  ctx.fillStyle = FS.bg; ctx.fillRect(x, y, w, h);

  // 바늘 (현재 칸 쐐기: 원 가장자리 → 바깥 끝)
  const half = Math.PI / n;
  const a = ang(k);
  ctx.fillStyle = first ? FS.yellow : FS.wedge;
  ctx.beginPath();
  ctx.moveTo(cx + Math.cos(a - half * 0.5) * R, cy + Math.sin(a - half * 0.5) * R);
  ctx.lineTo(cx + Math.cos(a - half) * far, cy + Math.sin(a - half) * far);
  ctx.lineTo(cx + Math.cos(a + half) * far, cy + Math.sin(a + half) * far);
  ctx.lineTo(cx + Math.cos(a + half * 0.5) * R, cy + Math.sin(a + half * 0.5) * R);
  ctx.closePath(); ctx.fill();

  // 방사선 (숫자 자리 앞뒤는 비움)
  ctx.strokeStyle = FS.ray; ctx.lineWidth = Math.max(1, 2 * u);
  const gap = 26 * u;
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    if (i === k) continue;
    const c = Math.cos(ang(i)), s = Math.sin(ang(i));
    ctx.moveTo(cx + c * (R + 6 * u), cy + s * (R + 6 * u)); ctx.lineTo(cx + c * (LR - gap), cy + s * (LR - gap));
    ctx.moveTo(cx + c * (LR + gap), cy + s * (LR + gap)); ctx.lineTo(cx + c * far, cy + s * far);
  }
  ctx.stroke();

  // 숫자 링
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const fs = (n > 60 ? 20 : 26) * u;
  for (let i = 0; i < n; i++) {
    const on = i === k;
    ctx.font = `${on ? 800 : 600} ${Math.max(6, fs)}px ${FONT}`;
    ctx.fillStyle = on ? (first ? '#000' : FS.labelOn) : FS.label;
    ctx.fillText(String(i + 1), cx + Math.cos(ang(i)) * LR, cy + Math.sin(ang(i)) * LR);
  }

  // 가운데 원 + 번호
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2);
  if (first) { ctx.fillStyle = FS.yellow; ctx.fill(); }
  else { ctx.fillStyle = FS.bg; ctx.fill(); ctx.lineWidth = 8 * u; ctx.strokeStyle = FS.ring; ctx.stroke(); }
  ctx.fillStyle = first ? FS.numOn : FS.num;
  ctx.font = `800 ${Math.round((k + 1 >= 100 ? 95 : 130) * u)}px ${FONT}`;
  ctx.fillText(String(k + 1), cx, cy + 6 * u);

  // 이름표 (면 이름 등)
  if (o.label) {
    ctx.font = `700 ${Math.max(8, 30 * u)}px ${FONT}`;
    ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.fillStyle = FS.label;
    ctx.fillText(o.label, x + 24 * u, y + 20 * u);
  }

  // 바깥 테두리
  if (o.border !== false) {
    const bw = Math.max(2, 6 * u);
    ctx.strokeStyle = FS.border; ctx.lineWidth = bw;
    ctx.strokeRect(x + bw / 2, y + bw / 2, w - bw, h - bw);
  }
  ctx.restore();
}
