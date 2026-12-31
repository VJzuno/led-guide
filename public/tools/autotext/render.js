// ZUNO 공용 렌더러: 송출 화면(/output, /photo)과 조작판 미리보기가 같은 계산을 쓰도록
window.ZR = (() => {
  const css = `
  @font-face {
    font-family: "ZunoFont";
    src: local("esamanru Bold"), local("esamanruBold"), local("esamanru-Bold"),
         local("이사만루체 Bold"), local("이사만루 Bold"), url("/fonts/esamanru-Bold.woff2") format("woff2");
    font-weight: 700;
  }
  .zr-text {
    font-family: "ZunoFont", "esamanru", "Black Han Sans", "Malgun Gothic", "Apple SD Gothic Neo", sans-serif,
                 "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji";
    font-weight: 700; color: #fff; text-align: center; white-space: nowrap; line-height: 1; position: relative;
  }
  .zr-text > div { line-height: 1; }
  .zr-text .emo { height: .85em; width: .85em; vertical-align: -0.115em; object-fit: contain; display: inline-block; }
  .pf { position: absolute; inset: 0; overflow: hidden; }
  .pf .bg { position: absolute; inset: 0; }
  .pf .bg img { position: absolute; inset: -8%; width: 116%; height: 116%; object-fit: cover; filter: blur(28px) brightness(.8); }
  .pf .pic { position: absolute; display: block; max-width: none; pointer-events: none; user-select: none; -webkit-user-drag: none; }
  `;
  const st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);

  // 피그마 ZUNO_AUTO_TEXT 비율: 860 높이에 400px, 자간 -4
  const FRAME_H = 860, BASE = 400, TRACK = -4, EDGE = 0.03;
  const FAMILY = `"ZunoFont", "esamanru", "Black Han Sans", "Malgun Gothic", "Apple SD Gothic Neo", sans-serif, "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji"`;
  const TEXT_W = 1200, TEXT_H = 369, PHOTO = 510;

  // ---------- iOS 이모지 ----------
  const E_H = 0.85, E_DROP = 0.115;
  const seg = new Intl.Segmenter("ko", { granularity: "grapheme" });
  const EMOJI_RE = /\p{Extended_Pictographic}|\p{Regional_Indicator}|⃣/u;
  const emo = new Map();
  const imgs = new Map();                   // key -> 불러온 iOS 이모지 이미지
  // 빈 하트(♡)는 iOS 빨간 하트로 바꿔서 보여줌 (원래 문구는 그대로 둠)
  const asEmoji = g => /^\u2661[\ufe0e\ufe0f]?$/.test(g) ? "\u2764\ufe0f" : g;
  const keyOf = g => [...g].map(c => c.codePointAt(0).toString(16)).join("-");

  function parts(line) {
    return [...seg.segment(line)].map(({ segment }) => {
      const g = asEmoji(segment);
      if (!EMOJI_RE.test(g)) return { t: g };
      const key = keyOf(g);
      return emo.get(key) === "ok" ? { e: key, t: g } : { t: g };
    });
  }
  // 실패한 이모지는 잠시 후 다시 시도 (프로그램이 처음 받는 중이었을 수 있음)
  const failAt = new Map();
  const emoSrc = new Map();                 // key -> 실제로 받아진 주소
  const emoUrls = key => {
    const ch = String.fromCodePoint(...key.split("-").map(h => parseInt(h, 16)));
    const noFe = key.split("-").filter(x => x !== "fe0f").join("-");
    const gh = v => `https://cdn.jsdelivr.net/gh/iamcal/emoji-data@master/img-apple-160/${v}.png`;
    return [`https://emojicdn.elk.sh/${encodeURIComponent(ch)}?style=apple`, gh(key), gh(noFe), gh(noFe + "-fe0f"),
      `https://cdn.jsdelivr.net/npm/emoji-datasource-apple@16.0.0/img/apple/64/${noFe}.png`];
  };
  function loadEmoji(key) {
    const v = emo.get(key);
    if (v === "ok") return Promise.resolve();
    if (v === "fail" && Date.now() - (failAt.get(key) || 0) < 6000) return Promise.resolve();
    if (v && v !== "fail") return v;
    // iOS 이모지 PNG: 큰 것(160px)부터, 안 되면 예비. 캔버스에서 픽셀을 재야 해서 crossOrigin 필요
    const p = new Promise(res => {
      const list = emoUrls(key);
      let i = 0;
      const next = () => {
        if (i >= list.length) { emo.set(key, "fail"); failAt.set(key, Date.now()); return res(); }
        const u = list[i++], img = new Image();
        img.crossOrigin = "anonymous";
        img.onload = () => { emo.set(key, "ok"); imgs.set(key, img); emoSrc.set(key, u); res(); };
        img.onerror = next;
        img.src = u;
      };
      next();
    });
    emo.set(key, p);
    return p;
  }
  const emojiKeys = text => [...seg.segment(text)].map(s => asEmoji(s.segment)).filter(g => EMOJI_RE.test(g)).map(keyOf);
  function fontReady(text) {
    return document.fonts?.load ? document.fonts.load("700 100px ZunoFont", text || "가").catch(() => {}) : Promise.resolve();
  }
  // 완전히 준비될 때까지 기다림(최대 20초)
  function ready(text) {
    return Promise.race([Promise.all([fontReady(text), ...emojiKeys(text).map(loadEmoji)]), new Promise(r => setTimeout(r, 20000))]);
  }
  // 첫 표시용: 오래 기다리지 않음(최대 2.5초). 늦게 준비된 건 renderSig가 바뀌는 걸 보고 다시 그린다
  function prepare(text) {
    return Promise.race([ready(text), new Promise(r => setTimeout(r, 2500))]);
  }
  // 지금 상태로 그렸을 때의 결과를 나타내는 값: 이모지 준비 상태나 폰트가 바뀌면 달라짐
  function renderSig(text) {
    return emojiKeys(text).map(k => emo.get(k) === "ok" ? "1" : "0").join("") + "|" + (fontOk() ? "f" : "-");
  }
  function retryFailed(text) {
    for (const k of emojiKeys(text)) if (emo.get(k) !== "ok") loadEmoji(k);
  }
  function fontOk() {
    try { return document.fonts.check("700 100px ZunoFont") && [...document.fonts].some(f => f.family.replace(/"/g, "") === "ZunoFont" && f.status === "loaded"); }
    catch { return false; }
  }
  function emojiStatus(text) {
    const ks = emojiKeys(text);
    return { total: ks.length, ok: ks.filter(k => emo.get(k) === "ok").length };
  }

  function fill(el, text) {
    el.textContent = "";
    for (const line of text.split("\n")) {
      const d = document.createElement("div");
      if (!line) d.textContent = " ";
      let buf = "";
      for (const p of parts(line)) {
        if (!p.e) { buf += p.t; continue; }
        if (buf) { d.appendChild(document.createTextNode(buf)); buf = ""; }
        const img = document.createElement("img");
        img.className = "emo"; img.alt = p.t; img.crossOrigin = "anonymous"; img.src = emoSrc.get(p.e) || "";
        d.appendChild(img);
      }
      if (buf) d.appendChild(document.createTextNode(buf));
      el.appendChild(d);
    }
  }

  // 실제 글자 모양(잉크) 크기 측정
  const ctx = document.createElement("canvas").getContext("2d");
  function ink(text, size) {
    ctx.font = `700 ${size}px ${FAMILY}`;
    const ls = size * (TRACK / BASE);
    const hasLS = "letterSpacing" in ctx;
    if (hasLS) ctx.letterSpacing = ls + "px";
    const lines = text.split("\n");
    let halfW = 0, top = Infinity, bottom = -Infinity;
    lines.forEach((l, i) => {
      const ps = parts(l);
      const txt = ps.filter(p => !p.e).map(p => p.t).join("");
      const nE = ps.filter(p => p.e).length;
      const m = ctx.measureText(txt || " ");
      let adv = (txt ? m.width : 0) + nE * (E_H * size + ls);
      if (!hasLS) adv += ls * [...txt].length;
      halfW = Math.max(halfW, adv / 2);
      if (txt && !nE) halfW = Math.max(halfW, adv / 2 + m.actualBoundingBoxLeft, m.actualBoundingBoxRight - adv / 2);
      const fA = m.fontBoundingBoxAscent ?? size * .88, fD = m.fontBoundingBoxDescent ?? size * .12;
      const base = i * size + (size - (fA + fD)) / 2 + fA;
      if (txt.trim()) { top = Math.min(top, base - m.actualBoundingBoxAscent); bottom = Math.max(bottom, base + m.actualBoundingBoxDescent); }
      if (nE) { top = Math.min(top, base - (E_H - E_DROP) * size); bottom = Math.max(bottom, base + E_DROP * size); }
    });
    if (!isFinite(top)) { top = 0; bottom = size; }
    return { w: halfW * 2, top, bottom, block: lines.length * size };
  }

  // ---------- 캔버스에 직접 그리기 ----------
  // 폰트의 높이 정보는 PC·OBS마다 다르게 읽힐 수 있어서, 한 번 그려본 뒤 실제로 칠해진 픽셀 범위를 재고
  // 그 범위가 W x H에 꽉 차도록 다시 그린다. 어디서 열어도 결과가 같다.
  const work = document.createElement("canvas");
  const wctx = work.getContext("2d", { willReadFrequently: true });

  // ---------- 글자별 크기 ----------
  // rich = 줄 배열, 줄 = [{ t: 글자들, s: 크기 배율 }]. 기본 배율 1. 전체는 어차피 캔버스에 꽉 맞춰지므로 상대 크기만 의미 있음
  const plainOf = rich => rich.map(l => l.map(r => r.t).join("")).join("\n");
  function toRich(text, rich) {
    if (Array.isArray(rich) && rich.length && plainOf(rich) === text) return rich;
    return text.split("\n").map(l => [{ t: l, s: 1 }]);
  }

  // ---------- 이사만루에 없는 글자 (한자 전부, 일본어 장음 ー, 일부 기호) ----------
  // 이사만루 파일에는 한자 4,620자가 '있음'으로 되어 있지만 모두 빈 그림이라, 그대로 쓰면 아무것도 안 보임 (하나씩 그려서 확인한 목록)
  // → PC에 있는 굵은 폰트로 그리고 획을 살짝 두껍게 함
  const MISSING = /[\p{Script=Han}\u00a9\u00ab\u00bb\u02bc\u02dc\u2010\u2011\u2013\u2014\u2016\u201b\u201f\u2022\u2034-\u2036\u2039\u203a\u203c\u2042\u207a-\u207e\u20a9\u21b0-\u21b4\u21bc\u21c0\u21c4\u21c5\u21cd\u21cf-\u21d1\u21d3\u21e0-\u21e3\u21e6-\u21e9\u2206\u2209\u220c\u2213\u221f\u2222\u2226\u2236\u2237\u2243\u2245\u2248\u2250\u2251\u2253\u225a\u2262\u2266\u2267\u226e-\u2273\u2276\u2277\u2279-\u227b\u2280\u2281\u2284\u2285\u228a\u228b\u2295-\u2297\u22a3\u22a4\u22bb\u22bc\u22ce\u22cf\u22da\u22db\u22ee\u2306\u2314\u246f-\u2473\u2483-\u2487\u24b6-\u24cf\u25b1\u25b5\u25b9\u25bf\u25c3\u25c9\u25ca\u25cc\u25e6\u25ef\u261d\u261f\u262f\u266f\u2716\u271a\u273d\u2756\u2776-\u277f\u278a-\u2793\u3012\u3016-\u3019\u301c\u301e-\u3020\u3036\u3094-\u3096\u30f7-\u30fc\u3231\u3239\u328a-\u3290\u3294\u329e\u32a5\u33cb]/u;
  const isMissing = ch => MISSING.test(ch);
  const HAN_FAMILY = `"Microsoft YaHei", "PingFang SC", "Hiragino Sans GB", "Noto Sans CJK SC", "Yu Gothic", "Malgun Gothic", sans-serif`;
  // 글자마다 더할 두께(글자 크기 대비). 획 사이 빈틈이 좁은 글자는 덜 더해서 획끼리 붙지 않게
  const boldCache = new Map();
  const bcv = document.createElement("canvas"); bcv.width = bcv.height = 260;
  const bctx = bcv.getContext("2d", { willReadFrequently: true });
  function boldOf(ch) {
    if (boldCache.has(ch)) return boldCache.get(ch);
    const N = 260, E = 200;
    bctx.clearRect(0, 0, N, N); bctx.font = `700 ${E}px ${HAN_FAMILY}`; bctx.fillStyle = "#000"; bctx.textBaseline = "alphabetic"; bctx.fillText(ch, 30, 200);
    const d = bctx.getImageData(0, 0, N, N).data, on = (x, y) => d[(y * N + x) * 4 + 3] > 127, gaps = [];
    // 가로·세로로 훑어서 획과 획 사이 거리를 모음
    for (let a = 0; a < N; a += 3) for (const v of [0, 1]) {
      let last = -1;
      for (let b = 0; b < N; b++) if (v ? on(a, b) : on(b, a)) { if (last >= 0 && b - last > 3) gaps.push(b - last - 1); last = b; }
    }
    gaps.sort((x, y) => x - y);
    const tight = gaps.length ? gaps[Math.floor(gaps.length * .1)] / E : 1;      // 가장 좁은 쪽 빈틈
    const w = Math.max(.006, Math.min(.03, tight * .4));                          // 빈틈의 40%까지만
    boldCache.set(ch, w); return w;
  }

  // lead: 행간 배율 (1 = 기본). 줄과 줄 사이만 벌리거나 좁힘
  const leadOf = v => Math.min(3, Math.max(.5, +v || 1));
  function paintLines(c, text, F, ox, oy, color, rich, lead = 1, track = 1) {
    const trk = TRACK / BASE + (track - 1);      // track: 자간 배율 (1 = 기본)
    const hasLS = "letterSpacing" in c;
    c.textBaseline = "alphabetic"; c.textAlign = "left"; c.fillStyle = color;
    const setF = (f, han) => { c.font = `700 ${f}px ${han ? HAN_FAMILY : FAMILY}`; if (hasLS) c.letterSpacing = f * trk + "px"; };
    const tw = (t, f) => c.measureText(t).width + (hasLS ? 0 : f * trk * [...t].length);
    const R = toRich(text, rich);
    // 줄마다: 크기별 조각 → 이모지/글자 조각으로 나눔
    const L = R.map(line => {
      const runs = [];
      for (const seg of line) {
        const f = F * (seg.s || 1), ls = f * trk;
        setF(f);
        let buf = "";
        const flush = () => { if (buf) { runs.push({ t: buf, f, w: tw(buf, f) }); buf = ""; } };
        const add = t => {
          for (const ch of t) {
            if (!isMissing(ch)) { buf += ch; continue; }
            flush(); setF(f, true); const b = boldOf(ch) * f, g = b + f * .025; runs.push({ t: ch, f, w: tw(ch, f) + g, b, dx: g / 2 }); setF(f);   // 두꺼워진 만큼 옆 글자와 간격도 벌림
          }
        };
        for (const p of parts(seg.t)) {
          if (p.e && imgs.has(p.e)) { flush(); runs.push({ e: p.e, f, w: E_H * f + ls }); }
          else add(p.t);
        }
        flush();
      }
      const w = runs.reduce((a, r) => a + r.w, 0) - (runs.length ? (track - 1) * runs[runs.length - 1].f : 0);   // 줄 끝에 남는 자간은 뺌
      const lh = Math.max(F * 0.3, ...line.map(sg => F * (sg.s || 1)));      // 줄 높이 = 그 줄에서 가장 큰 글자
      return { runs, w, lh };
    });
    let y = oy;
    for (const [i, ln] of L.entries()) {
      if (i) y += (lead - 1) * (L[i - 1].lh + ln.lh) / 2;
      let x = ox - ln.w / 2;
      const base = y + ln.lh * 0.84;
      for (const r of ln.runs) {
        if (r.e) { c.drawImage(imgs.get(r.e), x, base - (E_H - E_DROP) * r.f, E_H * r.f, E_H * r.f); }
        else {
          setF(r.f, !!r.b);
          if (r.b) { c.strokeStyle = color; c.lineWidth = r.b; c.lineJoin = "miter"; c.miterLimit = 2; c.strokeText(r.t, x + r.dx, base); }
          if (hasLS) c.fillText(r.t, x + (r.dx || 0), base);
          else { let xx = x + (r.dx || 0); for (const ch of r.t) { c.fillText(ch, xx, base); xx += c.measureText(ch).width + r.f * trk; } }
        }
        x += r.w;
      }
      y += ln.lh;
    }
    return { maxW: Math.max(0, ...L.map(l => l.w)), h: y - oy };
  }

  // 실제로 칠해진 픽셀 범위 (기준 크기 F에서)
  const bboxCache = new Map();
  function inkBox(text, rich, lead = 1, track = 1) {
    const R = toRich(text, rich);
    const key = JSON.stringify(R) + "\u0000" + lead + "/" + track + "\u0000" + renderSig(text);
    if (bboxCache.has(key)) return bboxCache.get(key);
    const F = 160;
    const maxS = Math.max(1, ...R.flat().map(r => r.s || 1));
    wctx.font = `700 ${F * maxS}px ${FAMILY}`;
    if ("letterSpacing" in wctx) wctx.letterSpacing = "0px";
    const guessW = Math.max(...R.map(l => wctx.measureText(l.map(r => r.t).join("")).width)) * 1.15 + F * maxS * 3
      + Math.max(0, track - 1) * F * maxS * Math.max(...R.map(l => l.map(r => r.t).join("").length));
    const guessH = R.reduce((a, l) => a + F * Math.max(...l.map(r => r.s || 1)), 0) * Math.max(1, lead) + F * maxS * 2;
    work.width = Math.min(16000, Math.ceil(guessW)); work.height = Math.min(16000, Math.ceil(guessH));
    wctx.clearRect(0, 0, work.width, work.height);
    const ox = work.width / 2, oy = F * maxS;
    paintLines(wctx, text, F, ox, oy, "#fff", R, lead, track);
    const { data, width: w, height: h } = wctx.getImageData(0, 0, work.width, work.height);
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0; y < h; y++) {
      const row = y * w * 4;
      for (let x = 0; x < w; x++) {
        if (data[row + x * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      }
    }
    const box = x1 < 0 ? null : { F, x0: x0 - ox, y0: y0 - oy, x1: x1 + 1 - ox, y1: y1 + 1 - oy };
    if (bboxCache.size > 300) bboxCache.clear();
    bboxCache.set(key, box);
    return box;
  }

  // canvas에 문구를 W x H에 꽉 차게 그림. ratio: 1 = 꽉 참
  function drawText(cv, text, W, H, ratio = 1, color = "#fff", rich, lead, track) {
    if (cv.width !== W) cv.width = W;
    if (cv.height !== H) cv.height = H;
    cv.style.width = W + "px"; cv.style.height = H + "px";
    const c = cv.getContext("2d");
    c.clearRect(0, 0, cv.width, cv.height);
    if (!text) return;
    lead = leadOf(lead); track = Math.min(2, Math.max(.8, +track || 1));
    const b = inkBox(text, rich, lead, track); if (!b) return;
    const pad = Math.max(4, H * EDGE);
    const r = Math.min(1, Math.max(.2, ratio || 1));
    const bw = b.x1 - b.x0, bh = b.y1 - b.y0;
    const fit = (w, h) => Math.min((W - pad * 2) / w, (H - pad * 2) / h);
    // 글자 크기는 기본 간격일 때 크기로 고정하고 간격만 움직임. 넓혀서 화면을 넘칠 때만 줄임
    const n = lead === 1 && track === 1 ? b : inkBox(text, rich);
    const s = Math.min(fit(n.x1 - n.x0, n.y1 - n.y0) * r, fit(bw, bh));
    // 잉크 박스 중심이 캔버스 중심에 오도록 원점 위치 계산
    const ox = W / 2 - (b.x0 + bw / 2) * s, oy = H / 2 - (b.y0 + bh / 2) * s;
    paintLines(c, text, b.F * s, ox, oy, color, rich, lead, track);
  }

  // el(.zr-text)에 문구를 W x H 캔버스에 꽉 차게 배치. ratio: 1 = 꽉 참
  function layoutText(el, text, W, H, ratio = 1, rich, lead, track) {
    if (el.tagName === "CANVAS") return drawText(el, text, W, H, ratio, el.dataset.color || "#fff", rich, lead, track);
    if (!text) { el.textContent = ""; return; }
    const pad = Math.max(4, H * EDGE), REF = 100;
    const m = ink(text, REF);
    const r = Math.min(1, Math.max(.2, ratio || 1));
    const s = Math.min((W - pad * 2) / m.w, (H - pad * 2) / (m.bottom - m.top)) * r;
    const size = REF * s;
    el.style.fontSize = size + "px";
    el.style.letterSpacing = size * (TRACK / BASE) + "px";
    el.style.top = ((m.block / 2) - (m.top + m.bottom) / 2) * s + "px";
    fill(el, text);
  }

  // ---------- 사진 ----------
  // ph = { file, w, h, cx, cy, s, bg, radius }
  //   s: 캔버스 너비 대비 사진 너비, cx/cy: 캔버스 대비 사진 중심 위치(0~1), bg: none | blur | 색, radius: 모서리(%)
  // frame 구조: <div class="pf"><div class="bg"></div><img class="pic"></div>
  function drawPhoto(frame, ph) {
    const W = frame.clientWidth, H = frame.clientHeight;
    const bg = frame.querySelector(".bg"), pic = frame.querySelector(".pic");
    if (!ph) { pic.removeAttribute("src"); bg.innerHTML = ""; bg.style.background = "none"; frame.style.borderRadius = "0"; return; }
    // 사진은 클라우드에서 받아 둔 것(dataURL). 아직 없으면 받은 뒤 다시 그림
    const src = (window.ZAT && ZAT.photoSync(ph.file)) || "";
    if (!src && window.ZAT) ZAT.photo(ph.file).then(u => { if (u) drawPhoto(frame, ph); });
    if (src && pic.getAttribute("src") !== src) pic.src = src;
    const w = ph.s * W, h = w * (ph.h / ph.w);
    pic.style.width = w + "px"; pic.style.height = h + "px";
    pic.style.left = (ph.cx * W - w / 2) + "px"; pic.style.top = (ph.cy * H - h / 2) + "px";
    frame.style.borderRadius = (ph.radius || 0) + "%";
    if (ph.bg === "blur") {
      bg.style.background = "#000";
      if (src && (!bg.firstChild || bg.firstChild.getAttribute("src") !== src)) bg.innerHTML = `<img src="${src}" alt="">`;
    } else { bg.innerHTML = ""; bg.style.background = ph.bg && ph.bg !== "none" ? ph.bg : "none"; }
  }

  return { TEXT_W, TEXT_H, PHOTO, toRich, plainOf, prepare, ready, renderSig, retryFailed, fontOk, emojiStatus, layoutText, drawPhoto, clean: s => String(s ?? "").replace(/\r/g, "").split("\n").map(l => l.trim()).join("\n").trim() };
})();
