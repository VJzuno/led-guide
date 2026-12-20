/* HAP Alpha (.mov, Hap5 = DXT5 + Snappy) 인코딩: DJ 인스타 · 3D 로고 공용
 * Resolume 등 윈도우/맥 VJ 프로그램용 투명 영상. 알파는 straight (곱하지 않은 색)
 * - MOV 조립은 hevc-alpha.js 의 HevcAlpha.buildMov 를 같이 씀 (먼저 불러와야 함)
 */
(() => {
  /* ---------- DXT5 ---------- */
  const R = new Float64Array(16), G = new Float64Array(16), B = new Float64Array(16), A = new Uint8Array(16);
  const cols = new Float64Array(12);
  const to565 = (r, g, b) => (Math.max(0, Math.min(31, Math.round(r * 31 / 255))) << 11) | (Math.max(0, Math.min(63, Math.round(g * 63 / 255))) << 5) | Math.max(0, Math.min(31, Math.round(b * 31 / 255)));
  function tryPair(c0, c1) { // 두 끝색으로 16픽셀 색인을 정하고 오차 계산
    if (c0 < c1) { const t = c0; c0 = c1; c1 = t; }
    for (let k = 0; k < 2; k++) {
      const c = k ? c1 : c0, r = c >> 11, g = (c >> 5) & 63, b = c & 31;
      cols[k * 3] = (r << 3) | (r >> 2); cols[k * 3 + 1] = (g << 2) | (g >> 4); cols[k * 3 + 2] = (b << 3) | (b >> 2);
    }
    for (let j = 0; j < 3; j++) { cols[6 + j] = (2 * cols[j] + cols[3 + j]) / 3; cols[9 + j] = (cols[j] + 2 * cols[3 + j]) / 3; }
    let bits = 0, err = 0;
    for (let i = 15; i >= 0; i--) {
      let best = 1e9, bi = 0;
      for (let k = 0; k < 4; k++) {
        const dr = R[i] - cols[k * 3], dg = G[i] - cols[k * 3 + 1], db = B[i] - cols[k * 3 + 2], e = dr * dr + dg * dg + db * db;
        if (e < best) { best = e; bi = k; }
      }
      bits = bits * 4 + bi; err += best;
    }
    return { c0, c1, bits, err };
  }
  function block(px, W, x, y, out, o) {
    let any = 0, lo = 255, hi = 0, n = 0, mr = 0, mg = 0, mb = 0;
    for (let i = 0; i < 16; i++) {
      const p = ((y + (i >> 2)) * W + x + (i & 3)) * 4, a = px[p + 3];
      A[i] = a; any |= a; if (a < lo) lo = a; if (a > hi) hi = a;
      if (a) { R[i] = px[p]; G[i] = px[p + 1]; B[i] = px[p + 2]; mr += R[i]; mg += G[i]; mb += B[i]; n++; }
    }
    if (!any) return; // 완전 투명 = 0으로 채운 블록 그대로
    mr /= n; mg /= n; mb /= n;
    // 알파: 최대/최소 사이 8단계
    out[o] = hi; out[o + 1] = lo;
    if (hi > lo) {
      let acc = 0, nb = 0, q = o + 2;
      for (let i = 0; i < 16; i++) {
        const s = Math.round((hi - A[i]) * 7 / (hi - lo)); // 0 = 최대, 7 = 최소
        acc |= (s === 0 ? 0 : s === 7 ? 1 : s + 1) << nb; nb += 3;
        while (nb >= 8) { out[q++] = acc & 255; acc >>= 8; nb -= 8; }
      }
    }
    // 색: 투명 픽셀은 평균색으로 채워 가장자리가 검게 물들지 않게
    let rr = 0, rg = 0, rb = 0, gg = 0, gb = 0, bb = 0;
    for (let i = 0; i < 16; i++) {
      if (!A[i]) { R[i] = mr; G[i] = mg; B[i] = mb; continue; }
      const r = R[i] - mr, g = G[i] - mg, b = B[i] - mb;
      rr += r * r; rg += r * g; rb += r * b; gg += g * g; gb += g * b; bb += b * b;
    }
    let f;
    if (rr + gg + bb < 1) { const c = to565(mr, mg, mb); f = tryPair(c, c); }
    else {
      let vr = rr + rg + rb || 1, vg = rg + gg + gb || 1, vb = rb + gb + bb || 1;
      for (let k = 0; k < 4; k++) {
        const a = rr * vr + rg * vg + rb * vb, b = rg * vr + gg * vg + gb * vb, c = rb * vr + gb * vg + bb * vb, l = Math.hypot(a, b, c) || 1;
        vr = a / l; vg = b / l; vb = c / l;
      }
      let t0 = 1e9, t1 = -1e9;
      for (let i = 0; i < 16; i++) { const t = (R[i] - mr) * vr + (G[i] - mg) * vg + (B[i] - mb) * vb; if (t < t0) t0 = t; if (t > t1) t1 = t; }
      f = tryPair(to565(mr + vr * t1, mg + vg * t1, mb + vb * t1), to565(mr + vr * t0, mg + vg * t0, mb + vb * t0));
      for (let pass = 0; pass < 2 && f.err > 16; pass++) { // 최소제곱으로 끝색 다듬기
        let aa = 0, ab = 0, b2 = 0; const s = [0, 0, 0], t = [0, 0, 0];
        for (let i = 0; i < 16; i++) {
          const w = [1, 0, 2 / 3, 1 / 3][(Math.floor(f.bits / 4 ** i)) & 3], v = 1 - w;
          aa += w * w; ab += w * v; b2 += v * v;
          s[0] += w * R[i]; s[1] += w * G[i]; s[2] += w * B[i]; t[0] += v * R[i]; t[1] += v * G[i]; t[2] += v * B[i];
        }
        const d = aa * b2 - ab * ab; if (Math.abs(d) < 1e-6) break;
        const e0 = s.map((x, j) => (x * b2 - t[j] * ab) / d), e1 = t.map((x, j) => (x * aa - s[j] * ab) / d);
        const h = tryPair(to565(...e0), to565(...e1)); if (h.err >= f.err) break; f = h;
      }
    }
    out[o + 8] = f.c0 & 255; out[o + 9] = f.c0 >> 8; out[o + 10] = f.c1 & 255; out[o + 11] = f.c1 >> 8;
    let b = f.bits; for (let k = 12; k < 16; k++) { out[o + k] = b % 256; b = Math.floor(b / 256); }
  }
  function dxt5(px, W, H) {
    const out = new Uint8Array(W * H); let o = 0;
    for (let y = 0; y < H; y += 4) for (let x = 0; x < W; x += 4, o += 16) block(px, W, x, y, out, o);
    return out;
  }

  /* ---------- Snappy ---------- */
  const table = new Int32Array(1 << 15);
  function snappy(d) {
    const n = d.length, out = new Uint8Array(32 + n + Math.ceil(n / 6)); let o = 0;
    for (let v = n; ; v = Math.floor(v / 128)) { if (v < 128) { out[o++] = v; break; } out[o++] = (v & 127) | 128; }
    const lit = (s, e) => {
      const l = e - s - 1; if (l < 0) return;
      if (l < 60) out[o++] = l << 2;
      else if (l < 256) { out[o++] = 60 << 2; out[o++] = l; }
      else if (l < 65536) { out[o++] = 61 << 2; out[o++] = l & 255; out[o++] = l >> 8; }
      else { out[o++] = 62 << 2; out[o++] = l & 255; out[o++] = (l >> 8) & 255; out[o++] = l >> 16; }
      out.set(d.subarray(s, e), o); o += l + 1;
    };
    table.fill(-1);
    let i = 0, start = 0;
    while (i + 4 <= n) {
      const w = d[i] | (d[i + 1] << 8) | (d[i + 2] << 16) | (d[i + 3] << 24), h = Math.imul(w, 0x1e35a7bd) >>> 17, c = table[h];
      table[h] = i;
      if (c < 0 || i - c > 65535 || d[c] !== d[i] || d[c + 1] !== d[i + 1] || d[c + 2] !== d[i + 2] || d[c + 3] !== d[i + 3]) { i++; continue; }
      lit(start, i);
      let len = 4; while (i + len < n && d[c + len] === d[i + len]) len++;
      const off = i - c; i += len; start = i;
      while (len > 0) { const l = Math.min(64, len); out[o++] = ((l - 1) << 2) | 2; out[o++] = off & 255; out[o++] = off >> 8; len -= l; }
    }
    lit(start, n);
    return out.slice(0, o);
  }

  /* o: { width, height (4의 배수), rate, tick (fps = rate/tick), frames, draw(i) → 캔버스, onProgress(0~1, k) } → MOV Blob */
  async function encode(o) {
    const { width: W, height: H, frames: N } = o;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d', { willReadFrequently: true }), frames = [];
    let last = performance.now();
    for (let i = 0; i < N; i++) {
      g.clearRect(0, 0, W, H); g.drawImage(await o.draw(i), 0, 0);
      const raw = dxt5(g.getImageData(0, 0, W, H).data, W, H), z = snappy(raw), small = z.length < raw.length;
      const body = small ? z : raw, l = body.length;
      // 8바이트 헤더: 길이 0(3바이트) + 종류(BE: DXT5 Snappy, AE: DXT5 무압축) + 길이 4바이트
      const head = Uint8Array.from([0, 0, 0, small ? 0xbe : 0xae, l & 255, (l >> 8) & 255, (l >> 16) & 255, l >>> 24]);
      frames.push({ key: true, size: l + 8, parts: [head, body] });
      o.onProgress?.((i + 1) / N, i + 1);
      if (performance.now() - last > 100) { await new Promise((r) => setTimeout(r)); last = performance.now(); }
    }
    return HevcAlpha.buildMov(o, { type: 'Hap5', name: 'Hap Alpha', ext: [], brands: [] }, frames);
  }
  window.HapAlpha = { encode };
})();
