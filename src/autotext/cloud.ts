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
  /** 연출(송출한 카드) 수. day = 영업일, today = 그날 수 */
  stats?: { total: number; day: string; today: number };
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

if (stateRef) {
  onSnapshot(stateRef, { includeMetadataChanges: true }, (snap) => {
    if (!snap.metadata.fromCache) setConn(true);
    if (snap.metadata.hasPendingWrites) return; // 내가 방금 보낸 것
    const d = snap.data();
    if (d?.json) { try { state = { ...fresh(), ...JSON.parse(d.json) }; } catch { /* ignore */ } }
    else if (!snap.exists()) state = fresh();
    notify();
  }, () => setConn(false));
}

/* 쓰기: 한 번에 하나만 보내고, 보내는 동안 바뀐 건 끝나자마자 최신 상태로 한 번 더 (빠른 슬라이더도 밀리지 않게) */
let writing = false, dirty = false;
async function write() {
  if (!stateRef || !user) return;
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
  if (!S.stats) {
    const used = S.items.filter((i) => i.usedAt);
    return { total: used.length, day, today: used.filter((i) => bizDay(i.usedAt!) === day).length };
  }
  return S.stats.day === day ? { ...S.stats } : { total: S.stats.total, day, today: 0 };
}

/** 예전 server.js 의 apply() 그대로 + 연출 수 */
function apply(cmd: any) {
  const S = state;
  S.stats = statsOf(S);
  switch (cmd.type) {
    case 'add': {
      const list = Array.isArray(cmd.items) ? cmd.items : [cmd.item];
      for (const it of list) if (it) S.items.push({ ...it, id: uid(), createdAt: Date.now() });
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
      if (it) { S.liveId = it.id; S.liveText = it.text || ''; if (!it.usedAt) { S.stats.total++; S.stats.today++; } it.usedAt = Date.now(); S.photoLiveId = it.photo ? it.id : null; }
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
    case 'order': S.order = String(cmd.text || ''); break;
    case 'style': S.style = { ...S.style, ...(cmd.style || {}) }; break;
  }
}

async function cmd(c: any) {
  if (!user) toastNeedLogin(); // 로그인 전에도 조작판에서는 바로 보이게 (송출 화면으로는 안 나감)
  apply(c);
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
    if (first) { first = false; ready(); }
  });
} else ready();
