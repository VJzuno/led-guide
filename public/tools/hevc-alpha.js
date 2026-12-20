/* HEVC with Alpha (.mov, hvc1) 인코딩: DJ 인스타 · 3D 로고 공용
 * Apple "HEVC Video with Alpha Interoperability Profile" 구조:
 *   색(레이어 0)과 알파(레이어 1)를 같은 프레임 구조의 HEVC 두 개로 인코딩한 뒤,
 *   알파 쪽 NAL 의 레이어/SPS/PPS 번호를 1로 바꿔 한 트랙에 합침. MOV 파일도 여기서 조립
 * - 인코더는 브라우저 내장 HEVC (WebCodecs VideoEncoder, 보통 그래픽카드). ffmpeg.wasm 의 x265 는 멈춰서 못 씀
 * - 색은 알파가 곱해진 값(premultiplied)으로 저장하고 SEI 에 표시
 */
(() => {
  const GOP = 30; // 키프레임 간격 (색과 알파가 같아야 함)

  /* ---------- 비트 읽기/쓰기 ---------- */
  class BR {
    constructor(b) { this.b = b; this.p = 0; }
    u(n) { let v = 0; while (n--) { v = v * 2 + ((this.b[this.p >> 3] >> (7 - (this.p & 7))) & 1); this.p++; } return v; }
    ue() { let z = 0; while (!this.u(1)) if (++z > 32) throw new Error('HEVC 헤더 해석 오류'); return 2 ** z - 1 + this.u(z); }
    se() { const k = this.ue(); return k & 1 ? (k + 1) / 2 : -k / 2; }
  }
  class BW {
    constructor() { this.a = []; this.n = 0; }
    u(v, n) {
      for (let i = n - 1; i >= 0; i--) {
        if (!(this.n & 7)) this.a.push(0);
        if (Math.floor(v / 2 ** i) % 2) this.a[this.n >> 3] |= 128 >> (this.n & 7);
        this.n++;
      }
    }
    ue(v) { const l = Math.floor(Math.log2(v + 1)); this.u(0, l); this.u(v + 1, l + 1); }
    copy(r, end) { while (r.p < end) this.u(r.u(1), 1); }
    trail() { this.u(1, 1); while (this.n & 7) this.u(0, 1); }
  }
  // 에뮬레이션 방지 바이트(00 00 03) 제거. map[i] = 원본 위치
  function unescape(nal, max = Infinity) {
    const out = [], map = []; let z = 0;
    for (let i = 0; i < nal.length && out.length < max; i++) {
      if (z >= 2 && nal[i] === 3) { z = 0; continue; }
      out.push(nal[i]); map.push(i); z = nal[i] ? 0 : z + 1;
    }
    return { out, map };
  }
  function escape(a) {
    const out = []; let z = 0;
    for (const b of a) {
      if (z >= 2 && b <= 3) { out.push(3); z = 0; }
      out.push(b); z = b ? 0 : z + 1;
    }
    return out;
  }
  const lastBit = (b) => { let i = b.length - 1; while (!b[i]) i--; let k = 0; while (!((b[i] >> k) & 1)) k++; return i * 8 + 7 - k; }; // rbsp 끝 표시 비트

  function splitNals(d) {
    const st = [];
    for (let i = 0; i + 2 < d.length;) {
      if (d[i + 2] > 1) i += 3;
      else if (d[i] === 0 && d[i + 1] === 0 && d[i + 2] === 1) { st.push(i); i += 3; } else i++;
    }
    return st.map((s, k) => {
      let e = k + 1 < st.length ? st[k + 1] : d.length;
      while (d[e - 1] === 0) e--;
      return d.subarray(s + 3, e);
    });
  }
  const nalType = (n) => (n[0] >> 1) & 63;

  /* ---------- SPS / PPS / 슬라이스 헤더 (1-서브레이어, I/P 프레임만) ---------- */
  function readRps(r, idx, sets, total) {
    const inter = idx ? r.u(1) : 0;
    if (inter) {
      const dIdx = idx === total ? r.ue() + 1 : 1;
      const ref = sets[idx - dIdx];
      const sign = r.u(1), dRps = (1 - 2 * sign) * (r.ue() + 1);
      const all = [...ref.map((x) => x), { d: 0, used: 0 }], res = [];
      for (const x of all) { const used = r.u(1), use = used ? 1 : r.u(1); if (use && x.d + dRps) res.push({ d: x.d + dRps, used }); }
      return res;
    }
    const nn = r.ue(), np = r.ue(), res = [];
    let d = 0; for (let i = 0; i < nn; i++) { d -= r.ue() + 1; res.push({ d, used: r.u(1) }); }
    d = 0; for (let i = 0; i < np; i++) { d += r.ue() + 1; res.push({ d, used: r.u(1) }); }
    return res;
  }
  function parseSps(nal) {
    const b = unescape(nal).out, r = new BR(b), s = {};
    r.p = 16 + 4; if (r.u(3)) throw new Error('지원하지 않는 SPS');
    r.u(1); s.ptl = b.slice(3, 15); r.p += 96; s.idPos = r.p;
    r.ue(); s.chroma = r.ue(); if (s.chroma !== 1) throw new Error('4:2:0 이 아님');
    s.w = r.ue(); s.h = r.ue();
    s.win = r.u(1) ? [r.ue(), r.ue(), r.ue(), r.ue()] : null;
    s.bl = r.ue(); s.bc = r.ue(); s.pocBits = r.ue() + 4;
    r.u(1); s.dpb = r.ue(); s.reorder = r.ue(); s.latency = r.ue();
    const min = r.ue() + 3; s.ctb = min + r.ue();
    r.ue(); r.ue(); r.ue(); r.ue();
    if (r.u(1)) throw new Error('scaling list 미지원');
    r.u(1); s.sao = r.u(1);
    if (r.u(1)) { r.u(8); r.ue(); r.ue(); r.u(1); }
    const n = r.ue(); s.rps = []; for (let i = 0; i < n; i++) s.rps.push(readRps(r, i, s.rps, n));
    s.longTerm = r.u(1); s.ltUsed = [];
    if (s.longTerm) { const k = r.ue(); for (let i = 0; i < k; i++) { r.u(s.pocBits); s.ltUsed.push(r.u(1)); } }
    s.tmvp = r.u(1); r.u(1); s.vuiPos = r.p;
    return s;
  }
  function parsePps(nal) {
    const r = new BR(unescape(nal).out), p = {}; r.p = 16;
    r.ue(); r.ue(); p.dep = r.u(1); p.outFlag = r.u(1); p.extra = r.u(3); r.u(1); p.cabacInit = r.u(1);
    p.l0 = r.ue() + 1; r.ue(); r.se(); r.u(1); r.u(1);
    if (r.u(1)) r.ue();
    r.se(); r.se(); p.chromaQp = r.u(1); p.wp = r.u(1); r.u(1); r.u(1);
    const tiles = r.u(1); p.wpp = r.u(1); if (tiles) throw new Error('타일 미지원');
    p.lfAcross = r.u(1); p.dbOverride = 0; p.dbOff = 0;
    if (r.u(1)) { p.dbOverride = r.u(1); p.dbOff = r.u(1); if (!p.dbOff) { r.se(); r.se(); } }
    if (r.u(1)) throw new Error('scaling list 미지원');
    p.lists = r.u(1); r.ue(); p.hdrExt = r.u(1);
    return p;
  }
  // 슬라이스 헤더의 PPS 번호 0 → 1. 헤더 끝의 정렬 비트까지 새로 쓰고 슬라이스 데이터는 그대로
  function alphaSlice(nal, s, p) {
    const { out, map } = unescape(nal, 400), r = new BR(out), t = nalType(nal);
    const irap = t >= 16 && t <= 23, idr = t === 19 || t === 20;
    r.p = 16; const first = r.u(1); if (irap) r.u(1);
    const idPos = r.p; if (r.ue() !== 0) throw new Error('PPS 번호 오류');
    const afterId = r.p;
    let dep = 0;
    if (!first) {
      if (p.dep) dep = r.u(1);
      const c = 1 << s.ctb; r.u(Math.ceil(Math.log2(Math.ceil(s.w / c) * Math.ceil(s.h / c))));
    }
    if (!dep) {
      r.u(p.extra); const type = r.ue(); // 0 B, 1 P, 2 I
      if (type === 0) throw new Error('B 프레임 미지원');
      if (p.outFlag) r.u(1);
      let refs = 0, tm = 0;
      if (!idr) {
        r.u(s.pocBits);
        let set;
        if (!r.u(1)) set = readRps(r, s.rps.length, s.rps, s.rps.length);
        else set = s.rps[s.rps.length > 1 ? r.u(Math.ceil(Math.log2(s.rps.length))) : 0];
        refs = set.filter((x) => x.used).length;
        if (s.longTerm) {
          const k = s.ltUsed.length, ns = k ? r.ue() : 0, np = r.ue();
          for (let i = 0; i < ns + np; i++) {
            if (i < ns) refs += s.ltUsed[k > 1 ? r.u(Math.ceil(Math.log2(k))) : 0];
            else { r.u(s.pocBits); refs += r.u(1); }
            if (r.u(1)) r.ue();
          }
        }
        if (s.tmvp) tm = r.u(1);
      }
      let saoL = 0, saoC = 0; if (s.sao) { saoL = r.u(1); saoC = r.u(1); }
      if (type === 1) {
        let n0 = p.l0; if (r.u(1)) n0 = r.ue() + 1;
        if (p.lists && refs > 1 && r.u(1)) for (let i = 0; i < n0; i++) r.u(Math.ceil(Math.log2(refs)));
        if (p.cabacInit) r.u(1);
        if (tm && n0 > 1) r.ue();
        if (p.wp) {
          r.ue(); r.se();
          const l = [], c = []; for (let i = 0; i < n0; i++) l.push(r.u(1)); for (let i = 0; i < n0; i++) c.push(r.u(1));
          for (let i = 0; i < n0; i++) { if (l[i]) { r.se(); r.se(); } if (c[i]) for (let k = 0; k < 4; k++) r.se(); }
        }
        r.ue();
      }
      r.se(); if (p.chromaQp) { r.se(); r.se(); }
      let off = p.dbOff; if (p.dbOverride && r.u(1)) { off = r.u(1); if (!off) { r.se(); r.se(); } }
      if (p.lfAcross && (saoL || saoC || !off)) r.u(1);
    }
    if (p.wpp) { const n = r.ue(); if (n) { const l = r.ue() + 1; r.p += n * l; } }
    if (p.hdrExt) r.p += r.ue() * 8;
    const end = r.p; // 여기서 1 0… 정렬 비트가 와야 정상
    if (r.u(1) !== 1) throw new Error('슬라이스 헤더 해석 오류');
    while (r.p & 7) if (r.u(1)) throw new Error('슬라이스 헤더 해석 오류');
    const data = nal.subarray(map[(r.p >> 3) - 1] + 1);
    const w = new BW(), q = new BR(out);
    w.copy(q, idPos); w.ue(1); q.p = afterId; w.copy(q, end); w.trail();
    w.a[1] |= 8; // nuh_layer_id = 1
    const h = escape(w.a), res = new Uint8Array(h.length + data.length);
    res.set(h); res.set(data, h.length);
    return res;
  }
  // PPS 번호와 PPS 가 가리키는 SPS 번호를 1로
  function alphaPps(nal) {
    const b = unescape(nal).out, r = new BR(b), w = new BW(), end = lastBit(b);
    w.copy(r, 16); r.ue(); r.ue(); w.ue(1); w.ue(1);
    w.copy(r, end); w.trail(); w.a[1] |= 8;
    return Uint8Array.from(escape(w.a));
  }
  // SPS 의 VUI 를 새로 씀: BT.709, 색은 제한 범위 / 알파는 전체 범위 (Apple 규격)
  function fixSps(nal, s, alpha) {
    const r = new BR(unescape(nal).out), w = new BW();
    w.copy(r, s.idPos); r.ue(); w.ue(alpha ? 1 : 0); w.copy(r, s.vuiPos);
    w.u(1, 1); w.u(0, 2); w.u(1, 1); w.u(5, 3); w.u(alpha ? 1 : 0, 1); w.u(1, 1); w.u(1, 8); w.u(1, 8); w.u(1, 8);
    w.u(0, 7); // chroma_loc … bitstream_restriction 없음 (timing 은 MOV 에 있음)
    w.u(0, 1); w.trail(); if (alpha) w.a[1] |= 8;
    return Uint8Array.from(escape(w.a));
  }
  function buildVps(s) {
    const w = new BW(), ptl = () => s.ptl.forEach((x) => w.u(x, 8));
    w.u(0x4001, 16); w.u(0, 4); w.u(3, 2); w.u(1, 6); w.u(0, 3); w.u(1, 1); w.u(0xffff, 16);
    ptl(); w.u(1, 1); w.ue(s.dpb); w.ue(s.reorder); w.ue(s.latency);
    w.u(1, 6); w.ue(1); w.u(3, 2); // 레이어 세트 1 = {0, 1}
    w.u(0, 1); w.u(1, 1); while (w.n & 7) w.u(1, 1); // timing 없음, 확장 시작
    w.u(s.ptl[11], 8); // PTL[1]: 레벨만
    w.u(0, 1); w.u(0x1000, 16); w.u(0, 3); // scalability_mask: 3번(AuxId), 1비트
    w.u(1, 1); w.u(1, 6); w.u(1, 1); // layer_id_in_nuh = 1, AuxId = 1 (알파)
    w.u(0, 4); w.u(0, 1); w.ue(0); // view_id_len, direct_dependency, num_add_layer_sets
    w.u(0, 1); w.u(0, 1); w.u(0, 1);
    w.ue(2); w.u(1, 1); ptl(); // PTL[2]: 알파 레이어 (Main)
    w.ue(0); w.u(0, 2); w.u(1, 2); w.u(2, 2);
    w.ue(0); w.u(s.w, 16); w.u(s.h, 16); w.u(1, 1); w.u(s.chroma, 2); w.u(s.bl, 4); w.u(s.bc, 4);
    w.u(s.win ? 1 : 0, 1); if (s.win) s.win.forEach((x) => w.ue(x));
    w.u(1, 1); w.u(0, 1); w.u(1, 1); // max_one_active_ref, poc_lsb_aligned, poc_lsb_not_present
    w.u(0, 1); w.ue(s.dpb); w.ue(s.dpb); w.ue(s.reorder); w.ue(s.latency);
    w.ue(0); w.u(0, 1); w.ue(0); w.u(0, 1); // dep type, non-VUI 확장, VUI 없음
    w.u(0, 1); w.trail();
    return Uint8Array.from(escape(w.a));
  }
  function buildSei() { // alpha_channel_info (165), premultiplied
    const w = new BW();
    w.u(0, 1); w.u(1, 3); w.u(0, 3); w.u(0, 9); w.u(255, 9); w.u(0, 1); w.u(0, 1); w.trail();
    return Uint8Array.from(escape([0x4e, 0x01, 165, w.a.length, ...w.a, 0x80]));
  }

  /* ---------- MOV ---------- */
  const u8 = (n) => [n & 255], u16 = (n) => [(n >> 8) & 255, n & 255], u32 = (n) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
  const str = (s) => [...s].map((c) => c.charCodeAt(0));
  const box = (t, ...p) => { const b = p.flat(); return [...u32(b.length + 8), ...str(t), ...b]; };
  const full = (t, flags, ...p) => box(t, u32(flags), ...p);
  // codec: { type, name, ext (샘플 설명에 넣을 박스), brands }
  function hvcC(sets) {
    const arr = (t, nals) => [0x80 | t, ...u16(nals.length), ...nals.flatMap((x) => [...u16(x.length), ...x])];
    return box('hvcC', [1, ...sets.sps[0].ptl], [0xf0, 0, 0xfc, 0xfd, 0xf8, 0xf8, 0, 0, 0x0f, 4], // 1 temporal layer, nested, 4바이트 길이
      arr(32, [sets.vps]), arr(33, sets.spsNal), arr(34, sets.ppsNal), arr(39, [sets.sei]));
  }
  function buildMov(o, codec, frames) {
    const { width: W, height: H, rate, tick } = o, n = frames.length, dur = n * tick;
    const colr = box('colr', str('nclc'), u16(1), u16(1), u16(1));
    const pasp = box('pasp', u32(1), u32(1));
    const name = codec.name;
    const entry = box(codec.type, [0, 0, 0, 0, 0, 0], u16(1), u16(0), u16(0), str('appl'), u32(0), u32(512), u16(W), u16(H),
      u32(0x480000), u32(0x480000), u32(0), u16(1), u8(name.length), str(name.padEnd(31, '\0')), u16(32), u16(0xffff), codec.ext, colr, pasp);
    const mat = [0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000].flatMap(u32);
    const keys = frames.map((f, i) => (f.key ? i + 1 : 0)).filter(Boolean);
    const ftyp = box('ftyp', str('qt  '), u32(0x200), str('qt  '), codec.brands.flatMap(str));
    const moov = (off) => box('moov',
      full('mvhd', 0, u32(0), u32(0), u32(rate), u32(dur), u32(0x10000), u16(0x100), u16(0), u32(0), u32(0), mat, u32(0), u32(0), u32(0), u32(0), u32(0), u32(0), u32(2)),
      box('trak',
        full('tkhd', 15, u32(0), u32(0), u32(1), u32(0), u32(dur), u32(0), u32(0), u16(0), u16(0), u16(0), u16(0), mat, u32(W * 65536), u32(H * 65536)),
        box('edts', full('elst', 0, u32(1), u32(dur), u32(0), u32(0x10000))),
        box('mdia',
          full('mdhd', 0, u32(0), u32(0), u32(rate), u32(dur), u16(0x7fff), u16(0)),
          full('hdlr', 0, str('mhlr'), str('vide'), u32(0), u32(0), u32(0), u8(0)),
          box('minf',
            full('vmhd', 1, u16(0x40), u16(0x8000), u16(0x8000), u16(0x8000)),
            full('hdlr', 0, str('dhlr'), str('url '), u32(0), u32(0), u32(0), u8(0)),
            box('dinf', full('dref', 0, u32(1), full('url ', 1))),
            box('stbl',
              full('stsd', 0, u32(1), entry),
              full('stts', 0, u32(1), u32(n), u32(tick)),
              full('stss', 0, u32(keys.length), keys.flatMap(u32)),
              full('stsc', 0, u32(1), u32(1), u32(n), u32(1)),
              full('stsz', 0, u32(0), u32(n), frames.flatMap((f) => u32(f.size))),
              full('stco', 0, u32(1), u32(off)))))));
    const head = ftyp.length + moov(0).length + 8;
    const total = frames.reduce((a, f) => a + f.size, 0);
    if (total > 0xf0000000) throw new Error('파일이 너무 커요');
    return new Blob([Uint8Array.from([...ftyp, ...moov(head), ...u32(total + 8), ...str('mdat')]), ...frames.flatMap((f) => f.parts)], { type: 'video/quicktime' });
  }

  /* ---------- 프레임 → YUV ---------- */
  // RGBA(straight) → 알파를 곱한 BT.709 제한 범위 I420 + 알파 평면
  function toYuv(px, W, H, base, alpha, off) {
    const cw = W >> 1, uo = off + W * H, vo = uo + cw * (H >> 1);
    for (let y = 0; y < H; y += 2) {
      for (let x = 0; x < W; x += 2) {
        let R = 0, G = 0, B = 0;
        for (let k = 0; k < 4; k++) {
          const q = (y + (k >> 1)) * W + x + (k & 1), i = q * 4, a = px[i + 3];
          alpha[off + q] = a;
          if (!a) { base[off + q] = 16; continue; }
          const m = a / 255, r = px[i] * m, g = px[i + 1] * m, b = px[i + 2] * m;
          base[off + q] = 16.5 + 0.182586 * r + 0.614231 * g + 0.062007 * b;
          R += r; G += g; B += b;
        }
        const c = (y >> 1) * cw + (x >> 1);
        base[uo + c] = 128.5 + (-0.100644 * R - 0.338572 * G + 0.439216 * B) / 4;
        base[vo + c] = 128.5 + (0.439216 * R - 0.398942 * G - 0.040274 * B) / 4;
      }
    }
    alpha.fill(128, uo, vo + cw * (H >> 1));
  }

  /* ---------- 인코딩 ---------- */
  const same = (x, y) => x.length === y.length && x.every((v, i) => v === y[i]);
  const config = (W, H, fps, mbps, mode) => ({
    codec: `hvc1.1.6.L${W * H * fps > 1920 * 1088 * 31 ? 153 : 123}.B0`, width: W, height: H, framerate: fps,
    bitrate: mbps * 1e6, hevc: { format: 'annexb' }, ...mode,
  });
  // 앞에서부터 되는 것: 화질 고정 → 비트레이트 → 지연 최소(B 프레임 안 쓰게)
  const MODES = [{ latencyMode: 'quality', bitrateMode: 'quantizer' }, { latencyMode: 'quality', bitrateMode: 'variable' }, { latencyMode: 'realtime', bitrateMode: 'variable' }];
  async function usable(W, H, fps) {
    const res = [];
    if (!window.VideoEncoder) return res;
    for (const m of MODES) {
      try { if ((await VideoEncoder.isConfigSupported(config(W, H, fps, 60, m))).supported) res.push(m); } catch {}
    }
    return res;
  }
  // 한 레이어 인코더: 프레임마다 슬라이스 NAL 을 모음
  function layer(W, H, fps, mbps, mode, q, fullRange) {
    const L = { frames: [], sps: null, pps: null, err: null };
    let lastTs = -1;
    const enc = new VideoEncoder({
      error: (e) => { L.err ||= e; },
      output: (c) => {
        try {
          if (c.timestamp <= lastTs) throw new Error('B 프레임 미지원');
          lastTs = c.timestamp;
          const d = new Uint8Array(c.byteLength); c.copyTo(d);
          const slices = [];
          for (const n of splitNals(d)) {
            const t = nalType(n);
            if (t < 32) slices.push(n);
            else if (t === 33 || t === 34) {
              const k = t === 33 ? 'sps' : 'pps';
              if (!L[k]) L[k] = n; else if (!same(L[k], n)) throw new Error('인코딩 설정이 중간에 바뀌었어요');
            }
          }
          L.frames.push(slices);
        } catch (e) { L.err ||= e; }
      },
    });
    enc.configure(config(W, H, fps, mbps, mode));
    L.add = async (data, i) => {
      const f = new VideoFrame(data, { format: 'I420', codedWidth: W, codedHeight: H, timestamp: Math.round(i * 1e6 / fps),
        colorSpace: { primaries: 'bt709', transfer: 'bt709', matrix: 'bt709', fullRange } });
      enc.encode(f, { keyFrame: i % GOP === 0, ...(mode.bitrateMode === 'quantizer' ? { hevc: { quantizer: q } } : {}) });
      f.close();
      while (enc.encodeQueueSize > 4 && !L.err) await new Promise((r) => setTimeout(r, 2));
      if (L.err) throw L.err;
    };
    L.end = async () => { await enc.flush(); if (L.err) throw L.err; };
    L.close = () => { if (enc.state !== 'closed') enc.close(); };
    return L;
  }
  async function encodeWith(o, mode) {
    const { width: W, height: H, frames: N } = o, fps = o.rate / o.tick;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d', { willReadFrequently: true });
    const base = layer(W, H, fps, 80, mode, 14, false), alpha = layer(W, H, fps, 50, mode, 10, true);
    try {
      const yb = new Uint8Array(W * H * 1.5), ya = new Uint8Array(W * H * 1.5);
      for (let i = 0; i < N; i++) {
        g.clearRect(0, 0, W, H); g.drawImage(await o.draw(i), 0, 0);
        toYuv(g.getImageData(0, 0, W, H).data, W, H, yb, ya, 0);
        await base.add(yb, i); await alpha.add(ya, i);
        o.onProgress?.((i + 1) / N, i + 1);
        if (i % 3 === 2) await new Promise((r) => setTimeout(r));
      }
      await base.end(); await alpha.end();
    } finally { base.close(); alpha.close(); }
    if (base.frames.length !== N || alpha.frames.length !== N) throw new Error('프레임 수가 맞지 않아요');
    const sb = parseSps(base.sps), sa = parseSps(alpha.sps), pa = parsePps(alpha.pps);
    const sets = { sps: [sb, sa], vps: buildVps(sb), sei: buildSei(),
      spsNal: [fixSps(base.sps, sb, false), fixSps(alpha.sps, sa, true)], ppsNal: [base.pps, alphaPps(alpha.pps)] };
    return buildMov(o, { type: 'hvc1', name: 'HEVC with Alpha', ext: hvcC(sets), brands: ['muxa'] }, base.frames.map((x, i) => {
      const y = alpha.frames[i];
      if (!x.length || !y.length || nalType(x[0]) !== nalType(y[0])) throw new Error('색과 알파의 프레임 종류가 달라요');
      const t = nalType(x[0]), parts = [...x, ...y.map((n) => alphaSlice(n, sa, pa))].flatMap((n) => [Uint8Array.from(u32(n.length)), n]);
      return { key: t >= 16 && t <= 23, size: parts.reduce((a, b) => a + b.length, 0), parts };
    }));
  }
  /* o: { width, height (짝수), rate, tick (fps = rate/tick), frames, draw(i) → 캔버스, onProgress(0~1, k) } → MOV Blob */
  async function encode(o) {
    const modes = await usable(o.width, o.height, o.rate / o.tick);
    if (!modes.length) throw new Error('이 브라우저는 HEVC 인코딩을 지원하지 않아요. 최신 Chrome(그래픽카드 있는 PC·맥)이나 Safari에서 열어 주세요');
    let err;
    for (const m of modes) { try { return await encodeWith(o, m); } catch (e) { err = e; console.warn('HEVC alpha', m, e); } }
    throw err;
  }
  window.HevcAlpha = { encode, buildMov };
})();
