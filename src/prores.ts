/* ProRes 422 HQ (.mov) 인코딩: 프레임을 PNG로 그려 ffmpeg.wasm(prores_ks)에 넣음
 * - 인코더는 public/tools/vendor/ffmpeg (DJ 인스타와 같은 파일, 처음 쓸 때 한 번 약 30MB 받음)
 * - H.264 와 달리 4096 폭 제한이 없어서 원본 해상도 그대로 */

type FF = {
  load(o: { coreURL: string; wasmURL: string }): Promise<unknown>;
  writeFile(n: string, d: Uint8Array): Promise<unknown>;
  readFile(n: string): Promise<Uint8Array>;
  deleteFile(n: string): Promise<unknown>;
  exec(a: string[]): Promise<number>;
  on(e: 'log', f: (x: { message: string }) => void): void;
  off(e: 'log', f: (x: { message: string }) => void): void;
  terminate(): void;
};

const dir = () => new URL('tools/vendor/ffmpeg/', location.origin + import.meta.env.BASE_URL).href;
let ffP: Promise<FF> | null = null;

function loadScript(src: string) {
  return new Promise<void>((res, rej) => {
    if ((window as any).FFmpegWASM) return res();
    const s = document.createElement('script');
    s.src = src; s.onload = () => res(); s.onerror = () => rej(new Error('ProRes 인코더를 못 불러왔어요 (인터넷 연결 확인)'));
    document.head.appendChild(s);
  });
}

function getFF(): Promise<FF> {
  return (ffP ||= (async () => {
    await loadScript(dir() + 'ffmpeg.js');
    const f: FF = new (window as any).FFmpegWASM.FFmpeg();
    await f.load({ coreURL: dir() + 'ffmpeg-core.js', wasmURL: dir() + 'ffmpeg-core.wasm' });
    return f;
  })().catch((e) => { ffP = null; throw e; }));
}

/** ProRes 프로필: 0 Proxy · 1 LT · 2 422 · 3 HQ */
export const PROFILE = 3;

/** 59.94 → 60000/1001 처럼 NTSC 프레임레이트는 분수로 */
const rate = (fps: number) => {
  for (const b of [24, 30, 60, 120]) if (Math.abs(fps - b * 1000 / 1001) < 0.01) return `${b * 1000}/1001`;
  return String(Math.round(fps * 1000) / 1000);
};

const FOURCC = ['apco', 'apcs', 'apcn', 'apch'];
const SEG = 30; // 한 번에 인코딩할 프레임 수 (wasm 메모리 안에서 끝나도록 잘게)

/** 아무 그림이나 프레임 단위로 그려서 ProRes MOV (기본 422 HQ). w·h 는 짝수로 맞춤
 *  구간(SEG 프레임)마다 ffmpeg 로 ProRes 프레임만 만들어 꺼내고, MOV 파일은 여기서 직접 조립
 *  → wasm 메모리(약 2GB)에 결과 전체를 담지 않아서 큰 해상도·긴 영상도 됨 */
export async function encodeProRes(w: number, h: number, fps: number, frames: number,
  draw: (ctx: CanvasRenderingContext2D, i: number) => void, onProgress: (p: number) => void, profile = PROFILE): Promise<Blob> {
  w += w % 2; h += h % 2;
  onProgress(0.005);
  const f = await getFF();
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d', { alpha: false })!;
  const png = (i: number) => `p${String(i).padStart(5, '0')}.png`;
  const pkt = (i: number) => `q${String(i).padStart(5, '0')}.bin`;
  const parts: Blob[] = [], sizes: number[] = [];
  let pending: string[] = [];
  try {
    for (let s0 = 0; s0 < frames; s0 += SEG) {
      const n = Math.min(SEG, frames - s0);
      for (let k = 0; k < n; k++) {
        draw(ctx, s0 + k);
        const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'));
        if (!blob) throw new Error('프레임을 못 그렸어요 (캔버스가 너무 큼)');
        await f.writeFile(png(k), new Uint8Array(await blob.arrayBuffer()));
        pending.push(png(k));
        onProgress(0.01 + ((s0 + k + 0.5) / frames) * 0.98);
      }
      const code = await f.exec(['-framerate', rate(fps), '-i', 'p%05d.png', '-frames:v', String(n),
        '-c:v', 'prores_ks', '-profile:v', String(profile), '-pix_fmt', 'yuv422p10le', '-vendor', 'apl0',
        '-f', 'image2', '-start_number', '0', 'q%05d.bin']);
      for (const p of pending) await f.deleteFile(p).catch(() => undefined);
      pending = [];
      if (code !== 0) throw new Error(`ProRes 인코딩 오류 (${code})`);
      const seg: Uint8Array[] = [];
      for (let k = 0; k < n; k++) {
        const d = await f.readFile(pkt(k));
        await f.deleteFile(pkt(k)).catch(() => undefined);
        seg.push(d); sizes.push(d.length);
      }
      parts.push(new Blob(seg)); // 큰 영상은 브라우저가 디스크로 넘김
      onProgress(0.01 + ((s0 + n) / frames) * 0.98);
    }
    onProgress(1);
    return movFile(parts, sizes, w, h, fps, FOURCC[profile] || 'apch');
  } catch (e) {
    // 메모리 부족 등으로 멈추면 인코더를 새로 띄우게
    try { f.terminate(); } catch { /* ignore */ }
    ffP = null;
    throw e;
  } finally {
    for (const p of pending) await f.deleteFile(p).catch(() => undefined);
  }
}

/* ---------- 최소 QuickTime(.mov) 조립: 영상 트랙 1개, 프레임마다 키프레임 ---------- */
function box(type: string, ...body: Uint8Array[]) {
  const len = 8 + body.reduce((a, b) => a + b.length, 0);
  const out = new Uint8Array(len), dv = new DataView(out.buffer);
  dv.setUint32(0, len); for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  let o = 8; for (const b of body) { out.set(b, o); o += b.length; }
  return out;
}
function bytes(n: number, fill: (dv: DataView, u8: Uint8Array) => void) {
  const u8 = new Uint8Array(n); fill(new DataView(u8.buffer), u8); return u8;
}
const str = (u8: Uint8Array, o: number, s: string) => { for (let i = 0; i < s.length; i++) u8[o + i] = s.charCodeAt(i); };
const MATRIX = [0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000];

function movFile(parts: Blob[], sizes: number[], w: number, h: number, fps: number, fourcc: string): Blob {
  const r = rate(fps).split('/');
  const ts = r.length === 2 ? +r[0] : Math.round(fps * 1000), delta = r.length === 2 ? +r[1] : 1000;
  const n = sizes.length, dur = n * delta;
  const ftyp = box('ftyp', bytes(12, (_, u) => { str(u, 0, 'qt  '); u[4] = 0x20; u[5] = 0x05; u[6] = 0x03; str(u, 8, 'qt  '); }));
  const mdatHead = bytes(16, (dv, u) => { dv.setUint32(0, 1); str(u, 4, 'mdat'); });
  const total = sizes.reduce((a, b) => a + b, 0);
  new DataView(mdatHead.buffer).setBigUint64(8, BigInt(16 + total));
  let off = ftyp.length + 16;
  const co64 = bytes(8 + n * 8, (dv) => { dv.setUint32(4, n); for (let i = 0; i < n; i++) { dv.setBigUint64(8 + i * 8, BigInt(off)); off += sizes[i]; } });
  const stsz = bytes(12 + n * 4, (dv) => { dv.setUint32(8, n); for (let i = 0; i < n; i++) dv.setUint32(12 + i * 4, sizes[i]); });
  const colr = box('colr', bytes(10, (dv, u) => { str(u, 0, 'nclc'); dv.setUint16(4, 1); dv.setUint16(6, 1); dv.setUint16(8, 1); }));
  const entry = box(fourcc, bytes(78, (dv, u) => {
    dv.setUint16(6, 1);             // data reference index
    str(u, 12, 'appl');             // vendor
    dv.setUint32(16, 0); dv.setUint32(20, 1023); // temporal / spatial quality
    dv.setUint16(24, w); dv.setUint16(26, h);
    dv.setUint32(28, 72 << 16); dv.setUint32(32, 72 << 16);
    dv.setUint16(40, 1);            // frame count
    const name = 'Apple ProRes'; u[42] = name.length; str(u, 43, name);
    dv.setUint16(74, 24); dv.setInt16(76, -1);
  }), colr);
  const stsd = box('stsd', bytes(8, (dv) => dv.setUint32(4, 1)), entry);
  const stts = box('stts', bytes(16, (dv) => { dv.setUint32(4, 1); dv.setUint32(8, n); dv.setUint32(12, delta); }));
  const stsc = box('stsc', bytes(20, (dv) => { dv.setUint32(4, 1); dv.setUint32(8, 1); dv.setUint32(12, 1); dv.setUint32(16, 1); }));
  const stbl = box('stbl', stsd, stts, stsc, box('stsz', stsz), box('co64', co64));
  const hdlr = (t: string, sub: string, name: string) => box('hdlr', bytes(25 + name.length, (_, u) => { str(u, 4, t); str(u, 8, sub); str(u, 12, 'appl'); u[24] = name.length; str(u, 25, name); }));
  const vmhd = box('vmhd', bytes(12, (dv) => dv.setUint32(0, 1)));
  const dref = box('dref', bytes(8, (dv) => dv.setUint32(4, 1)), box('alis', bytes(4, (dv) => dv.setUint32(0, 1))));
  const minf = box('minf', vmhd, hdlr('dhlr', 'alis', 'Apple Alias Data Handler'), box('dinf', dref), stbl);
  const mdhd = box('mdhd', bytes(24, (dv) => { dv.setUint32(12, ts); dv.setUint32(16, dur); }));
  const mdia = box('mdia', mdhd, hdlr('mhlr', 'vide', 'Apple Video Media Handler'), minf);
  const mvTs = 1000, mvDur = Math.round(dur / ts * mvTs);
  const tkhd = box('tkhd', bytes(84, (dv) => {
    dv.setUint32(0, 0x0000000F); dv.setUint32(12, 1); dv.setUint32(20, mvDur);
    MATRIX.forEach((m, i) => dv.setUint32(40 + i * 4, m));
    dv.setUint32(76, w << 16); dv.setUint32(80, h << 16);
  }));
  const trak = box('trak', tkhd, mdia);
  const mvhd = box('mvhd', bytes(100, (dv) => {
    dv.setUint32(12, mvTs); dv.setUint32(16, mvDur); dv.setUint32(20, 0x10000); dv.setUint16(24, 0x100);
    MATRIX.forEach((m, i) => dv.setUint32(36 + i * 4, m));
    dv.setUint32(96, 2);
  }));
  const moov = box('moov', mvhd, trak);
  return new Blob([ftyp, mdatHead, ...parts, moov], { type: 'video/quicktime' });
}
