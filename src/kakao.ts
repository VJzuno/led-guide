/* 카톡방 배경(BG) · 프로필(PF) · 맥북 배경(MAC) 만들기
 * - 로고(투명 PNG)의 모양을 그대로 두고 색만 바꿈 (원래 색 / 단색 / 그라데이션)
 * - 배경: 세로 화면, 로고를 어둡게 깔아 둠 · 프로필: 정사각형, 로고를 또렷하게
 * - 맥북 배경: PC 카톡방 창(400×600), 배경과 같은 설정(크기·밝기·위치)으로 */
import type { KakaoKit, KakaoLogo, KakaoStyle, Project } from './types';
import { getProject, updateProject, uid } from './store';
import { deliverMany } from './export';

/** 배경: 요즘 폰 화면 비율(9:19.5) · 프로필: 정사각형 */
export const KAKAO_BG = { w: 1290, h: 2796 };
export const KAKAO_PF = { w: 1080, h: 1080 };
export const KAKAO_MAC = { w: 400, h: 600 };
/** 맥북 배경 바탕색 (맥 카톡 채팅창 색에 맞춤, 색상 세트의 바탕색과 상관없이 고정) */
export const KAKAO_MAC_BG = '#151515';
export type KakaoKind = 'BG' | 'PF' | 'MAC';
export const KAKAO_KINDS: KakaoKind[] = ['BG', 'PF', 'MAC'];
const SIZE: Record<KakaoKind, { w: number; h: number }> = { BG: KAKAO_BG, PF: KAKAO_PF, MAC: KAKAO_MAC };

/** 새 색상 세트 (p 에서 값을 이어받아도 id 는 항상 새로) */
export const newStyle = (p: Partial<KakaoStyle> = {}): KakaoStyle => ({
  name: 'W', mode: 'solid', c1: '#ffffff', c2: '#2b4dff', dir: 'v', bg: '#000000', ...p, id: uid(),
});
export const newLogo = (src: string, name: string): KakaoLogo => ({
  id: uid(), name, src, bgSize: 50, bgDim: 32, bgY: 0, pfSize: 80, styles: [newStyle()], v: 2,
});

/** 예전 기본 크기(76% · 70%) 그대로인 로고를 새 기본 50%로 (한 번만, 직접 바꾼 크기는 그대로) */
export function migrateKit(pid: string) {
  const k = kitOf(getProject(pid));
  if (!k.logos.some((l) => (l.v || 1) < 2)) return;
  editKit(pid, (kit) => {
    for (const l of kit.logos) {
      if ((l.v || 1) >= 2) continue;
      if (l.bgSize === 76 || l.bgSize === 70) l.bgSize = 50;
      l.v = 2;
    }
  });
}

/* ---------- 저장 ---------- */
export const kitOf = (p?: Project): KakaoKit => p?.kakao || { logos: [] };
export function editKit(pid: string, fn: (k: KakaoKit) => void) {
  const p = getProject(pid);
  if (!p) return;
  const k = structuredClone(kitOf(p));
  fn(k);
  updateProject(pid, { kakao: k });
}
export function editLogo(pid: string, lid: string, fn: (l: KakaoLogo) => void) {
  editKit(pid, (k) => { const l = k.logos.find((x) => x.id === lid); if (l) fn(l); });
}
export function editStyle(pid: string, lid: string, sid: string, fn: (s: KakaoStyle) => void) {
  editLogo(pid, lid, (l) => { const s = l.styles.find((x) => x.id === sid); if (s) fn(s); });
}

/** 이미지를 w×h 로 줄임. 한 번에 많이 줄이면 (특히 사파리) 가장자리가 거칠어져서 반씩 여러 번 줄임 */
export function resample(src: CanvasImageSource & { width?: number; height?: number; naturalWidth?: number; naturalHeight?: number }, w: number, h: number) {
  w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
  let cur: CanvasImageSource = src;
  let cw = (src as any).naturalWidth || (src as any).width, ch = (src as any).naturalHeight || (src as any).height;
  while (cw / 2 >= w && ch / 2 >= h) {
    const nw = Math.round(cw / 2), nh = Math.round(ch / 2);
    const t = document.createElement('canvas'); t.width = nw; t.height = nh;
    const g = t.getContext('2d')!; g.imageSmoothingQuality = 'high'; g.drawImage(cur, 0, 0, nw, nh);
    cur = t; cw = nw; ch = nh;
  }
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d')!; g.imageSmoothingQuality = 'high'; g.drawImage(cur, 0, 0, w, h);
  return c;
}

/** 저장하는 로고 긴 변 (배경 폭 1290px · 프로필 1080px 에 100% 로 써도 줄이기만 하도록) */
const LOGO_MAX = 2000;
/** 처음 읽을 때 한도 (아이폰 캔버스 메모리) */
const READ_MAX = 4096;

/** 로고 파일 → data URL
 *  - 투명 여백은 잘라냄 (여백 때문에 로고가 작게·흐리게 나오지 않게)
 *  - 긴 변 최대 2000px, 손실 없는 PNG. 너무 크면(사진 같은 로고) webp 고화질로 */
export async function kakaoLogoUrl(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    // decode() 는 큰 이미지에서 끝나지 않는 경우가 있어 onload 로 기다림
    const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('이미지를 읽지 못했어요')); i.src = url; });
    // 1) 원본 크기(한도 안)로 읽기
    const k0 = Math.min(1, READ_MAX / Math.max(img.naturalWidth, img.naturalHeight));
    const full = k0 < 1 ? resample(img, img.naturalWidth * k0, img.naturalHeight * k0) : resample(img, img.naturalWidth, img.naturalHeight);
    // 2) 투명 여백 자르기
    const g = full.getContext('2d', { willReadFrequently: true })!;
    const { data, width: W, height: H } = g.getImageData(0, 0, full.width, full.height);
    let x0 = W, y0 = H, x1 = -1, y1 = -1;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (data[(y * W + x) * 4 + 3] > 6) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
    let src: HTMLCanvasElement = full;
    if (x1 >= x0 && (x0 > 0 || y0 > 0 || x1 < W - 1 || y1 < H - 1)) {
      const pad = 2; // 가장자리 안티에일리어싱 보존
      x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(W - 1, x1 + pad); y1 = Math.min(H - 1, y1 + pad);
      src = document.createElement('canvas'); src.width = x1 - x0 + 1; src.height = y1 - y0 + 1;
      src.getContext('2d')!.drawImage(full, x0, y0, src.width, src.height, 0, 0, src.width, src.height);
    }
    // 3) 긴 변 최대 2000px
    const k = Math.min(1, LOGO_MAX / Math.max(src.width, src.height));
    const out = k < 1 ? resample(src, src.width * k, src.height * k) : src;
    // 4) PNG(손실 없음) · 300KB 넘으면 webp 고화질 (동기화 문서 한도 1MB)
    let u = out.toDataURL('image/png');
    if (u.length > 400_000) {
      const w = out.toDataURL('image/webp', 0.95);
      if (w.startsWith('data:image/webp') && w.length < u.length) u = w;
    }
    if (u.length > 400_000) {
      const s2 = resample(out, out.width * 0.7, out.height * 0.7);
      const w = s2.toDataURL('image/webp', 0.92);
      u = w.startsWith('data:image/webp') ? w : s2.toDataURL('image/png');
    }
    return u;
  } finally { URL.revokeObjectURL(url); }
}

/* ---------- 그리기 ---------- */
const imgCache = new Map<string, Promise<HTMLImageElement>>();
export function loadImg(src: string) {
  let p = imgCache.get(src);
  if (!p) {
    p = new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
    imgCache.set(src, p);
    if (imgCache.size > 40) imgCache.delete(imgCache.keys().next().value!);
  }
  return p;
}

/** 로고를 색 바꿔서 w×h 캔버스로 */
function tinted(img: HTMLImageElement, w: number, h: number, s: KakaoStyle) {
  const c = resample(img, w, h);
  const g = c.getContext('2d')!;
  if (s.mode === 'original') return c;
  g.globalCompositeOperation = 'source-in';
  if (s.mode === 'gradient') {
    const gr = s.dir === 'h' ? g.createLinearGradient(0, 0, c.width, 0) : g.createLinearGradient(0, 0, 0, c.height);
    gr.addColorStop(0, s.c1); gr.addColorStop(1, s.c2);
    g.fillStyle = gr;
  } else g.fillStyle = s.c1;
  g.fillRect(0, 0, c.width, c.height);
  return c;
}

/** 배경/프로필 한 장 그리기. scale < 1 이면 미리보기용으로 작게 */
export async function drawKakao(canvas: HTMLCanvasElement, logo: KakaoLogo, s: KakaoStyle, kind: KakaoKind, scale = 1) {
  const S = SIZE[kind];
  const bgLike = kind !== 'PF'; // 배경 · 맥북 배경: 로고를 어둡게
  const W = Math.round(S.w * scale), H = Math.round(S.h * scale);
  canvas.width = W; canvas.height = H;
  const g = canvas.getContext('2d')!;
  g.fillStyle = kind === 'MAC' ? KAKAO_MAC_BG : s.bg || '#000000';
  g.fillRect(0, 0, W, H);
  let img: HTMLImageElement;
  try { img = await loadImg(logo.src); } catch { return canvas; }
  const ar = img.naturalWidth / img.naturalHeight || 1;
  // 폭 기준 크기, 너무 세로로 긴 로고는 높이로 제한
  const pct = (bgLike ? logo.bgSize : logo.pfSize) / 100;
  let w = W * pct, h = w / ar;
  const maxH = (bgLike ? W : H) * pct;
  if (h > maxH) { h = maxH; w = h * ar; }
  const x = (W - w) / 2;
  const y = (H - h) / 2 + (bgLike ? (logo.bgY / 100) * H : 0);
  g.globalAlpha = bgLike ? Math.max(0, Math.min(1, logo.bgDim / 100)) : 1;
  g.drawImage(tinted(img, w, h, s), x, y, w, h);
  g.globalAlpha = 1;
  return canvas;
}

/* ---------- 파일 ---------- */
const safe = (s: string) => (s || '').trim().replace(/[\\/:*?"<>|]+/g, '_').replace(/\s+/g, '_');
/** 예: TM_Seoul_BG.png · TM_Seoul_PF.png · TM_Seoul_MAC.png (색 이름이 비었으면 로고 이름만) */
export const kakaoFileName = (logo: KakaoLogo, s: KakaoStyle, kind: KakaoKind) =>
  [safe(logo.name) || 'LOGO', safe(s.name)].filter(Boolean).join('_') + `_${kind}.png`;

const toBlob = (c: HTMLCanvasElement) => new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('PNG 만들기 실패'))), 'image/png'));

/** 묶음 파일 이름: 행사명_카카오톡 */
export const kakaoZipName = (pid: string) => `${safe(getProject(pid)?.name || '') || '행사'}_카카오톡.zip`;

/** 로고·색상 세트 목록을 BG+PF+MAC PNG로 저장 (여러 장이면 PC는 ZIP "행사명_카카오톡.zip", 아이폰은 공유 시트) */
export async function exportKakao(pid: string, items: { logo: KakaoLogo; style: KakaoStyle }[], kinds: KakaoKind[] = KAKAO_KINDS, onProgress?: (d: number, t: number) => void) {
  const files: { name: string; blob: Blob }[] = [];
  const total = items.length * kinds.length;
  for (const { logo, style } of items) for (const kind of kinds) {
    const c = await drawKakao(document.createElement('canvas'), logo, style, kind);
    files.push({ name: kakaoFileName(logo, style, kind), blob: await toBlob(c) });
    onProgress?.(files.length, total);
    await new Promise((r) => setTimeout(r, 0));
  }
  await deliverMany(files, kakaoZipName(pid));
  return files.length;
}
