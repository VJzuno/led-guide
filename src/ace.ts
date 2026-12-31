/** CLUB ACE 고정 인풋맵: ACE 탭에서 바로 여는 프로젝트 하나 (LED 1개 · 면 9개 + Border)
 *  - id 와 시각이 고정이라 기기마다 만들어도 하나로 합쳐지고, 이미 고친 값(클라우드)이 있으면 그쪽이 이김 */
import { emit, getProject, getLed, getBorder, newLed, addLed, addBorder, saveProject, restoreProject } from './store';
import { ACE_ID, ACE_FACES as FACES, ACE_W as W, ACE_H as H, ACE_V } from './acemap';
import { facesToWins, newLayer } from './border';
import { inputLayout } from './layout';

export function ensureAce() {
  const p = getProject(ACE_ID);
  if (!p) {
    const np = { id: ACE_ID, name: 'ACE 인풋', order: 1, createdAt: 1, updatedAt: 1 };
    saveProject(np);
    np.updatedAt = 1;
    emit();
  } else if (p.deletedAt) restoreProject(ACE_ID);

  const ledId = ACE_ID + '-led', borderId = ACE_ID + '-border';
  if (!getLed(ledId)) {
    const l = newLed(ACE_ID);
    Object.assign(l, { id: ledId, aceV: ACE_V, order: 1, number: '01', name: 'ACE_Input', header: 'ACE_261220', gapPx: 0, createdAt: 1, updatedAt: 1 });
    l.cabinet = { pxW: 64, pxH: 64, mmW: 500, mmH: 500 };
    l.faces = FACES.map(([name, , , w, h], i) => ({ id: `${ACE_ID}-f${i + 1}`, name, w, h, gapBefore: false }));
    l.input.manual = Object.fromEntries(FACES.map(([, x, y], i) => [`${ACE_ID}-f${i + 1}`, { x, y }]));
    l.input.canvas = { mode: 'custom', w: W, h: H };
    addLed(l);
  }
  if (!getBorder(borderId)) {
    const lay = inputLayout(getLed(ledId)!);
    const base = { ...newLayer('', '', lay.W, lay.H), dir: 'in' as const, edgeOpen: false };
    addBorder({
      id: borderId, aceV: ACE_V, projectId: ACE_ID, follow: true, order: 1, name: 'ACE_Input_Border', W: lay.W, H: lay.H, createdAt: 1, updatedAt: 1,
      layers: [
        { ...base, id: borderId + '-line', name: 'LINE', mode: 'line', color: '#FFFFFF', wins: facesToWins(lay, 4, 0) },
        { ...base, id: borderId + '-feather', name: 'FEATHER', wins: facesToWins(lay) },
      ],
    });
  }
}
