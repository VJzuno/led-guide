/* ZUNO AutoText: 예전 로컬 서버(server.js, localhost:7777) 대신 클라우드(Firestore)로 상태를 주고받음
 * - 조작판(앱 안, 로그인 필요)이 상태를 바꿔 autotext/{room} 에 올림
 * - OBS 송출 화면(output.html · photo.html, 로그인 없음)은 ?room= 으로 같은 문서를 실시간으로 받음
 * - 방 코드 = 추측할 수 없는 긴 무작위 문자열. 앱 도구 데이터로 폰·PC에 같이 맞춰짐
 * - 상태는 JSON 문자열로 저장 (rich 같은 이중 배열은 Firestore에 바로 못 넣음)
 * - 사진은 autotext/{room}/photos/{file} 에 줄인 이미지(dataURL)로, OBS 상태 보고는 reports/ 에 */
import { initializeApp } from 'firebase/app';
import { initializeAuth, indexedDBLocalPersistence, browserLocalPersistence, onAuthStateChanged, type User } from 'firebase/auth';
import { initializeFirestore, memoryLocalCache, doc, getDoc, setDoc, deleteDoc, onSnapshot, collection } from 'firebase/firestore';
import { firebaseConfig } from '../firebase-config';

type Item = { id: string; text?: string; photo?: { file: string } | null; usedAt?: number; [k: string]: unknown };
type State = {
  items: Item[]; liveId: string | null; liveText: string;
  style: Record<string, unknown>; aliases: string | null; photoLiveId: string | null;
  /** 연출(송출한 카드) 수. day = 영업일, today = 그날 수, year = 그 영업일이 속한 해의 수 */
  stats?: { total: number; day: string; today: number; year?: number };
  /** 붙여넣어 두고 보는 연출 순서 메모 (송출과 무관) */
  order?: string;
};
const fresh = (): State => ({ items: [], liveId: null, liveText: '', style: { color: '#ffffff', scale: 1, fade: 350 }, aliases: null, photoLiveId: null });

const ROOM_KEY = 'zunoAutoText.room';
// 기본 앱 이름이어야 앱 본체의 로그인(같은 저장소)을 그대로 씀
const app = initializeApp(firebaseConfig);
const db = initializeFirestore(app, { localCache: memoryLocalCache() });
const q = new URLSearchParams(location.search);
const isPanel = /panel\.html$/.test(location.pathname);

function newRoom() {
  const a = new Uint8Array(15); crypto.getRandomValues(a);
  return [...a].map((b) => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join('');
}
function panelRoom() {
  let r = '';
  try { r = localStorage.getItem(ROOM_KEY) || ''; } catch { /* ignore */ }
  if (!/^[a-z0-9]{12,40}$/.test(r)) {
    r = newRoom();
    try {
      localStorage.setItem(ROOM_KEY, r);
      localStorage.setItem('zuno.toolstamp.' + ROOM_KEY, String(Date.now())); // 앱 동기화로 다른 기기에도
    } catch { /* ignore */ }
  }
  return r;
}
const room = isPanel ? panelRoom() : (q.get('room') || '').replace(/[^a-z0-9]/g, '');
const stateRef = room ? doc(db, 'autotext', room) : null;

/* ---------- 상태 ---------- */
let state: State = fresh();
let user: User | null = null;
const subs = new Set<(s: State) => void>();
const connSubs = new Set<(ok: boolean) => void>();
let connected = false;
const setConn = (ok: boolean) => { connected = ok; connSubs.forEach((f) => f(ok)); };
const notify = () => { const s = JSON.parse(JSON.stringify(state)); subs.forEach((f) => f(s)); };

/* 서버 기록을 받기 전(loaded=false)에 누른 건 화면에만 먼저 보이고 모아 둠 → 받은 뒤 그 위에 다시 적용해서 올림.
 * (예전엔 빈 상태가 그대로 올라가 목록·누적이 통째로 지워질 수 있었음) */
let loaded = false, existed = false;
const early: any[] = [];
if (stateRef) {
  onSnapshot(stateRef, { includeMetadataChanges: true }, (snap) => {
    if (!snap.metadata.fromCache) setConn(true);
    if (snap.metadata.hasPendingWrites) return; // 내가 방금 보낸 것
    const d = snap.data();
    if (!d && snap.metadata.fromCache) return; // 오프라인이라 아직 모름: '없음'으로 보지 않음
    if (d?.json) { try { state = { ...fresh(), ...JSON.parse(d.json) }; } catch { return; } existed = true; } // 못 읽으면 덮어쓰지 않게 그대로 둠
    else if (!d && (existed || !loaded)) { state = fresh(); existed = false; }
    if (!loaded && !snap.metadata.fromCache) {
      loaded = true;
      if (state.stats) loadedStats = { ...state.stats };
      if (early.length) { early.splice(0).forEach(apply); void write(); }
    }
    notify();
    checkDays();
  }, () => setConn(false));
}

/* 쓰기: 한 번에 하나만 보내고, 보내는 동안 바뀐 건 끝나자마자 최신 상태로 한 번 더 (빠른 슬라이더도 밀리지 않게) */
let writing = false, dirty = false;
async function write() {
  if (!stateRef || !user || !loaded) return;
  if (writing) { dirty = true; return; }
  writing = true;
  try {
    do {
      dirty = false;
      await setDoc(stateRef, { owner: user.uid, json: JSON.stringify(state), at: Date.now() });
    } while (dirty);
    setConn(true);
  } catch (e) { console.warn('AutoText 저장 실패', e); setConn(false); }
  finally { writing = false; }
}

const uid = () => Math.random().toString(36).slice(2, 10);
const photoUsed = (file?: string) => !!file && state.items.some((i) => i.photo?.file === file);
const dropPhoto = (file?: string) => { if (file && room && !photoUsed(file)) deleteDoc(doc(db, 'autotext', room, 'photos', file)).catch(() => {}); };

/** 영업일: 낮 12시에 바뀜 (새벽까지 이어지는 영업이 하루로 세어지게) */
const bizDay = (t: number) => { const d = new Date(t - 12 * 3600_000); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
/** 지금까지의 수. 처음이면 목록에 남아 있는 송출 기록(usedAt)으로 시작 */
function statsOf(S: State) {
  const day = bizDay(Date.now());
  const yr = (d: string) => d.split('-')[0];
  const used = S.items.filter((i) => i.usedAt).map((i) => bizDay(i.usedAt!));
  if (!S.stats) return { total: used.length, day, today: used.filter((d) => d === day).length, year: used.filter((d) => yr(d) === yr(day)).length };
  const { total, day: was } = S.stats, today = was === day ? S.stats.today : 0;
  // 올해 수가 없던 예전 기록: 2026년에 세기 시작했으니 2026년이면 전부 올해 것
  const year = yr(was) !== yr(day) ? 0
    : S.stats.year ?? (yr(day) === '2026' ? total : Math.min(total, Math.max(today, used.filter((d) => yr(d) === yr(day)).length)));
  return { total, day, today, year };
}

/* ---------- 연출 수 백업: users/{uid}/autotextDays/{YYYY-MM-DD} ----------
 * 송출 상태와 다른 문서라, 상태가 통째로 지워지거나 방이 바뀌어도 남음. 열 때 백업보다 수가 적으면 자동으로 되살림 */
type Day = { today: number; year: number; total: number; at: number; edited?: boolean };
let loadedStats: State['stats'];           // 처음 받은 그대로 (날이 바뀌기 전 수)
let days = new Map<string, Day>(), daysReady = false, checked = false, editedEarly = false;
const daySubs = new Set<(d: { day: string; n: number }[]) => void>();
const dayId = (d: string) => d.split('-').map((x) => x.padStart(2, '0')).join('-');
const emitDays = () => { const l = [...days].map(([day, d]) => ({ day, n: d.today })).sort((a, b) => (a.day < b.day ? 1 : -1)); daySubs.forEach((f) => f(l)); };
function saveDay(s: NonNullable<State['stats']>, edited = false) {
  if (!user) return;
  const id = dayId(s.day), rec: Day = { today: s.today, year: s.year ?? s.today, total: s.total, at: Date.now() };
  if (edited || days.get(id)?.edited) rec.edited = true;
  days.set(id, rec); emitDays();
  setDoc(doc(db, 'users', user.uid, 'autotextDays', id), rec).catch((e) => console.warn('연출 수 백업 실패', e));
}
/** 백업 기준으로 최소한 있어야 하는 수. 직접 고친 날이 있으면 그날부터만 봄 */
function floorStats(s: NonNullable<State['stats']>) {
  const ids = [...days.keys()].sort(), from = ids.filter((d) => days.get(d)!.edited).pop() ?? '';
  const out = { ...s, year: s.year ?? 0 }, now = dayId(s.day);
  for (const id of ids) {
    if (id < from) continue;
    const d = days.get(id)!;
    out.total = Math.max(out.total, d.total);
    if (id.slice(0, 4) === now.slice(0, 4)) out.year = Math.max(out.year, d.year);
    if (id === now) out.today = Math.max(out.today, d.today);
  }
  return out;
}
/** 상태의 수가 백업보다 적으면 되살림 */
function heal() {
  const s = statsOf(state), f = floorStats(s);
  if (f.total === s.total && f.year === s.year && f.today === s.today) return false;
  state.stats = f; return true;
}
function checkDays() {
  if (checked || !loaded || !daysReady || !user) return;
  checked = true;
  const was = loadedStats;
  if (was && was.total > 0) {                // 아직 백업 안 된 날(백업이 생기기 전·오프라인) 채우기
    const old = days.get(dayId(was.day)), top = floorStats({ ...was, year: was.year ?? 0 });
    if ((!old || was.today > old.today) && was.total >= top.total) saveDay({ ...was, year: was.year ?? (was.day.startsWith('2026-') ? was.total : was.today) });
  }
  // 백업을 받기 전에 직접 고친 숫자는 그대로 인정, 아니면 백업보다 적을 때 되살림
  if (editedEarly) saveDay(statsOf(state), true);
  else if (heal()) { notify(); void write(); }
  const cur = statsOf(state);
  if (cur.today > (days.get(dayId(cur.day))?.today ?? 0)) saveDay(cur);
}
function watchDays() {
  if (!user) return;
  onSnapshot(collection(db, 'users', user.uid, 'autotextDays'), { includeMetadataChanges: true }, (snap) => {
    days = new Map(snap.docs.map((d) => [d.id, d.data() as Day]));
    emitDays();
    if (!snap.metadata.fromCache) { daysReady = true; checkDays(); }
  }, (e) => console.warn('연출 수 백업을 못 읽음', e));
}

/** 예전 server.js 의 apply() 그대로 + 연출 수 */
function apply(cmd: any) {
  const S = state;
  S.stats = statsOf(S);
  switch (cmd.type) {
    case 'add': {
      const list = Array.isArray(cmd.items) ? cmd.items : [cmd.item];
      for (const it of list) if (it) S.items.push({ ...it, id: it.id || uid(), createdAt: Date.now() });
      break;
    }
    case 'update': {
      const it = S.items.find((i) => i.id === cmd.id);
      if (it) {
        const oldFile = it.photo?.file;
        Object.assign(it, cmd.patch || {});
        if ('photo' in (cmd.patch || {}) && oldFile && oldFile !== it.photo?.file) dropPhoto(oldFile);
        if (!it.photo && S.photoLiveId === it.id) S.photoLiveId = null;
        if (S.liveId === it.id) S.liveText = it.text || '';
      }
      break;
    }
    case 'remove': {
      const gone = S.items.find((i) => i.id === cmd.id);
      S.items = S.items.filter((i) => i.id !== cmd.id);
      if (S.liveId === cmd.id) { S.liveId = null; S.liveText = ''; }
      if (S.photoLiveId === cmd.id) S.photoLiveId = null;
      dropPhoto(gone?.photo?.file);
      break;
    }
    case 'move': {
      const i = S.items.findIndex((x) => x.id === cmd.id), j = i + (cmd.dir || 0);
      if (i >= 0 && j >= 0 && j < S.items.length) { const [x] = S.items.splice(i, 1); S.items.splice(j, 0, x); }
      break;
    }
    case 'live': {
      const it = S.items.find((i) => i.id === cmd.id);
      if (it) { S.liveId = it.id; S.liveText = it.text || ''; if (!it.usedAt) { S.stats.total++; S.stats.today++; S.stats.year!++; } it.usedAt = Date.now(); S.photoLiveId = it.photo ? it.id : null; }
      break;
    }
    case 'liveText': S.liveId = null; S.liveText = String(cmd.text || ''); break;
    case 'off': S.liveId = null; S.liveText = ''; S.photoLiveId = null; break;
    case 'photoLive': { const it = S.items.find((i) => i.id === cmd.id); S.photoLiveId = it?.photo ? it.id : null; break; }
    case 'clear': {
      const keep = new Set([S.liveId, S.photoLiveId]);
      const gone = S.items.filter((i) => !keep.has(i.id));
      S.items = S.items.filter((i) => keep.has(i.id));
      for (const g of gone) dropPhoto(g.photo?.file);
      break;
    }
    case 'aliases': S.aliases = cmd.aliases == null ? null : String(cmd.aliases); break;
    case 'orderAdd': S.order = [S.order, ...(cmd.lines || [])].filter(Boolean).join('\n'); break;
    // 숫자 직접 고치기 (총 누적은 올해보다, 올해는 오늘보다 작을 수 없음)
    case 'stats': {
      const n = Math.max(0, Math.floor(+cmd.value || 0)), t = S.stats;
      if (cmd.key === 'total') t.total = Math.max(n, t.year!);
      if (cmd.key === 'year') { t.year = Math.max(n, t.today); t.total = Math.max(t.total, t.year); }
      break;
    }
    case 'order': S.order = String(cmd.text || ''); break;
    case 'style': S.style = { ...S.style, ...(cmd.style || {}) }; break;
  }
}

async function cmd(c: any) {
  if (!user) toastNeedLogin(); // 로그인 전에도 조작판에서는 바로 보이게 (송출 화면으로는 안 나감)
  if (c.type === 'add') c = { type: 'add', items: (Array.isArray(c.items) ? c.items : [c.item]).filter(Boolean).map((i: any) => ({ ...i, id: uid() })) };
  if (!loaded) early.push(c);
  const n0 = state.stats?.total;
  apply(c);
  if (!checked && c.type === 'stats') editedEarly = true;
  if (checked && (c.type === 'stats' || (c.type === 'live' && state.stats!.total !== n0))) {
    if (c.type === 'live') heal();
    saveDay(state.stats!, c.type === 'stats');
  }
  notify();
  await write();
}

/* ---------- 사진 ---------- */
const photoCache = new Map<string, string>();
const photoJobs = new Map<string, Promise<string>>();
function photo(file: string): Promise<string> {
  if (photoCache.has(file)) return Promise.resolve(photoCache.get(file)!);
  if (!photoJobs.has(file)) {
    photoJobs.set(file, (async () => {
      for (let i = 0; i < 3; i++) {
        try {
          const s = await getDoc(doc(db, 'autotext', room, 'photos', file));
          const d = s.data()?.data as string | undefined;
          if (d) { photoCache.set(file, d); return d; }
        } catch { /* 다시 */ }
        await new Promise((r) => setTimeout(r, 800));
      }
      photoJobs.delete(file);
      return '';
    })());
  }
  return photoJobs.get(file)!;
}

/** 이미지 → 줄여서(긴 변 1400px) WebP dataURL. 문서 한도(1MB) 안으로 */
async function shrink(file: File): Promise<{ data: string; w: number; h: number }> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    for (const [max, qual] of [[1400, 0.88], [1100, 0.82], [900, 0.75], [700, 0.7]] as const) {
      const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const w = Math.max(1, Math.round(img.naturalWidth * k)), h = Math.max(1, Math.round(img.naturalHeight * k));
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      c.getContext('2d')!.drawImage(img, 0, 0, w, h);
      let data = c.toDataURL('image/webp', qual);
      if (!data.startsWith('data:image/webp')) data = c.toDataURL('image/png'); // WebP 못 만드는 브라우저
      if (data.length < 900_000) return { data, w, h };
    }
    throw new Error('사진이 너무 커요');
  } finally { URL.revokeObjectURL(url); }
}

async function uploadPhoto(file: File) {
  if (!user) { toastNeedLogin(); return { ok: false, error: '로그인이 필요해요' }; }
  try {
    const { data, w, h } = await shrink(file);
    const name = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    await setDoc(doc(db, 'autotext', room, 'photos', name), { data, w, h, owner: user.uid });
    photoCache.set(name, data);
    return { ok: true, file: name, w, h };
  } catch (e: any) { return { ok: false, error: e?.message || '사진을 못 올렸어요' }; }
}

/* ---------- OBS 화면 상태 보고 (바뀌었을 때 + 1분마다만 씀) ---------- */
const cid = Math.random().toString(36).slice(2, 8);
let lastRep = '', lastRepAt = 0;
function report(info: Record<string, unknown>) {
  if (!room) return;
  const sig = JSON.stringify(info);
  if (sig === lastRep && Date.now() - lastRepAt < 60_000) return;
  lastRep = sig; lastRepAt = Date.now();
  setDoc(doc(db, 'autotext', room, 'reports', `${info.page}-${cid}`), { ...info, at: Date.now() }).catch(() => {});
}
function onReports(cb: (r: { text: any[]; photo: any[] }) => void) {
  if (!room) return;
  let docs: any[] = [];
  const emit = () => {
    const now = Date.now(), out = { text: [] as any[], photo: [] as any[] };
    for (const d of docs) if (now - (d.at || 0) < 150_000 && (d.page === 'text' || d.page === 'photo')) out[d.page as 'text' | 'photo'].push(d);
    for (const l of Object.values(out)) l.sort((a, b) => (b.obs ? 1 : 0) - (a.obs ? 1 : 0));
    cb(out);
  };
  onSnapshot(collection(db, 'autotext', room, 'reports'), (s) => { docs = s.docs.map((d) => d.data()); emit(); });
  setInterval(emit, 10_000);
}

/* ---------- 로그인 (조작판만) ---------- */
let needLoginShown = false;
function toastNeedLogin() {
  if (needLoginShown) return;
  needLoginShown = true;
  const el = document.createElement('div');
  el.className = 'zat-login';
  el.innerHTML = '<b>로그인이 필요해요</b><br>앱 <b>더보기 → 동기화</b>에서 Google 로그인하면 OBS 송출이 연결돼요.';
  el.title = '눌러서 닫기'; el.style.cursor = 'pointer'; el.onclick = () => el.remove();
  document.body.appendChild(el);
}

const base = new URL('.', location.href).href; // …/tools/autotext/
const api = {
  room, cmd, uploadPhoto, photo, report, onReports, statsOf,
  photoSync: (file: string) => photoCache.get(file) || '',
  isLoggedIn: () => !!user,
  onDays(cb: (d: { day: string; n: number }[]) => void) { daySubs.add(cb); emitDays(); },
  outputUrl: () => `${base}output.html?room=${room}`,
  photoUrl: () => `${base}photo.html?room=${room}`,
  subscribe(cb: (s: State) => void, conn?: (ok: boolean) => void) {
    subs.add(cb); if (conn) { connSubs.add(conn); conn(connected); }
    cb(JSON.parse(JSON.stringify(state)));
  },
};
(window as any).ZAT = api;

function ready() { (window as any).__zatReady = true; dispatchEvent(new Event('zat-ready')); }
if (isPanel) {
  const auth = initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence] });
  let first = true;
  onAuthStateChanged(auth, (u) => {
    user = u;
    if (!u) toastNeedLogin();
    if (first) { first = false; watchDays(); ready(); }
  });
} else ready();
