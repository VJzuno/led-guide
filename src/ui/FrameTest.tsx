import { useEffect, useRef, useState } from 'preact/hooks';
import type { Led, GuideKind } from '../types';
import { layoutFor } from '../export';
import { exportFrameSun, SUN_FPS, type SunLayout } from '../framesun';
import { toast } from '../store';
import { Seg } from './common';

const KEY = 'zuno.frameSun2';
type Pref = { fps: number; sec: number; mode: SunLayout; fmt: 'prores' | 'mp4' };
const loadPref = (): Pref => {
  const d: Pref = { fps: 60, sec: 4, mode: 'canvas', fmt: 'prores' };
  try { return { ...d, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return d; }
};

/** LED 가이드 화면: 이 LED 캔버스 크기 그대로 FrameSun(프레임 딜레이 테스트) 영상 추출 */
export function FrameTestExport({ led, kind }: { led: Led; kind: GuideKind }) {
  const [open, setOpen] = useState(false);
  const [p, setP] = useState<Pref>(loadPref);
  const [busy, setBusy] = useState(false);
  const [prog, setProg] = useState(0);
  const cv = useRef<HTMLCanvasElement>(null);
  const lay = layoutFor(led, kind);
  const facesKey = lay.faces.map((f) => [f.x, f.y, f.w, f.h, f.face.name].join()).join('|');
  const set = (q: Partial<Pref>) => { const n = { ...p, ...q }; setP(n); try { localStorage.setItem(KEY, JSON.stringify(n)); } catch { /* ignore */ } };

  // 미리보기 (실제 fps로 돎)
  useEffect(() => {
    if (!open) return;
    let raf = 0, alive = true;
    const t0 = performance.now();
    import(/* @vite-ignore */ new URL('tools/framesun.js', location.origin + import.meta.env.BASE_URL).href).then(({ drawFrameSun }) => {
      const tick = (now: number) => {
        if (!alive) return;
        const c = cv.current;
        if (c) {
          const w = c.clientWidth * Math.min(2, devicePixelRatio || 1);
          const h = w * lay.H / lay.W;
          if (c.width !== Math.round(w)) { c.width = Math.round(w); c.height = Math.round(h); }
          const ctx = c.getContext('2d')!, s = c.width / lay.W;
          const i = Math.floor((now - t0) * p.fps / 1000);
          ctx.fillStyle = '#000'; ctx.fillRect(0, 0, c.width, c.height);
          if (p.mode === 'canvas') drawFrameSun(ctx, 0, 0, c.width, c.height, i, p.fps);
          else for (const f of lay.faces) drawFrameSun(ctx, f.x * s, f.y * s, f.w * s, f.h * s, i, p.fps, { label: f.face.name });
        }
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    });
    return () => { alive = false; cancelAnimationFrame(raf); };
  }, [open, p.fps, p.mode, lay.W, lay.H, facesKey]);

  const run = async () => {
    if (busy) return;
    setBusy(true); setProg(0);
    try { await exportFrameSun(led, kind, p.fps, p.sec, p.mode, setProg, p.fmt); }
    catch (e: any) { toast(e?.message || '실패'); console.error(e); }
    setBusy(false);
  };

  if (!open) return (
    <button class="btn big block" style="margin-top:8px" onClick={() => setOpen(true)}>◔ 프레임 테스트 영상 (FrameSun)</button>
  );
  return (
    <div class="frame-test">
      <div class="row" style="justify-content:space-between">
        <b>프레임 테스트 영상</b>
        <button class="btn sm ghost" onClick={() => setOpen(false)}>닫기</button>
      </div>
      <canvas ref={cv} class="ft-preview" />
      <div class="ft-row"><span class="lbl">FPS</span>
        <Seg<string> value={String(p.fps)} onChange={(v) => set({ fps: +v })} options={SUN_FPS.map((f) => [String(f), String(f)] as [string, string])} />
      </div>
      <div class="ft-row"><span class="lbl">길이</span>
        <Seg<string> value={String(p.sec)} onChange={(v) => set({ sec: +v })} options={[['4', '4초 루프'], ['10', '10초'], ['30', '30초']]} />
      </div>
      <div class="ft-row"><span class="lbl">배치</span>
        <Seg<SunLayout> value={p.mode} onChange={(v) => set({ mode: v })} options={[['canvas', '캔버스 전체'], ['faces', '면마다']]} />
      </div>
      <div class="ft-row"><span class="lbl">형식</span>
        <Seg<'prores' | 'mp4'> value={p.fmt} onChange={(v) => set({ fmt: v })} options={[['prores', 'ProRes (MOV)'], ['mp4', 'MP4']]} />
      </div>
      <button class="btn primary big block" disabled={busy} onClick={run}>
        {busy ? `인코딩 ${Math.round(prog * 100)}%` : `${p.fmt === 'mp4' ? 'MP4' : 'ProRes'} 추출 · ${lay.W}×${lay.H}`}
      </button>
      {busy && <div class="meter"><i style={{ width: prog * 100 + '%' }} /></div>}
      <div class="small muted">1초 = {Math.round(p.fps)}칸, 매초 첫 프레임은 노란색. 소스와 LED를 같이 찍어 번호 차이 = 딜레이 프레임. 면마다: 면별로 따로 돌아서 처리기·면 사이 딜레이 비교용.</div>
    </div>
  );
}
