export const SCHEMA_VERSION = 7;

/** 공연: 프로젝트 안의 묶음. 안의 LED 가이드·보더가 같은 LED 해상도를 씀
 *  size 가 없으면 첫 LED(기준 LED)의 인풋 크기를 자동으로 사용 */
export interface Show {
  id: string;
  name: string;
  order: number;
  size?: { w: number; h: number };
  /** 공연 이름 아래 설명 (날짜 · 위치) */
  desc?: string;
}

export interface Project {
  id: string;
  name: string;
  order: number;
  /** 없으면 기본 공연 하나 (id = `${projectId}-s1`) */
  shows?: Show[];
  /** 행사 로고 (data URL · 투명 배경 webp/png, 긴 변 최대 900px). 행사 목록 카드와 행사 화면 맨 위에 보임 */
  logo?: string;
  /** 행사 로고 크기 (%) · 없으면 100. 목록 카드와 행사 화면 맨 위에 같이 적용 */
  logoSize?: number;
  /** 제목 아래 설명 (날짜 · 장소 등, 여러 줄) */
  desc?: string;
  /** 카톡방 배경·프로필 세트 (로고별 색상 세트) */
  kakao?: KakaoKit;
  createdAt: number;
  updatedAt: number;
  deletedAt?: number;
}

/* ---------- 카톡방 배경·프로필 (프로젝트 안) ----------
 * 로고 하나에 색상 세트 여러 개. 색상 세트 하나 = 배경(BG) + 프로필(PF) PNG 한 쌍 */
export interface KakaoStyle {
  id: string;
  name: string;
  /** original = 로고 원래 색 · solid = 한 가지 색 · gradient = 두 색 그라데이션 */
  mode: 'original' | 'solid' | 'gradient';
  c1: string;
  c2: string;
  /** 그라데이션 방향: v = 위→아래, h = 왼쪽→오른쪽 */
  dir: 'v' | 'h';
  /** 바탕색 */
  bg: string;
}
export interface KakaoLogo {
  id: string;
  name: string;
  /** 투명 배경 로고 (data URL, 긴 변 최대 1200px) */
  src: string;
  /** 배경에서 로고 폭 (캔버스 폭 대비 %) */
  bgSize: number;
  /** 배경에서 로고 밝기 (%) · 낮을수록 어둡게 깔림 */
  bgDim: number;
  /** 배경에서 로고 위아래 위치 (캔버스 높이 대비 %, + = 아래) */
  bgY: number;
  /** 프로필에서 로고 폭 (%) */
  pfSize: number;
  styles: KakaoStyle[];
  /** 설정 버전. 2 = 배경 로고 기본 크기 50% 적용 후 */
  v?: number;
}
export interface KakaoKit { logos: KakaoLogo[] }

export interface Face {
  id: string;
  name: string;
  /** 면 크기 (픽셀 기준). 캐비닛 수는 여기서 계산 */
  w: number;
  h: number;
  gapBefore: boolean;
  /** 이 면만 다른 LED 한 칸(캐비닛) 크기 px. 없으면 LED 전체 캐비닛 */
  cab?: { w: number; h: number };
  /** 이 면만 센터 로고 켜기(false)·끄기(true). 없으면 LED 전체 설정(noLogo) */
  noLogo?: boolean;
  /** 이 면만 로고 크기 (1 = 이 면 짧은 변의 20%). 없으면 모든 면 같은 크기 */
  logoScale?: number;
  /** 이 면만 글자 크기·자간·행간 (정한 것만) */
  typo?: Partial<Typography>;
  /** 이 면만 표시 켜기·끄기 (정한 것만) */
  opt?: FaceOptions;
}
export type FaceOptions = Partial<Pick<GuideOptions, 'panelNumbers' | 'crosshair' | 'diagonals' | 'faceLabels' | 'aeCoords' | 'fitCircle' | 'rings'>>;

export interface GuideOptions {
  panelNumbers: boolean;
  crosshair: boolean;
  diagonals: boolean;
  faceLabels: boolean;
  headerBars: boolean; // 좌하단 헤더 태그
  infoTag: boolean;    // 우하단 정보 태그
  aeCoords: boolean;
  logo: boolean;      // 가운데 원 + 로고
  fitCircle: boolean; // 면에 꽉 맞는 원 (PNG/정지)
  rings: boolean;     // 퍼지는 링 (PNG에는 정지 프레임으로)
}

/** 가이드 글자 설정 (크기는 배율, 자간은 글자 크기 대비 em, 행간은 배수) */
export interface Typography {
  nameSize: number;
  nameTracking: number;
  infoSize: number;
  infoTracking: number;
  infoLeading: number;
  tagL: number;   // 화면 좌하단 정보 크기
  tagR: number;   // 화면 우하단 해상도 크기
}
export const DEFAULT_TYPO: Typography = { nameSize: 1, nameTracking: 0, infoSize: 1, infoTracking: 0, infoLeading: 1.45, tagL: 1, tagR: 1 };

/** 영상 모션 시간 (초). 빌드업: sweep 동안 캐비닛이 왼쪽 아래부터 가로로 쌓이고 → fade 동안 위 요소가 한 번에 페이드인 → hold 동안 링 */
export interface MotionCfg {
  sweep: number;  // 픽셀맵 쌓이는 시간
  fade: number;   // 위 요소 페이드인 시간
  hold: number;   // 다 나온 뒤 링 유지 시간
  loop: number;   // 루프 영상 길이 = 링 주기
}
export const DEFAULT_MOTION: MotionCfg = { sweep: 2.4, fade: 1.2, hold: 3, loop: 4 };

export type OutputPreset = 'UHD' | 'DCI' | 'FHD' | 'CUSTOM';
export type Flow = 'row-wrap' | 'column-wrap';
export type Align = 'top-left' | 'center';

export interface Led {
  id: string;
  projectId: string;
  /** 속한 공연. 없거나 공연이 없어졌으면 첫 공연 */
  showId?: string;
  order: number;
  /** ACE 인풋맵 배치 버전 (acemap.ts) */
  aceV?: number;
  number: string;
  name: string;
  header: string;
  pitchModel: string;
  cabinet: { pxW: number; pxH: number; mmW: number; mmH: number };
  /** (v4 이전) 세로 캐비닛 수. v5부터 면별 h 픽셀 사용 */
  rows?: number;
  gapPx: number;
  faces: Face[];
  /** 면 이름·정보 글자 (인풋·아웃풋 공통). 없으면 DEFAULT_TYPO */
  typo?: Typography;
  /** 커스텀 로고 (PNG dataURL). 없으면 기본 ZUNO 로고 */
  logo?: string;
  /** 첨부한 로고를 원래 색 그대로. 없으면 기본 로고처럼 철 질감으로 돌출 */
  logoFlat?: boolean;
  /** 로고 없애기: 로고·로고 원 없이 가운데에 LED(면) 이름, 링은 가운데서 퍼짐. 인풋·아웃풋 공통 */
  noLogo?: boolean;
  /** 가운데 로고 원 크기 배율 (1 = 기본, 가장 작은 면의 20%). 인풋·아웃풋 공통 */
  logoScale?: number;
  /** 영상 모션 시간. 없으면 DEFAULT_MOTION */
  motion?: MotionCfg;
  input: {
    options: GuideOptions;
    /** 인풋 캔버스 크기. auto = 면 배치에 맞춤 */
    canvas?: { mode: 'auto' | 'custom'; w: number; h: number };
    /** 면별 수동 위치 (드래그 배치). 값이 있으면 자동 배치보다 우선 */
    manual?: Record<string, { x: number; y: number }>;
    /** 불러온 인풋맵 원본 (검수용 반투명 오버레이, 축소 JPEG). PNG/영상 출력에는 안 들어감 */
    map?: { src: string; w: number; h: number };
    doneAt?: number;
  };
  output: {
    preset: OutputPreset;
    customW: number;
    customH: number;
    keepGap: boolean;
    flow: Flow;
    align: Align;
    /** 면별 수동 위치 (향후 드래그 편집용). 값이 있으면 자동 배치보다 우선 */
    manual?: Record<string, { x: number; y: number }>;
    /** 면별 출력 크기 (늘이기·FULL). 있으면 원래 크기로 그린 면을 이 크기로 늘려서 넣음 */
    size?: Record<string, { w: number; h: number }>;
    options: GuideOptions;
    doneAt?: number;
  };
  createdAt: number;
  updatedAt: number;
  deletedAt?: number;
}

/* ---------- 보더 (프로젝트 안) ----------
 * 보더 묶음(BorderSet) = 캔버스 하나 + 레이어 여러 장. 레이어 하나가 보더 PNG 한 장.
 * 레이어 안의 창: hole = 영상이 보이는 창, block = 그 영역만 가림 */
/** cv = 왼쪽·오른쪽 변을 바깥으로 볼록하게 (모서리가 안쪽으로 들어가는 양, px), ch = 위·아래 변을 볼록하게 */
export interface BorderWin { t: 'hole' | 'block'; x: number; y: number; w: number; h: number; b: number; f: number; r: number; cv?: number; ch?: number }
export interface BorderLayer {
  id: string;
  name: string;
  visible: boolean;
  wins: BorderWin[];
  dir: 'center' | 'out' | 'in';
  curve: 'gauss' | 'smooth' | 'linear';
  /** 캔버스 가장자리에 닿은 변은 페더 없음 */
  edgeOpen: boolean;
  /** line = 창 안쪽 테두리 선만 (두께 = 창의 b), 나머지 투명 */
  mode: 'overlay' | 'matte' | 'line';
  color: string;
  opacity: number;
  invert: boolean;
}
export interface BorderSet {
  /** ACE 인풋맵 배치 버전 (acemap.ts) */
  aceV?: number;
  id: string;
  projectId: string;
  showId?: string;
  /** 공연 LED 해상도 따라가기 (기본 켜짐) */
  follow?: boolean;
  order: number;
  name: string;
  W: number;
  H: number;
  layers: BorderLayer[];
  createdAt: number;
  updatedAt: number;
  deletedAt?: number;
}

export type GuideKind = 'IN' | 'OUT';

export interface ExportMeta {
  id: string;
  projectId: string;
  ledId: string;
  kind: GuideKind;
  fileName: string;
  w: number;
  h: number;
  createdAt: number;
  format?: 'png' | 'mp4' | 'webm' | 'mov';
  variant?: 'LOOP' | 'BUILD';
}
export interface ExportRecord extends ExportMeta {
  blob: Blob;
}

export interface Settings {
  accent: string;
  defaultPreset: OutputPreset;
  logoTint: 'white' | 'accent';
}

export const DEFAULT_SETTINGS: Settings = { accent: '#1A9314', defaultPreset: 'UHD', logoTint: 'white' };

export const DEFAULT_OPTIONS: GuideOptions = {
  panelNumbers: true,
  crosshair: true,
  diagonals: true,
  faceLabels: true,
  headerBars: true,
  infoTag: true,
  aeCoords: false,
  logo: true,
  fitCircle: true,
  rings: true,
};

export const PRESETS: Record<Exclude<OutputPreset, 'CUSTOM'>, { label: string; w: number; h: number }> = {
  UHD: { label: '4K UHD', w: 3840, h: 2160 },
  DCI: { label: 'DCI 4K', w: 4096, h: 2160 },
  FHD: { label: 'FHD', w: 1920, h: 1080 },
};

export interface BackupFile {
  app: 'zuno-led-guide-maker';
  schemaVersion: number;
  exportedAt: number;
  settings: Settings;
  projects: Project[];
  leds: Led[];
  /** 프로젝트 안 보더 묶음 */
  borders?: BorderSet[];
  /** 앱 안 도구(큐시트·근무일지·Border Maker·3D 로고)의 저장 데이터. 키 → { 값, 마지막 수정 시각 } */
  tools?: Record<string, { value: string; at: number }>;
}
