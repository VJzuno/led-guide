import { useEffect, useRef, useState } from 'preact/hooks';
import type { KakaoLogo, KakaoStyle } from '../types';
import { getProject, toast, ask } from '../store';
import {
  kitOf, editKit, migrateKit, editLogo, editStyle, newLogo, newStyle, kakaoLogoUrl, drawKakao, exportKakao, kakaoFileName,
  KAKAO_BG, KAKAO_PF, KAKAO_MAC, KAKAO_KINDS, type KakaoKind,
} from '../kakao';
import { Seg, Slider } from './common';

/** 행사 화면: 카톡방 배경 · 프로필 · 맥북 배경 세트 (로고별로 색상 세트를 만들어 BG+PF+MAC PNG로 뽑기) */
export function KakaoSection({ pid }: { pid: string }) {
  const p = getProject(pid);
  const [busy, setBusy] = useState('');
  const [over, setOver] = useState(false);
  useEffect(() => { migrateKit(pid); }, [pid, p?.kakao]);
  if (!p) return null;
  const kit = kitOf(p);
  const sets = kit.logos.reduce((n, l) => n + l.styles.length, 0);

  const addFiles = async (files?: FileList | File[] | null) => {
    const list = [...(files || [])].filter((f) => f.type.startsWith('image/'));
    if (!list.length) return;
    try {
      const made: KakaoLogo[] = [];
      for (const f of list) made.push(newLogo(await kakaoLogoUrl(f), f.name.replace(/\.[^.]+$/, '')));
      editKit(pid, (k) => { k.logos.push(...made); });
      toast(`로고 ${made.length}개 추가`);
    } catch { toast('이미지를 읽지 못했어요'); }
  };
  const pick = () => {
    const i = document.createElement('input');
    i.type = 'file'; i.accept = 'image/*'; i.multiple = true;
    i.onchange = () => addFiles(i.files);
    i.click();
  };
  const saveAll = async () => {
    const items = kit.logos.flatMap((logo) => logo.styles.map((style) => ({ logo, style })));
    if (!items.length) return;
    try { const n = await exportKakao(pid, items, KAKAO_KINDS, (d, t) => setBusy(`${d}/${t}`)); toast(`${n}장 저장`); }
    catch (e: any) { toast(e?.message || '저장 실패'); }
    setBusy('');
  };

  return (
    <div class="card kk-card">
      <div class="show-head">
        <div style="min-width:0">
          <div class="show-name">카톡방</div>
          <div class="small muted">배경 {KAKAO_BG.w}×{KAKAO_BG.h} · 프로필 {KAKAO_PF.w}×{KAKAO_PF.h} · 맥북 {KAKAO_MAC.w}×{KAKAO_MAC.h} (바탕 #151515) · 로고 {kit.logos.length} · 세트 {sets}</div>
        </div>
        {sets > 0 && <button class="btn primary" disabled={!!busy} onClick={saveAll}>{busy ? `저장 중 ${busy}` : `전체 저장 (${sets * KAKAO_KINDS.length}장)`}</button>}
      </div>

      {kit.logos.map((l, i) => <LogoBlock key={l.id} pid={pid} logo={l} first={i === 0} last={i === kit.logos.length - 1} />)}

      <button class={'new-box kk-add' + (over ? ' over' : '')} onClick={pick}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); addFiles(e.dataTransfer?.files); }}>
        <span class="plus">+</span><span>로고 추가</span>
        <span class="small muted">투명 배경 PNG · 여러 개 한꺼번에 · 끌어다 놓아도 돼요</span>
      </button>
    </div>
  );
}

function LogoBlock({ pid, logo, first, last }: { pid: string; logo: KakaoLogo; first: boolean; last: boolean }) {
  const [menu, setMenu] = useState(false);
  const [busy, setBusy] = useState(false);
  const up = (fn: (l: KakaoLogo) => void) => editLogo(pid, logo.id, fn);
  const move = (d: -1 | 1) => editKit(pid, (k) => {
    const i = k.logos.findIndex((x) => x.id === logo.id), j = i + d;
    if (i < 0 || j < 0 || j >= k.logos.length) return;
    [k.logos[i], k.logos[j]] = [k.logos[j], k.logos[i]];
  });
  const replace = () => {
    const i = document.createElement('input');
    i.type = 'file'; i.accept = 'image/*';
    i.onchange = async () => {
      const f = i.files?.[0];
      if (!f) return;
      try { const src = await kakaoLogoUrl(f); up((l) => { l.src = src; }); toast('로고 바꿈'); } catch { toast('이미지를 읽지 못했어요'); }
    };
    i.click();
  };
  const save = async () => {
    setBusy(true);
    try { await exportKakao(pid, logo.styles.map((style) => ({ logo, style }))); } catch (e: any) { toast(e?.message || '저장 실패'); }
    setBusy(false);
  };

  return (
    <div class="kk-logo">
      <div class="kk-logo-head">
        <button class="kk-thumb" onClick={replace} title="로고 바꾸기"><img src={logo.src} alt={logo.name} /></button>
        <input class="input kk-name" value={logo.name} placeholder="로고 이름 (파일 이름 앞부분)" aria-label="로고 이름"
          onInput={(e) => up((l) => { l.name = (e.target as HTMLInputElement).value; })} />
        <button class="btn" disabled={busy || !logo.styles.length} onClick={save}>{busy ? '저장 중…' : '저장'}</button>
        <button class="btn icon ghost" aria-label="로고 메뉴" onClick={() => setMenu(!menu)}>⋯</button>
      </div>
      {menu && (
        <div class="stack kk-menu">
          <Slider label="배경 · 로고 크기" value={logo.bgSize} min={20} max={100} step={1} def={50} fmt={(v) => v + '%'} onChange={(v) => up((l) => { l.bgSize = v; })} />
          <Slider label="배경 · 로고 밝기" value={logo.bgDim} min={5} max={100} step={1} def={32} fmt={(v) => v + '%'} onChange={(v) => up((l) => { l.bgDim = v; })} />
          <Slider label="배경 · 위아래 위치" value={logo.bgY} min={-35} max={35} step={1} def={0} fmt={(v) => (v > 0 ? '+' : '') + v + '%'} onChange={(v) => up((l) => { l.bgY = v; })} />
          <Slider label="프로필 · 로고 크기" value={logo.pfSize} min={20} max={100} step={1} def={80} fmt={(v) => v + '%'} onChange={(v) => up((l) => { l.pfSize = v; })} />
          <div class="row wrap" style="gap:6px">
            <button class="btn" disabled={first} onClick={() => move(-1)}>▲ 위로</button>
            <button class="btn" disabled={last} onClick={() => move(1)}>▼ 아래로</button>
            <button class="btn" onClick={replace}>로고 바꾸기</button>
            <button class="btn danger" onClick={async () => {
              if (await ask(`"${logo.name || '로고'}"와 색상 세트 ${logo.styles.length}개를 지울까요?`, '지우기')) editKit(pid, (k) => { k.logos = k.logos.filter((x) => x.id !== logo.id); });
            }}>삭제</button>
            <button class="btn ghost" onClick={() => setMenu(false)}>닫기</button>
          </div>
        </div>
      )}

      <div class="kk-styles">
        {logo.styles.map((s) => <StyleCard key={s.id} pid={pid} logo={logo} s={s} />)}
        <button class="new-box kk-add-style" onClick={() => {
          const prev = logo.styles[logo.styles.length - 1];
          editLogo(pid, logo.id, (l) => { l.styles.push(newStyle(prev ? { ...prev, name: '' } : {})); });
        }}><span class="plus">+</span><span>색상 추가</span></button>
      </div>
    </div>
  );
}

function StyleCard({ pid, logo, s }: { pid: string; logo: KakaoLogo; s: KakaoStyle }) {
  const [menu, setMenu] = useState(false);
  const up = (fn: (x: KakaoStyle) => void) => editStyle(pid, logo.id, s.id, fn);
  const color = (label: string, v: string, set: (c: string) => void) => (
    <label class="kk-color" title={label}>
      <input type="color" class="color-in" value={v} onInput={(e) => set((e.target as HTMLInputElement).value)} />
      <span>{label}</span>
    </label>
  );
  return (
    <div class="kk-style">
      <div class="kk-previews">
        <Preview logo={logo} s={s} kind="BG" />
        <Preview logo={logo} s={s} kind="PF" />
        <Preview logo={logo} s={s} kind="MAC" />
      </div>
      <div class="row" style="gap:6px">
        <input class="input" value={s.name} placeholder="색 이름 (예: Seoul)" aria-label="색 이름"
          onInput={(e) => up((x) => { x.name = (e.target as HTMLInputElement).value; })} />
        <button class="btn icon ghost" aria-label="색상 메뉴" onClick={() => setMenu(!menu)}>⋯</button>
      </div>
      <div class="small muted mono kk-file">{kakaoFileName(logo, s, 'BG').replace(/_BG\.png$/, '')} · _BG · _PF · _MAC</div>
      <Seg value={s.mode} options={[['original', '원래 색'], ['solid', '단색'], ['gradient', '그라데이션']]} onChange={(v) => up((x) => { x.mode = v; })} />
      <div class="row wrap kk-colors">
        {s.mode !== 'original' && color(s.mode === 'gradient' ? (s.dir === 'h' ? '왼쪽' : '위') : '로고', s.c1, (c) => up((x) => { x.c1 = c; }))}
        {s.mode === 'gradient' && color(s.dir === 'h' ? '오른쪽' : '아래', s.c2, (c) => up((x) => { x.c2 = c; }))}
        {s.mode === 'gradient' && <button class="chip" onClick={() => up((x) => { x.dir = x.dir === 'h' ? 'v' : 'h'; })}>{s.dir === 'h' ? '↔ 가로' : '↕ 세로'}</button>}
        {color('바탕', s.bg, (c) => up((x) => { x.bg = c; }))}
      </div>
      {menu && (
        <div class="row wrap" style="gap:6px">
          <button class="btn" onClick={() => { exportKakao(pid, [{ logo, style: s }]).catch((e) => toast(e?.message || '저장 실패')); }}>이 세트만 저장</button>
          <button class="btn" onClick={() => { editLogo(pid, logo.id, (l) => { const i = l.styles.findIndex((x) => x.id === s.id); l.styles.splice(i + 1, 0, newStyle({ ...s, name: s.name + ' 복사' })); }); setMenu(false); }}>복제</button>
          <button class="btn danger" onClick={() => editLogo(pid, logo.id, (l) => { l.styles = l.styles.filter((x) => x.id !== s.id); })}>삭제</button>
          <button class="btn ghost" onClick={() => setMenu(false)}>닫기</button>
        </div>
      )}
    </div>
  );
}

/** 작은 미리보기 (실제 저장과 같은 그리기 함수, 크기만 작게) */
function Preview({ logo, s, kind }: { logo: KakaoLogo; s: KakaoStyle; kind: KakaoKind }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const key = JSON.stringify([logo.src.length, logo.src.slice(-32), logo.bgSize, logo.bgDim, logo.bgY, logo.pfSize, s.mode, s.c1, s.c2, s.dir, s.bg]);
  useEffect(() => {
    if (ref.current) {
      // 화면 표시 크기 × 기기 배율로 그려서 레티나에서도 선명하게 (CSS 높이: BG 190 · PF 96 · MAC 96)
      const dpr = Math.min(3, devicePixelRatio || 1);
      const css = kind === 'BG' ? 190 / 2796 : kind === 'PF' ? 96 / 1080 : 96 / 600;
      drawKakao(ref.current, logo, s, kind, Math.min(1, css * dpr));
    }
  }, [key, kind]);
  return <canvas ref={ref} class={'kk-prev ' + kind.toLowerCase()} title={kind === 'BG' ? '배경' : kind === 'PF' ? '프로필' : '맥북 배경 400×600'} />;
}
