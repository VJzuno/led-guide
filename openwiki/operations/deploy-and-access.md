---
type: operations
title: 배포 · 접근 잠금 · 보안 규칙
description: Firebase Hosting(zuno-workspace.web.app) 배포 명령과 예전 GitHub Pages 워크플로, 빌드 환경 변수(VITE_PASS_HASH, VITE_GOOGLE_CLIENT_ID, BASE_PATH), 비밀번호 해시 잠금과 기기별 PIN, Firestore 보안 규칙, 보조 스크립트를 설명한다.
tags: [deploy, firebase, github-pages, lock, security, firestore-rules]
verified:
  - by: openwiki/0.9.0
    at: 2026-12-07T10:26:15.605Z
---

# 배포 · 접근 잠금 · 보안 규칙

## 배포 대상 두 곳

| 대상 | 주소 | 방법 | 동기화 방식 |
| --- | --- | --- | --- |
| **Firebase Hosting (현재 주 배포)** | `https://zuno-workspace.web.app/` | `npm run deploy:web` (로컬에서 Firebase CLI) | Firestore 실시간 |
| GitHub Pages (예전 주소) | `https://vjzuno.github.io/led-guide/` | `main` push → `.github/workflows/deploy.yml` | 구글 드라이브 (이전용) |

앱은 실행 중인 호스트를 보고 동기화 방식을 고른다([앱 셸](../architecture/app-shell.md), [백업 · 동기화](../sync/backup-and-sync.md)).

### Firebase

- `npm run deploy:web` = `tsc --noEmit && vite build && firebase deploy --only hosting,firestore:rules --project zuno-workspace`. **호스팅과 Firestore 규칙이 함께 배포된다.**
- `.firebaserc`의 기본 프로젝트는 `zuno-workspace`다.
- `firebase.json`: `dist`를 공개 폴더로 쓰고, `/sw.js`, `/index.html`, `/manifest.webmanifest`에 `Cache-Control: no-cache`를 붙인다. 그래서 서비스 워커가 새 버전을 바로 알아챈다.
- `src/firebase-config.ts`의 웹 API 키는 공개값이다. 접근 제어는 Firestore 규칙이 한다.

### GitHub Pages 워크플로

`main`에 push하면(또는 수동 실행하면) Node 22로 `npm ci && npm run build`를 돌리고 `dist`를 Pages에 올린다. 빌드 환경 변수:

- `VITE_PASS_HASH`: 저장소 **Secret**
- `VITE_GOOGLE_CLIENT_ID`: 저장소 **Variable**(공개값)
- `BASE_PATH=/<저장소 이름>/`: Pages 하위 경로용 Vite `base`

이 워크플로는 Firebase에 배포하지 않는다. 그래서 `main`에 push해도 `zuno-workspace.web.app`은 바뀌지 않고, Firebase 쪽은 `deploy:web`을 따로 실행해야 한다.

## 환경 변수

`.env.example` 참고. 로컬에서는 `.env.local`(git 제외)에 넣는다.

- `VITE_PASS_HASH`: 잠금 비밀번호의 SHA-256 hex(64자). 비우면 잠금 화면 없이 열린다.
- `VITE_GOOGLE_CLIENT_ID`: 구글 드라이브 동기화용 OAuth 클라이언트 ID. 비우면 앱 설정 화면에서 입력한다.
- `BASE_PATH`: 빌드 `base`(기본 `/`).

## 첫 실행 잠금 (`src/lock.ts`, `src/ui/Lock.tsx`)

**가벼운 접근 차단용이지 보안 장치가 아니다.** 정적 사이트라서 해시와 앱 코드는 누구나 받을 수 있다. 실제 데이터 보호는 기기 저장소(IndexedDB)와 Firestore 규칙(본인 uid)에 기댄다.

- **마스터 비밀번호:** 빌드 때 주입된 `VITE_PASS_HASH`(64자일 때만 잠금 켜짐)와 입력값의 SHA-256(Web Crypto)을 비교한다. 평문은 코드나 저장소 어디에도 없다.
- 통과하면 해제 기록을 **localStorage(`zuno.unlocked`)와 IndexedDB `meta.unlock` 두 곳**에 남긴다. 앱 업데이트나 한쪽 저장소가 지워져도 다시 묻지 않는다. 해시를 바꿔도 이미 해제된 기기는 다시 잠기지 않는다.
- **5회 연속 틀리면 30초** 동안 입력을 막는다(localStorage 카운터).
- **기기별 비밀번호(PIN):** 더보기 메뉴에서 정한다. `salt + 비밀번호`의 SHA-256을 localStorage `zuno.device.pin`에 저장하며 동기화되지 않는다. 설정되어 있으면 **앱을 열 때마다**(sessionStorage 기준, 창을 닫으면 다시 잠김) 묻는다. 기기 PIN이나 마스터 비밀번호 둘 중 하나로 열린다. 숫자 4자리가 맞으면 엔터 없이 바로 열린다. "지금 잠그기"는 세션 표시를 지우고 새로고침한다.

### 비밀번호 바꾸기

- `npm run hash -- "비밀번호"` → 해시 출력(`scripts/hash.mjs`).
- `sh scripts/set-password.sh [owner/repo]`: 비밀번호를 화면에 안 보이게 두 번 입력받아 해시만 GitHub Secret `VITE_PASS_HASH`에 넣는다(gh CLI 로그인 필요, 기본 저장소 `VJzuno/led-guide`). 그다음 배포를 다시 해야 적용된다. Firebase 배포에는 로컬 `.env.local` 값이 쓰인다.

## Firestore 보안 규칙 (`firestore.rules`)

- `users/{uid}/**`: 로그인한 본인 uid만 읽고 쓸 수 있다. 앱 데이터 동기화 경로다.
- `autotext/{room}`:
  - 읽기는 누구나 할 수 있다(OBS 송출 화면은 로그인 없음). 방 코드가 추측할 수 없는 긴 무작위 문자열이라는 점에 기댄다.
  - 생성·수정·삭제는 `owner == request.auth.uid`인 방 주인만 할 수 있다. 수정할 때 owner를 바꿀 수 없다.
  - `photos/{file}`: 읽기는 누구나, 쓰기는 방 주인만(부모 방 문서의 owner까지 확인).
  - `reports/{rid}`: 로그인 없이 쓸 수 있되 필드 12개 이하, `page`가 `text` 또는 `photo`인 작은 문서만 허용한다.

자세한 데이터 흐름은 [AutoText](../tools/autotext.md)를 본다.

## 보조 스크립트 (`scripts/`)

- `hash.mjs`, `set-password.sh`: 위 참조.
- `make-liminal-backup.mjs`: 특정 투어(LiMiNaL)의 도시별 LED 구성을 앱 백업 JSON(LED만)으로 만든다. 앱의 "백업 파일 불러오기"가 id 기준으로 합치므로 기존 데이터는 그대로 남는다.
- `icon-maker.html`/`icon-maker.ts`: 앱 아이콘 PNG를 만드는 도구.

## 운영 시 주의

- 자동 테스트와 CI 검증은 없다. 배포 전 확인은 `npm run build`(타입 검사 포함)와 `npm run preview`(서비스 워커 켜짐, 오프라인 확인)뿐이다.
- Firestore 규칙을 고칠 때는 `deploy:web`이 규칙까지 함께 올린다는 점을 기억한다. AutoText OBS 화면은 비로그인 읽기에 기대므로 `autotext` 읽기를 막으면 송출이 끊긴다.
