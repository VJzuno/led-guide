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

/** 로고 파일 → data URL (투명 유지, 긴 변 최대 1200px, webp 우선) */
export async function kakaoLogoUrl(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const k = Math.min(1, 1200 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * k));
    c.height = Math.max(1, Math.round(img.naturalHeight * k));
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    let out = c.toDataURL('image/webp', 0.92);
    if (!out.startsWith('data:image/webp')) out = c.toDataURL('image/png');
    return out;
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
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
  const g = c.getContext('2d')!;
  g.imageSmoothingQuality = 'high';
  g.drawImage(img, 0, 0, c.width, c.height);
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
