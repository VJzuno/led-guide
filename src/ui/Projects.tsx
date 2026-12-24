import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import {
  useStore, liveProjects, ledsOf, createProject, updateProject, duplicateProject, trashProject, getProject, ACE_ID,
  addLed, duplicateLed, trashLed, toast, ask, getLed, updateLed, updateBorder,
  bordersOf, addBorder, newBorderSet, duplicateBorder, trashBorder,
  showsOf, ledsOfShow, bordersOfShow, showSize, addShow, updateShow, removeShow, duplicateShow, newLedInShow, syncShowBorders, moveLedToShow, moveShow, moveLed,
} from '../store';
import { useEffect } from 'preact/hooks';
import type { Show } from '../types';
import { inputLayout } from '../layout';
import { exportPngMany } from '../export';
import type { GuideKind, Led } from '../types';
import { TopBar, AppHeader, go, useSelection, timeAgo } from './common';
import { onFirebaseHost } from '../cloud';
import { cueShowsFor, selectCue, createCue, renameCue } from '../tools';
import { KakaoSection } from './Kakao';
import { EditTitle } from './EditTitle';

export function Projects() {
  useStore();
  const list = liveProjects();
  return (
    <div class="screen has-header">
      <AppHeader title="행사" right={<button class="ah-round" aria-label="새 행사" onClick={() => { const p = createProject(); go(`/project/${p.id}`); }}>+</button>} />
      {!onFirebaseHost() && (
        <a class="card sync-card accent" href="#/menu/backup" style="margin:0 0 12px">
          <span class="sync-ic">→</span>
          <div class="grow"><div style="font-weight:600">새 주소로 옮겨 주세요</div><div class="small muted">zuno-workspace.web.app · 실시간 동기화</div></div>
          <span class="chip on">방법</span>
        </a>
      )}
      {list.length === 0 && <div class="card empty">행사가 없습니다. <b>+</b>로 새 행사를 만드세요.</div>}
      {/* 행사 카드: ACE 타일과 같은 크기·구조 (그림 위/왼쪽 · 이름 아래/오른쪽) */}
      <div class="club-grid proj-tiles">
        {list.map((p) => {
          const leds = ledsOf(p.id), bs = bordersOf(p.id);
          const last = Math.max(p.updatedAt, ...leds.map((l) => l.updatedAt), ...bs.map((b) => b.updatedAt));
          return (
            <a key={p.id} class="club-tile proj-tile" href={`#/project/${p.id}`}>
              <div class="club-art">
                {p.logo ? <img class="proj-tile-logo" src={p.logo} alt="" style={logoStyle(p.logoSize)} /> : <span class="proj-tile-grid" aria-hidden="true" />}
              </div>
              <div class="club-txt">
                <div class="club-title"><EditTitle value={p.name} empty="이름 없음" onSave={(v) => updateProject(p.id, { name: v })} onOpen={() => go(`/project/${p.id}`)} /></div>
                <div class="club-sub">공연 {showsOf(p).length} · LED {leds.length} · Border {bs.length} · {timeAgo(last)}</div>
              </div>
            </a>
          );
        })}
      </div>

      {/* 행사 도구: 행사와 따로 쓰는 단독 페이지 */}
      <div class="section-title"><span class="step">◇</span> 도구</div>
      <div class="club-grid proj-tiles">
        <a class="club-tile proj-tile" href="#/tool/previz">
          <div class="club-art"><StageIcon /></div>
          <div class="club-txt">
            <div class="club-title">STAGE PREVIZ</div>
            <div class="club-sub">무대 3D 프리뷰 · 영상 입혀서 스틸·녹화</div>
          </div>
        </a>
      </div>
    </div>
  );
}

/** STAGE PREVIZ 아이콘: 무대 바닥 + LED 스크린 (민트 라인) */
function StageIcon() {
  return (
    <svg class="dj-icon" viewBox="0 0 92 80" aria-label="STAGE PREVIZ" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linejoin="round">
      <rect x="20" y="12" width="52" height="30" rx="2" />
      <rect x="8" y="20" width="8" height="18" rx="1.5" />
      <rect x="76" y="20" width="8" height="18" rx="1.5" />
      <path d="M14 52 H78 L88 68 H4 Z" />
    </svg>
  );
}

/** 프로젝트 하나: LED 메이커 + Border */
export function ProjectView({ id }: { id: string }) {
  useStore();
  const p = getProject(id);
  const leds = ledsOf(id);
  const ace = id === ACE_ID, back = ace ? '/club' : '/projects';
  const order = leds.map((l) => l.id);
  const S = useSelection(order);
  const [busy, setBusy] = useState('');
  const [menu, setMenu] = useState(false);
  useEffect(() => { syncShowBorders(id); });
  if (!p || p.deletedAt) return <div class="screen"><TopBar title="행사 없음" back={back} /></div>;

  const picked = S.picked.map(getLed).filter(Boolean) as Led[];
  const doExport = async (kinds: GuideKind[]) => {
    if (!picked.length) return;
    try {
      await exportPngMany(picked, kinds, (d, t) => setBusy(`렌더링 ${d}/${t}`));
      toast(`${picked.length * kinds.length}개 PNG 저장`);
    } catch (e: any) { toast(e?.message || '실패'); }
    setBusy('');
  };
  const doDelete = async () => {
    if (!picked.length) return;
    if (!(await ask(`LED ${picked.length}개를 휴지통으로 옮길까요?\n더보기 → 휴지통에서 복구할 수 있습니다.`, '휴지통으로'))) return;
    picked.forEach((l) => trashLed(l.id));
    toast(`${picked.length}개 휴지통으로 이동`);
    S.exit();
  };
  const doDuplicate = () => { picked.forEach((l) => duplicateLed(l.id)); toast(`${picked.length}개 복제`); S.exit(); };
  const shows = showsOf(p);

  return (
    <div class={'screen' + (S.mode ? ' selecting' : '')}>
      <TopBar title={p.name || '이름 없음'} rename={S.mode ? undefined : { value: p.name, save: (v) => updateProject(id, { name: v }) }} sub={ace ? 'CLUB ACE' : '행사'} back={back} aside={!S.mode && !ace && <ProjectLogo id={id} logo={p.logo} size={p.logoSize} />} right={
        S.mode ? <button class="btn" onClick={S.exit}>완료</button>
          : <button class="btn icon ghost" aria-label="행사 메뉴" onClick={() => setMenu(!menu)}>⋯</button>
      } />
      {!ace && <ProjectDesc key={id} id={id} text={p.desc || ''} locked={S.mode} />}
      {menu && !S.mode && (
        <div class="card stack" style="margin-bottom:12px">
          <input class="input" value={p.name} aria-label="행사 이름" onInput={(e) => updateProject(id, { name: (e.target as HTMLInputElement).value })} />
          <div class="row wrap">
            <button class="btn" onClick={() => { duplicateProject(id); setMenu(false); toast('행사 복제됨'); }}>복제</button>
            <button class="btn danger" onClick={async () => { if (await ask('행사를 휴지통으로 옮길까요?\n더보기 → 휴지통에서 복구할 수 있습니다.', '휴지통으로')) { trashProject(id); go(back); toast('휴지통으로 이동'); } }}>삭제</button>
            <button class="btn ghost" onClick={() => setMenu(false)}>닫기</button>
          </div>
        </div>
      )}

      <div class="section-title"><span class="step">▦</span> 공연 <span class="muted small">{shows.length}</span>
        <span class="spacer" />{!S.mode && leds.length > 0 && <button class="btn ghost sm-head" onClick={() => S.setMode(true)}>선택</button>}</div>
      {S.mode && <div class="small muted" style="margin:-4px 0 8px">탭해서 선택 · PC에서는 <b>Shift+클릭</b>으로 범위, <b>⌘/Ctrl+클릭</b>으로 하나씩</div>}
      {shows.map((s) => <ShowBlock key={s.id} pid={id} show={s} S={S} canDelete={shows.length > 1} />)}
      {!S.mode && <button class="btn block ghost add-show" onClick={() => { addShow(id); toast('공연 추가됨'); }}>+ 공연 추가</button>}

      {!S.mode && !ace && <KakaoSection pid={id} />}

      {S.mode && (
        <div class="sel-bar">
          <span class="count">{busy || `${picked.length}개 선택`}</span>
          <button class="btn ghost" onClick={() => (picked.length === order.length ? S.setMany(order, false) : S.all())}>{picked.length === order.length ? '전체 해제' : '전체'}</button>
          <button class="btn" disabled={!picked.length || !!busy} onClick={() => doExport(['IN'])}>IN PNG</button>
          <button class="btn" disabled={!picked.length || !!busy} onClick={() => doExport(['OUT'])}>OUT PNG</button>
          <button class="btn primary" disabled={!picked.length || !!busy} onClick={() => doExport(['IN', 'OUT'])}>IN+OUT</button>
          <button class="btn" disabled={!picked.length || !!busy} onClick={doDuplicate}>복제</button>
          <button class="btn danger" disabled={!picked.length || !!busy} onClick={doDelete}>삭제</button>
        </div>
      )}
    </div>
  );
}

/** 로고 파일 → 작게 줄인 data URL (투명 유지). 긴 변 최대 900px, webp 우선 */
async function logoDataUrl(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const k = Math.min(1, 900 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * k));
    c.height = Math.max(1, Math.round(img.naturalHeight * k));
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    let out = c.toDataURL('image/webp', 0.9);
    if (!out.startsWith('data:image/webp')) out = c.toDataURL('image/png');
    return out;
  } finally { URL.revokeObjectURL(url); }
}

/** 로고 크기: 100% = 칸에 꼭 맞게. 줄이거나 키우면 가운데 기준으로 */
const logoStyle = (size?: number) => (size && size !== 100 ? { transform: `scale(${size / 100})` } : undefined);

/** 행사명 아래: 날짜·장소 같은 설명. 누르면 그 자리에서 입력, 바깥을 누르면 저장 · Esc 취소 */
function ProjectDesc({ id, text, locked }: { id: string; text: string; locked: boolean }) {
  const [edit, setEdit] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);
  const done = useRef(false);
  const fit = () => { const el = area.current; if (el) { el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; } };
  useLayoutEffect(() => {
    const el = area.current; if (!edit || !el) return;
    el.focus(); el.setSelectionRange(el.value.length, el.value.length); fit();
  }, [edit]);
  const close = (save: boolean) => {
    if (done.current) return;
    done.current = true;
    const v = (area.current?.value ?? '').trim();
    if (save && v !== text) updateProject(id, { desc: v });
    setEdit(false);
  };
  if (locked) return text ? <div class="proj-desc">{text}</div> : null;
  if (edit) return (
    <textarea ref={area} class="proj-desc proj-desc-in" rows={2} defaultValue={text} aria-label="행사 설명" placeholder={'날짜 2027.01.16 (토)\n장소 베이징'}
      onInput={fit} onBlur={() => close(true)}
      onKeyDown={(e) => { if (e.isComposing) return; if (e.key === 'Escape') close(false); else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) close(true); }} />
  );
  return (
    <button class={'proj-desc' + (text ? '' : ' none')} title="눌러서 설명 수정" onClick={() => { done.current = false; setEdit(true); }}>
      {text || '+ 날짜 · 장소 등 설명 입력'}
    </button>
  );
}

/** 행사명 오른쪽: 작은 행사 로고 + 사진 수정 (바꾸기·크기·빼기). 이미지를 끌어다 놓아도 바뀜 */
function ProjectLogo({ id, logo, size }: { id: string; logo?: string; size?: number }) {
  const [over, setOver] = useState(false);
  const [edit, setEdit] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!edit) return;
    const away = (e: Event) => { if (!box.current?.contains(e.target as Node)) setEdit(false); };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [edit]);
  const [live, setLive] = useState<number | null>(null); // 끄는 중 미리보기 (손 떼면 저장)
  const cur = live ?? size ?? 100;
  const commit = (v: number) => { setLive(null); updateProject(id, { logoSize: v === 100 ? undefined : v }); };
  const pick = async (f?: File | null) => {
    if (!f || !f.type.startsWith('image/')) return;
    try { updateProject(id, { logo: await logoDataUrl(f) }); toast('로고 저장됨'); }
    catch { toast('이미지를 읽지 못했어요'); }
  };
  const open = () => {
    const i = document.createElement('input');
    i.type = 'file'; i.accept = 'image/*';
    i.onchange = () => pick(i.files?.[0]);
    i.click();
  };
  const dnd = {
    onDragOver: (e: DragEvent) => { e.preventDefault(); setOver(true); },
    onDragLeave: () => setOver(false),
    onDrop: (e: DragEvent) => { e.preventDefault(); setOver(false); pick(e.dataTransfer?.files?.[0]); },
  };
  return (
    <div class={'pl' + (over ? ' over' : '')} ref={box} {...dnd}>
      {logo && <img class="pl-thumb" src={logo} alt="행사 로고" />}
      <button class="btn pl-btn" aria-expanded={logo ? edit : undefined} onClick={() => (logo ? setEdit(!edit) : open())}>{logo ? '사진 수정' : '+ 로고'}</button>
      {logo && edit && (
        <div class="pl-pop">
          <div class="pl-view"><img src={logo} alt="" style={logoStyle(cur)} /></div>
          <div class="proj-logo-size">
            <span>크기</span>
            <input type="range" aria-label="로고 크기" min={30} max={200} step={5} value={cur}
              onInput={(e) => setLive(+(e.target as HTMLInputElement).value)}
              onChange={(e) => commit(+(e.target as HTMLInputElement).value)} />
            <button class="btn sm-head ghost" title="100%로" onClick={() => commit(100)}>{cur}%</button>
          </div>
          <div class="pl-acts">
            <button class="btn" onClick={open}>바꾸기</button>
            <button class="btn ghost" onClick={async () => { setEdit(false); if (await ask('행사 로고를 뺄까요?', '빼기')) updateProject(id, { logo: undefined }); }}>빼기</button>
          </div>
        </div>
      )}
    </div>
  );
}

/** 공연 하나: 같은 LED 해상도로 묶인 LED 가이드 + Border */
function ShowBlock({ pid, show, S, canDelete }: { pid: string; show: Show; S: ReturnType<typeof useSelection>; canDelete: boolean }) {
  const [menu, setMenu] = useState(false);
  const leds = ledsOfShow(pid, show.id);
  const borders = bordersOfShow(pid, show.id);
  const sz = showSize(pid, show.id);
  return (
    <div class="card show-card">
      <div class="show-head">
        <div style="min-width:0">
          <div class="show-name"><EditTitle value={show.name} empty="공연" disabled={S.mode} onSave={(v) => updateShow(pid, show.id, { name: v })} /></div>
          <div class="small muted num">{sz ? <>LED <b class="show-res">{sz.w}×{sz.h}</b>{sz.ref ? ` · 기준 ${sz.ref.name}` : ' · 직접 지정'}</> : 'LED를 추가하면 해상도가 정해져요'}</div>
        </div>
        {!S.mode && <button class="btn icon ghost" aria-label="공연 메뉴" onClick={() => setMenu(!menu)}>⋯</button>}
      </div>
      {menu && !S.mode && (
        <div class="stack show-menu">
          <input class="input" value={show.name} aria-label="공연 이름" onInput={(e) => updateShow(pid, show.id, { name: (e.target as HTMLInputElement).value })} />
          <div class="row wrap" style="gap:6px">
            <button class="btn" aria-label="공연 위로" onClick={() => moveShow(pid, show.id, -1)}>▲ 위로</button>
            <button class="btn" aria-label="공연 아래로" onClick={() => moveShow(pid, show.id, 1)}>▼ 아래로</button>
            <button class="btn" onClick={() => { duplicateShow(pid, show.id); setMenu(false); toast('공연 복제됨'); }}>복제</button>
            {canDelete && <button class="btn danger" onClick={async () => {
              if (await ask(`"${show.name}" 공연을 삭제할까요?\n안의 LED ${leds.length}개 · Border ${borders.length}개는 휴지통으로 갑니다.`, '삭제')) { removeShow(pid, show.id); toast('공연 삭제됨'); }
            }}>삭제</button>}
            <button class="btn ghost" onClick={() => setMenu(false)}>닫기</button>
          </div>
        </div>
      )}

      <div class="show-cols">
      <div class="show-col">
      <div class="show-sub">LED 가이드</div>
      {leds.map((l) => {
        const lay = inputLayout(l);
        const on = S.has(l.id);
        const off = sz && (lay.W !== sz.w || lay.H !== sz.h);
        return (
          <div key={l.id} class={'led-row' + (S.mode ? ' selecting' : '') + (on ? ' sel' : '')}
            onClick={(e) => { if (!S.click(l.id, e)) go(`/led/${l.id}/in`); }}>
            {S.mode && <span class={'check' + (on ? ' on' : '')}>{on ? '✓' : ''}</span>}
            <span class="no">{l.number}</span>
            <div style="min-width:0">
              <div style="font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap"><EditTitle value={l.name} disabled={S.mode} onSave={(v) => updateLed(l.id, (x) => ({ ...x, name: v }))} onOpen={() => go(`/led/${l.id}/in`)} /></div>
              <div class="small muted num">{lay.W}×{lay.H} · {l.faces.length}면{off && <span class="warn"> · 해상도 다름</span>}</div>
            </div>
            {!S.mode && (
              <div class="row" style="gap:4px" onClick={(e) => e.stopPropagation()}>
                <a class={'tag' + (l.input.doneAt ? ' done' : '')} href={`#/led/${l.id}/in`} style="text-decoration:none">IN</a>
                <a class={'tag' + (l.output.doneAt ? ' done' : '')} href={`#/led/${l.id}/out`} style="text-decoration:none">OUT</a>
                <LedMenu id={l.id} pid={pid} sid={show.id} />
              </div>
            )}
          </div>
        );
      })}

      {!S.mode && (() => { const add = () => { const l = addLed(newLedInShow(pid, show.id)); go(`/led/${l.id}/in`); };
        return leds.length ? <button class="btn block show-add-one" onClick={add}>+ LED</button> : <NewBox label="LED" onClick={add} />; })()}
      </div>

      {!S.mode && <div class="show-col">
        <div class="show-sub">Border</div>
        {borders.map((b) => (
          <div key={b.id} class="led-row" onClick={() => go(`/border/${b.id}`)}>
            <span class="no">▢</span>
            <div style="min-width:0">
              <div style="font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap"><EditTitle value={b.name} onSave={(v) => updateBorder(b.id, (x) => { x.name = v; })} onOpen={() => go(`/border/${b.id}`)} /></div>
              <div class="small muted num">{b.W}×{b.H} · 레이어 {b.layers.length}{b.follow === false && ' · 직접 크기'}</div>
            </div>
            <div class="row" style="gap:4px" onClick={(e) => e.stopPropagation()}><BorderMenu id={b.id} /></div>
          </div>
        ))}
        {(() => { const add = () => { const b = addBorder(newBorderSet(pid, show.id)); go(`/border/${b.id}`); };
          return borders.length ? <button class="btn block show-add-one" onClick={add}>+ Border</button> : <NewBox label="BORDER" onClick={add} />; })()}
      </div>}

      {!S.mode && <CueColumn pid={pid} show={show} />}
      </div>
    </div>
  );
}

/** 칸이 비었을 때: 큰 점선 박스 "+ NEW ○○" */
function NewBox({ label, onClick }: { label: string; onClick: () => void }) {
  return <button class="new-box" onClick={onClick}><span class="plus">+</span><span>NEW {label}</span></button>;
}

/** 공연 카드 오른쪽: 이 공연에 연결된 큐시트 */
function CueColumn({ pid, show }: { pid: string; show: Show }) {
  const [, redraw] = useState(0);
  const cues = cueShowsFor(pid, show.id);
  const open = (id: string) => { selectCue(id); go('/tool/cuesheet'); };
  return (
    <div class="show-col">
      <div class="show-sub">Cuesheet</div>
      {cues.map((c) => (
        <div key={c.id} class="led-row" onClick={() => open(c.id)}>
          <span class="no">♪</span>
          <div style="min-width:0">
            <div style="font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap"><EditTitle value={c.name} onSave={(v) => { renameCue(c.id, v); redraw((n) => n + 1); }} onOpen={() => open(c.id)} /></div>
            <div class="small muted num">곡 {c.songs}개</div>
          </div>
          <span class="muted">›</span>
        </div>
      ))}
      {(() => { const add = () => { const p = getProject(pid); const id = createCue(pid, show.id, [p?.name, show.name].filter(Boolean).join(' · ')); open(id); };
        return cues.length ? <button class="btn block show-add-one" onClick={add}>+ Cuesheet</button> : <NewBox label="CUESHEET" onClick={add} />; })()}
    </div>
  );
}

function BorderMenu({ id }: { id: string }) {
  const [open, setOpen] = useState(false);
  if (!open) return <button class="btn icon ghost" aria-label="Border 메뉴" onClick={() => setOpen(true)}>⋯</button>;
  return (
    <div class="row" style="gap:4px">
      <button class="chip" onClick={() => { duplicateBorder(id); setOpen(false); toast('Border 묶음 복제됨'); }}>복제</button>
      <button class="chip" style="color:var(--danger)" onClick={() => { trashBorder(id); toast('휴지통으로 이동'); }}>삭제</button>
      <button class="chip" onClick={() => setOpen(false)}>✕</button>
    </div>
  );
}

function LedMenu({ id, pid, sid }: { id: string; pid: string; sid: string }) {
  const [open, setOpen] = useState<false | 'menu' | 'move'>(false);
  if (!open) return <button class="btn icon ghost" aria-label="LED 메뉴" onClick={() => setOpen('menu')}>⋯</button>;
  const p = getProject(pid);
  if (open === 'move') {
    const others = p ? showsOf(p).filter((s) => s.id !== sid) : [];
    const move = (to: string | 'new') => { moveLedToShow(id, to); setOpen(false); toast(to === 'new' ? '새 공연으로 옮김' : '공연 옮김'); };
    return (
      <div class="row" style="gap:4px;flex-wrap:wrap;justify-content:flex-end">
        {others.map((s) => <button key={s.id} class="chip" onClick={() => move(s.id)}>{s.name}</button>)}
        <button class="chip on" onClick={() => move('new')}>+ 새 공연</button>
        <button class="chip" onClick={() => setOpen(false)}>✕</button>
      </div>
    );
  }
  return (
    <div class="row" style="gap:4px">
      <button class="chip" aria-label="LED 위로" onClick={() => moveLed(id, -1)}>▲</button>
      <button class="chip" aria-label="LED 아래로" onClick={() => moveLed(id, 1)}>▼</button>
      <button class="chip" onClick={() => setOpen('move')}>공연 옮기기</button>
      <button class="chip" onClick={() => { duplicateLed(id); setOpen(false); toast('LED 복제됨'); }}>복제</button>
      <button class="chip" style="color:var(--danger)" onClick={() => { trashLed(id); toast('휴지통으로 이동'); }}>삭제</button>
      <button class="chip" onClick={() => setOpen(false)}>✕</button>
    </div>
  );
}
