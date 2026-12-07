---
type: architecture
title: 앱 셸 · 부팅 · 라우팅 · PWA
description: Zuno Workspace(LED 가이드 메이커) PWA의 진입점 main.tsx가 어떻게 부팅하고, 해시 라우팅으로 화면과 하단 탭을 고르며, 서비스 워커 업데이트와 Vite 멀티 페이지 빌드를 다루는지 설명한다.
tags: [architecture, boot, routing, pwa, service-worker, vite]
verified:
  - by: openwiki/0.9.0
    at: 2026-12-07T10:26:15.605Z
---

# 앱 셸 · 부팅 · 라우팅 · PWA

## 역할

`src/main.tsx` 하나가 앱 셸 전체다. Preact 루트 컴포넌트 `App`, 해시 라우터, 하단 탭바, 전역 모달·토스트·업데이트 배너, 그리고 데이터 로딩(`boot`)을 모두 가진다. 별도 라우터 라이브러리나 상태 관리 라이브러리는 없다. 상태는 [데이터 모델 · 스토어](../data/model-and-persistence.md)의 `store.ts`가 맡는다.

`index.html`은 다크 배경과 iOS 홈 화면 앱용 메타 태그를 넣고, 모든 로고를 Resolume 민트(#7FFFD2) 한 색으로 칠하는 SVG 필터 `zuno-tint`를 정의한 뒤 `/src/main.tsx`를 불러온다.

## 부팅 순서

모듈이 로드되면 다음 순서로 진행된다.

1. `startClickSound()`: 버튼·탭 클릭음(Web Audio 합성, `localStorage 'zuno.click'`으로 켜고 끔. `src/click.ts`).
2. `handleDriveRedirect()`: 아이폰에서 구글 드라이브 로그인 리디렉션으로 돌아온 경우, 라우터가 주소를 읽기 전에 토큰을 먼저 처리한다([백업 · 동기화](../sync/backup-and-sync.md)).
3. `*.firebaseapp.com` 호스트면 로그인 창 전용 주소로 보고, 서비스 워커를 모두 해제한 뒤 `https://zuno-workspace.web.app/`로 보낸다(`/__/` 경로는 제외).
4. 프로덕션이고 로그인 헬퍼 호스트가 아니면 `registerSW`로 서비스 워커를 등록한다.
5. `render(<App />)` 후 `boot()`를 호출한다.

`boot()`는 다음을 한다.

- `loadAll()`로 IndexedDB의 프로젝트·LED·보더·설정·내보내기 메타를 `state`에 넣고 포인트 컬러를 적용한다.
- 저장소가 새로 만들어졌고 프로젝트가 없으면 `createSample()`로 샘플 프로젝트를 만든다.
- 저장소 영구 보존 요청, 백업 메타 복원, 예전 Border Maker 설정 1회 이전(`importOldBorderMaker`), 예전 보더 기본 이름(`보더 1`, `Border 1`, `프로젝트명_Border 2`)을 `기준LED이름_Border` 형식으로 바꾸는 정리를 한다.
- 실패하면 "저장소를 열 수 없습니다" 경고를 띄우고, 어느 경우든 `ready: true`로 바꾼다.
- 가이드 폰트를 비동기로 불러온 뒤 `fontsReady` 카운터를 올린다(렌더러가 다시 그리도록).
- **호스트에 따라 동기화 방식을 고른다.** `onFirebaseHost()`가 참이면(`*.web.app`, `*.firebaseapp.com`, localhost) Firebase 실시간 동기화 `startCloud()`, 아니면(예전 GitHub Pages 주소) 구글 드라이브 자동 동기화 `startAutoSync()`.

`App`은 `isUnlocked()` 결과가 나오고 `state.ready`가 될 때까지 아무것도 그리지 않는다. 잠겨 있으면 `<Lock>` 화면만 보인다([배포 · 접근 잠금](../operations/deploy-and-access.md)).

## 해시 라우팅

`useRoute()`는 `location.hash`(앞의 `#` 제거, 없으면 `/`)를 상태로 들고 `hashchange` 때마다 갱신하며 맨 위로 스크롤한다. `App`이 `/`로 나눈 조각으로 화면을 고른다.

| 해시 | 화면 | 하단 탭 |
| --- | --- | --- |
| `#/` (기타) | `Home` | 홈 |
| `#/projects` | `Projects` (행사 목록) | 행사 |
| `#/project/<id>` | `ProjectView` | 행사 |
| `#/led/<id>` / `#/led/<id>/out` | `InputGuide` / `OutputGuide` | 행사 |
| `#/border/<id>` | `BorderEditor` | 행사 |
| `#/club` | `Club` (ACE) | ACE |
| `#/club/logo`, `insta`, `djlogo`, `autotext`, `report` | `ToolFrame`로 `public/tools/*.html` | ACE |
| `#/tool/cuesheet`, `#/tool/framedelay` | `ToolFrame` | 더보기 |
| `#/recent` | `Recent` | 더보기 |
| `#/menu/<sub>` | `Menu` | 더보기 |

`#/logo`, `#/report`는 예전 주소 호환용 별칭이다. 각 화면 컴포넌트는 `key`에 id를 넣어, 같은 종류 화면 사이를 옮길 때 상태가 새로 시작되게 한다. 도구 화면의 구조는 [앱 안 VJ 도구](../tools/embedded-tools.md)를 본다.

하단 탭은 홈 · 행사 · ACE · 더보기 네 개다. 더보기 탭의 보라 점은 Firebase 호스트가 아니고, 드라이브 연결도 없으며, `needsBackup()`이 참일 때만 뜬다.

## 바깥 화면 스크롤 잠금 (fitLock)

`OUTER` 정규식(`/`, `/projects`, `/club`, `/menu`)에 맞는 바깥 화면에서는 렌더 뒤마다, 그리고 창 크기가 바뀔 때마다 `fitLock`이 `.screen` 자식들의 가장 아래 끝을 잰다. 하단바(PC에서 세로 사이드바일 때는 제외) 위에 다 들어가면 `<html>`에 `fit-lock` 클래스를 붙여 문서 스크롤을 막고 맨 위로 되돌린다. 하위 화면에서는 클래스를 뗀다.

## 전역 오버레이

- **업데이트 토스트:** 서비스 워커의 `onNeedRefresh`가 `updateReady`를 켠다. 하단 토스트 아무 곳이나 누르면 `updateSW(true)` 후 1.5초 뒤 새로고침한다. 데이터는 IndexedDB에 있어서 그대로 남는다. 앱이 열려 있는 동안 온라인이면 1시간마다 `reg.update()`로 새 버전을 확인한다.
- **확인 모달:** `store.ask()`/`notice()`가 띄우고 `answer()`로 닫는다.
- **CalcBar:** 숫자 칸 수식 입력용 키 줄([레이아웃 계산](../guides/layout-engine.md)).
- **saveFallback:** iOS에서 공유가 안 될 때 이미지를 길게 눌러 저장하게 하는 전체 화면 폴백([렌더링 · 내보내기](../guides/rendering-and-export.md)).

## Vite · PWA 설정

`vite.config.ts`:

- `base`는 `BASE_PATH` 환경 변수(예전 GitHub Pages 하위 경로용), 없으면 `/`.
- `__APP_VERSION__`에 `package.json` 버전을 주입한다.
- `vite-plugin-pwa`는 `registerType: 'prompt'`, `injectRegister: false`다. 즉 자동 새로고침하지 않고 위 토스트로 사용자에게 맡긴다. 매니페스트 이름은 "Zuno Workspace".
- Workbox는 JS/CSS/HTML/PNG/SVG/woff2/webmanifest를 전부 프리캐시해 완전 오프라인으로 돈다(파일당 최대 8MB). 단 `tools/vendor/ffmpeg/**`(ProRes 인코더)는 프리캐시에서 빼고 처음 쓸 때 받는다.
- `navigateFallback`은 `index.html`이지만 `/tools/` 경로와 Firebase 로그인 경로 `/__/`는 예외다. 도구 HTML이 앱 셸로 바뀌거나 로그인이 멈추는 것을 막는다.
- 도구가 쓰는 Google Fonts는 런타임 캐시(CSS는 StaleWhileRevalidate, 폰트 파일은 CacheFirst 1년)로 둔다.
- 빌드 입력이 여러 개다: `index.html` 말고도 AutoText 페이지 `tools/autotext/panel.html`, `output.html`, `photo.html`이 같은 Firebase 모듈을 묶어 쓰는 별도 진입점이다([AutoText](../tools/autotext.md)).

## 확장 포인트

- 새 화면: `src/ui/`에 컴포넌트를 만들고 `App`의 라우팅 `if` 사슬과(필요하면) `tabs` 배열에 추가한다. 바깥 화면이면 `OUTER`도 고친다.
- 새 정적 도구: `public/tools/`에 HTML을 넣고 `ToolFrame` 라우트를 추가한다. `/tools/` 아래라 서비스 워커 폴백 예외가 자동으로 적용된다.
- 새 독립 페이지(빌드가 필요한 TS 진입점): `rollupOptions.input`에 추가한다.

## 테스트

자동화 테스트는 없다. `npm run build`(=`tsc --noEmit && vite build`)가 타입 검사 역할을 하고, 서비스 워커 동작은 `npm run preview`로 확인한다(`npm run dev`에서는 서비스 워커가 꺼짐).
