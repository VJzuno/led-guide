import { useEffect } from 'preact/hooks';
import { DEFAULT_TYPO, type Face, type FaceOptions, type GuideKind, type Led, type Typography } from '../types';
import { updateLed, useStore } from '../store';
import { faceCab, faceNoLogo } from '../layout';
import { layoutFor } from '../export';
import { autoLogoScale } from '../render';
import { FaceGeo, NumInput, Slider, Toggle } from './common';

/** 고른 LED만 따로 세팅 (여러 개 고르면 한꺼번에). 따로 정하지 않은 값은 전체 설정을 따라감. 인풋·아웃풋 공통 */
const SHOW: [keyof FaceOptions, string][] = [
  ['faceLabels', '이름 · 정보'], ['fitCircle', '핏 원 (PNG)'], ['rings', '링 모션 (영상)'], ['panelNumbers', '판넬 번호'],
  ['crosshair', '십자선'], ['diagonals', '대각선'], ['aeCoords', 'AE 좌표'],
];
const pct = (v: number) => Math.round(v * 100) + '%';
const em = (v: number) => (v >= 0 ? '+' : '') + v.toFixed(2);
const r3 = (v: number) => Math.round(v * 1000) / 1000;
export const hasOwn = (f: Face) => f.logoScale !== undefined || f.noLogo !== undefined || !!f.typo || !!f.opt || !!f.cab;

export function FaceSettings({ led, kind, picked, onPick }: { led: Led; kind: GuideKind; picked: string[]; onPick: (ids: string[]) => void }) {
  useStore();
  const fs = led.faces.filter((f) => picked.includes(f.id));
  // 아래로 스크롤해 둔 상태에서 LED를 고르면 세팅이 보이게 맨 위로
  const key = fs.map((f) => f.id).join();
  useEffect(() => { if (key && window.scrollY > 200) window.scrollTo({ top: 0, behavior: 'smooth' }); }, [key]);
  if (!fs.length) return null;

  const lay = layoutFor(led, kind), opt = led[kind === 'IN' ? 'input' : 'output'].options, all = { ...DEFAULT_TYPO, ...(led.typo || {}) };
  const edit = (fn: (f: Face, x: Led) => void) => updateLed(led.id, (x) => { for (const f of x.faces) if (picked.includes(f.id)) fn(f, x); return x; });
  const f0 = fs[0], one = fs.length === 1;
  /** 고른 LED들의 값이 서로 다르면 표시 */
  const mix = (get: (f: Face) => unknown) => (fs.some((f) => get(f) !== get(f0)) ? ' · 서로 다름' : '');

  const auto = (f: Face) => r3(autoLogoScale(led, lay, f));
  const logoOn = (f: Face) => opt.logo && !faceNoLogo(led, f);
  const setLogo = (v: boolean) => updateLed(led.id, (x) => {
    if (v && !opt.logo) { x.noLogo = true; x.input.options.logo = x.output.options.logo = true; }   // 다른 LED는 꺼진 그대로
    for (const f of x.faces) if (picked.includes(f.id)) f.noLogo = !v;
    return x;
  });
  const type = (k: keyof Typography) => ({
    value: f0.typo?.[k] ?? all[k], def: all[k],
    onChange: (v: number) => edit((f) => {
      const t = { ...(f.typo || {}), [k]: r3(v) };
      if (r3(v) === all[k]) delete t[k];
      if (Object.keys(t).length) f.typo = t; else delete f.typo;
    }),
  });
  const tx = (k: keyof Typography, name: string) => name + mix((f) => f.typo?.[k] ?? all[k]);
  const on = (f: Face, k: keyof FaceOptions) => f.opt?.[k] ?? opt[k];
  const cab = faceCab(led, f0);
  const logos = fs.every(logoOn);

  return (
    <div class="pickset">
      <div class="pickset-h">
        <b class="grow">{one ? f0.name || '—' : `LED ${fs.length}개`} 세팅</b>
        {!one || led.faces.length === 1 ? null : <button class="chip" onClick={() => onPick(led.faces.map((f) => f.id))}>모두 선택</button>}
        <button class="chip" onClick={() => onPick([])}>닫기</button>
      </div>
      {one ? <FaceGeo led={led} kind={kind} id={f0.id} /> : <div class="small muted">{fs.map((f) => f.name).join(' · ')} — 바꾸면 모두 같이 바뀌어요</div>}

      <h4>센터 로고</h4>
      <Toggle on={logos} label={logos ? '켜짐' : fs.some(logoOn) ? '일부만 켜짐' : '꺼짐'} onClick={() => setLogo(!logos)} />
      {fs.some(logoOn) && <Slider label={'로고 크기' + mix((f) => f.logoScale ?? auto(f))} value={f0.logoScale ?? auto(f0)} min={0.1} max={2.4} step={0.05} def={auto(f0)} fmt={pct}
        onChange={(v) => edit((f) => { if (v === auto(f0)) delete f.logoScale; else f.logoScale = r3(v); })} />}

      <h4>LED 이름 글자</h4>
      <div class="pickset-2">
        <Slider label={tx('nameSize', '크기')} min={0.4} max={2} step={0.05} fmt={pct} {...type('nameSize')} />
        <Slider label={tx('nameTracking', '자간')} min={-0.1} max={0.5} step={0.01} fmt={em} {...type('nameTracking')} />
      </div>
      <h4>하단 정보 글자</h4>
      <div class="pickset-2">
        <Slider label={tx('infoSize', '크기')} min={0.4} max={2} step={0.05} fmt={pct} {...type('infoSize')} />
        <Slider label={tx('infoTracking', '자간')} min={-0.1} max={0.5} step={0.01} fmt={em} {...type('infoTracking')} />
        <Slider label={tx('infoLeading', '행간')} min={1} max={2.5} step={0.05} fmt={(v) => v.toFixed(2)} {...type('infoLeading')} />
      </div>

      <div class="pickset-2">
        <div>
          <h4>LED 한 칸 (PX){mix((f) => { const c = faceCab(led, f); return c.w + 'x' + c.h; })}</h4>
          <div class="pair-row">
            <NumInput value={cab.w} min={1} aria="한 칸 W" onChange={(v) => edit((f, x) => { f.cab = { ...faceCab(x, f), w: v }; })} />
            <span class="x">×</span>
            <NumInput value={cab.h} min={1} aria="한 칸 H" onChange={(v) => edit((f, x) => { f.cab = { ...faceCab(x, f), h: v }; })} />
          </div>
        </div>
      </div>

      <h4>표시</h4>
      <div class="toggles">
        {SHOW.filter(([k]) => kind === 'IN' || k !== 'rings').map(([k, l]) => {
          const v = fs.every((f) => on(f, k));
          return <Toggle key={k} on={v} label={l} onClick={() => edit((f) => { f.opt = { ...(f.opt || {}), [k]: !v }; })} />;
        })}
      </div>

      {fs.some(hasOwn) && <button class="btn block sm-btn" style="margin-top:12px" onClick={() => edit((f) => {
        delete f.logoScale; delete f.noLogo; delete f.typo; delete f.opt; delete f.cab;
      })}>따로 한 세팅 지우고 전체 설정 따르기</button>}
    </div>
  );
}
