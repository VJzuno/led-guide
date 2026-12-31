/** 가운데 원에서 터져 나오는 마법 불꽃 (WebGL). 매 프레임 모양을 새로 계산해서 불꽃 혀가 실제로 길어지고 휘고 풀림.
 *  하얗게 터진 고리 → 밖으로 밀려나며 불꽃 혀가 자람 → 가운데부터 비고, 면 끝을 지난 뒤 얇게 풀려 사라짐. 돌지 않음.
 *  시간(p)만으로 정해지므로 미리보기·PNG·영상이 모두 같고 루프가 끊기지 않음.
 *  WebGL 을 못 쓰는 기기에서는 false 를 돌려주고, mist.ts 의 그림 방식이 대신함 */
const MAX = 1024;               // 한 면을 그리는 최대 해상도 (긴 변)

const VS = 'attribute vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }';
const FS = `
precision highp float;
uniform sampler2D tex;
uniform vec2 res, mid;          // 그리는 크기, 원 중심 (픽셀, 아래가 0)
uniform float r0, rm, p, seed;  // 원 반지름(픽셀), 면 모서리까지(원 반지름 단위), 진행 0..1, 배치
uniform vec3 ramp[5];
float ns(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.-2.*f);
  vec2 g = texture2D(tex, (i.xy + vec2(37.,239.)*i.z + f.xy + .5)/256.).rg; return mix(g.x, g.y, f.z); }
float fbm(vec3 x){ float s = 0., a = .5; for (int i = 0; i < 4; i++) { s += a*ns(x); a *= .5; x = x*2.03 + vec3(17.3, 9.1, 3.7); } return s/.9375; }
float fb3(vec3 x){ return (ns(x)*.5 + ns(x*2.03+7.1)*.25 + ns(x*4.1+3.3)*.125)/.875; }
vec3 heat(float h){ h = clamp(h, 0., 1.)*4.; vec3 c = mix(ramp[0], ramp[1], clamp(h, 0., 1.)); c = mix(c, ramp[2], clamp(h-1., 0., 1.)); c = mix(c, ramp[3], clamp(h-2., 0., 1.)); return mix(c, ramp[4], clamp(h-3., 0., 1.)); }
void main(){
  vec2 q = (gl_FragCoord.xy - mid)/r0; float r = length(q); vec2 dir = q/max(r, .001);
  // 앞머리 반지름: 터진 뒤 약 40% 지점(4초 주기면 1.5초)에 면 끝에 닿고 계속 밀려 나감
  float F = .85 + (1.32*rm - .85)*(1. - exp(-p))/.6321;
  if (r > F*1.75 || r < .7) { gl_FragColor = vec4(0.); return; }
  float t = p*3.6 + seed*11.3, age = smoothstep(0., .45, p);
  // 결은 불길과 같이 밖으로 흘러감. 점점 크게 휘어서 혀가 말림
  float S = pow(F, .72); vec2 a = q/S;
  vec2 w = vec2(fb3(vec3(a*1.5 + seed*3.1, t*.55)), fb3(vec3(a*1.5 + 41.7, t*.55 + 9.))) - .5;
  vec2 b = a + w*mix(.35, 1.15, age);
  vec2 w2 = vec2(fb3(vec3(b*3.4 + 13.1, t*.8)), fb3(vec3(b*3.4 + 71.3, t*.8 + 5.))) - .5;
  b += w2*mix(.12, .34, age);
  float n = fbm(vec3(b*2.3 + seed*7.7, t*.6)), m = fbm(vec3(b*5.8 + 23.9, t*.9 + 31.));
  float vein = 1. - abs(2.*m - 1.); vein = smoothstep(.62, 1., vein);                         // 불꽃 속 밝은 실
  // 울퉁불퉁한 앞머리: 각도마다 튀어나온 혀 + 휘어진 결
  float lick = fb3(vec3(dir*2.6 + w*1.4 + seed*5.3, t*.35)) - .5;
  float tongue = fb3(vec3(dir*7. + w*2.6 + seed*2.3, r/S*.9 - t*.5)) - .5;
  float u = r/F/(1. + lick*mix(.25, .75, age) + tongue*mix(.3, .85, age)) + (n - .5)*mix(.18, .5, age);
  float hole = mix(.12, .66, smoothstep(0., .6, p)), front = 1. - smoothstep(.9, 1.04, u);
  float back = smoothstep(hole - .1, hole + .3, u);
  float thin = mix(.2, .4, age) + .45*smoothstep(.5, 1., p);                                  // 면을 다 지난 뒤에만 풀려서 사라짐
  float dens = smoothstep(thin, thin + .26, n*.75 + vein*.3 + .16*smoothstep(.6, .95, u));
  float body = front*back*dens;
  // 검은 그을음과 철가루
  float soot = smoothstep(.48, .62, fbm(vec3(b*1.7 + 90.2, t*.4)))*smoothstep(0., .12, p);
  float grain = ns(vec3(gl_FragCoord.xy*.55, 3.)) - .5, dust = smoothstep(.74, .86, ns(vec3(gl_FragCoord.xy*.42 + 50., 9.)));
  float hot = mix(.95, .3, smoothstep(.0, .26, p));
  float h = (hot*(.35 + .65*smoothstep(.55, .95, u)) + .55*vein + .6*(n - .42) + grain*.12)*mix(.35, 1., dens);
  h *= 1. - .9*soot*smoothstep(-.02, .04, n - .42 + dust*.1);
  // 바깥 끝은 검은 안개로 풀림
  float fog = .62*(1. - smoothstep(.98, 1.42, u))*smoothstep(.72, 1., u)*smoothstep(.3, .62, fb3(vec3(b*1.6 + 7., t*.3)))*(1. - smoothstep(.55, .95, p));
  vec3 c = heat(h); float al = clamp(body*(.8 + .35*vein), 0., 1.);
  float A = al + fog*(1. - al), born = smoothstep(0., .035, p)*(1. - smoothstep(.9, 1., p));
  gl_FragColor = vec4((c*al + ramp[0]*fog*(1. - al)), A)*born;
}`;

interface GL { cv: HTMLCanvasElement; gl: WebGLRenderingContext; u: Record<string, WebGLUniformLocation | null> }
let state: GL | null | undefined;          // undefined = 아직 안 만듦, null = 못 씀

function init(): GL | null {
  try {
    const cv = document.createElement('canvas'); cv.width = cv.height = 16;
    const gl = cv.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false });
    if (!gl) return null;
    const pr = gl.createProgram()!;
    for (const [type, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]] as const) {
      const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(pr, s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.warn('flame', gl.getShaderInfoLog(s)); return null; }
    }
    gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return null;
    gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const at = gl.getAttribLocation(pr, 'a'); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
    // 씨앗 고정 노이즈: G = 한 층 위의 R → 한 번 읽어서 3차원 노이즈
    const R = new Uint8Array(65536), d = new Uint8Array(65536 * 4);
    let s = 20261231;
    for (let i = 0; i < R.length; i++) { s = (s + 0x6d2b79f5) | 0; let k = Math.imul(s ^ (s >>> 15), 1 | s); k = (k + Math.imul(k ^ (k >>> 7), 61 | k)) ^ k; R[i] = ((k ^ (k >>> 14)) >>> 0) >>> 24; }
    for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) { const i = y * 256 + x; d[i * 4] = R[i]; d[i * 4 + 1] = R[((y + 239) & 255) * 256 + ((x + 37) & 255)]; d[i * 4 + 3] = 255; }
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 256, 0, gl.RGBA, gl.UNSIGNED_BYTE, d);
    for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.REPEAT], [gl.TEXTURE_WRAP_T, gl.REPEAT], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    const u: GL['u'] = {};
    for (const n of ['res', 'mid', 'r0', 'rm', 'p', 'seed', 'ramp']) u[n] = gl.getUniformLocation(pr, n);
    return { cv, gl, u };
  } catch { return null; }
}

/** 면(x, y, w, h)에 불꽃을 그림. scale = 화면 배율. 그렸으면 true */
export function drawFlame(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, cx: number, cy: number, r0: number, rMax: number, p: number, alpha: number, ramp: number[][], seed: number, scale: number): boolean {
  if (state === undefined) state = init();
  if (state && state.gl.isContextLost()) state = init();
  if (!state) return false;
  const { cv, gl, u } = state, k = Math.min(scale, MAX / Math.max(w, h)), W = Math.max(2, Math.round(w * k)), H = Math.max(2, Math.round(h * k));
  if (cv.width < W || cv.height < H) { cv.width = Math.max(cv.width, W); cv.height = Math.max(cv.height, H); }
  gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
  gl.uniform2f(u.res, W, H); gl.uniform2f(u.mid, (cx - x) * k, H - (cy - y) * k);
  gl.uniform1f(u.r0, r0 * k); gl.uniform1f(u.rm, rMax / r0); gl.uniform1f(u.p, p); gl.uniform1f(u.seed, seed);
  gl.uniform3fv(u.ramp, new Float32Array(ramp.flat().map((v) => v / 255)));
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  ctx.save();
  ctx.globalAlpha = alpha; ctx.globalCompositeOperation = 'source-over'; ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(cv, 0, cv.height - H, W, H, x, y, w, h);
  ctx.restore();
  return true;
}
