---
type: data-model
title: 데이터 모델 · IndexedDB · 스토어
description: 행사(Project)·공연(Show)·LED·면(Face)·보더(BorderSet)·내보내기 기록의 스키마, IndexedDB 'zuno-led' 저장소와 SCHEMA_VERSION 마이그레이션, 메모리 스토어의 0.25초 디바운스 자동 저장, 소프트 삭제와 원격 변경 반영 규칙을 설명한다.
tags: [data-model, indexeddb, store, migration, persistence]
verified:
  - by: openwiki/0.9.0
    at: 2026-12-07T10:26:15.605Z
---

# 데이터 모델 · IndexedDB · 스토어

## 개념 계층

```
Project (행사)
 └─ Show (공연)          같은 공연 안의 LED·보더는 같은 LED 해상도를 공유
     ├─ Led (LED 가이드)  면(Face) 여러 개 + 인풋/아웃풋 설정
     └─ BorderSet (보더)  레이어 → 창
Settings (포인트 컬러, 기본 아웃풋 프리셋, 로고 색)
ExportRecord (내보낸 PNG/영상 Blob, '최근' 화면)
```

모든 타입은 `src/types.ts`에 있다. 화면 문구로 프로젝트는 "행사"다.

- **Project:** `shows?`가 없거나 비어 있으면 id가 `${projectId}-s1`인 기본 공연 하나("공연 1")가 있는 것으로 본다(`showsOf`). 행사 로고(data URL)와 로고 크기를 가질 수 있다.
- **Show:** 직접 지정한 `size?`가 없으면 그 공연 **첫 LED(기준 LED)**의 인풋 레이아웃 크기가 공연 해상도다(`showSize`). 그래서 LED 순서를 바꾸면 기준 해상도가 바뀐다.
- **Led:** `showId`가 없거나 지워진 공연을 가리키면 첫 공연에 속한 것으로 본다(`showKey`). 캐비닛 px/mm, 면 사이 갭(`gapPx`), 면 목록, 글자(`typo`), 로고, 모션 시간, 그리고 `input`/`output` 블록(옵션, 수동 위치, 캔버스, 프리셋, 흐름·정렬, 늘이기 크기, 인풋맵 오버레이)을 가진다. 계산 규칙은 [레이아웃 계산](../guides/layout-engine.md)을 본다.
- **Face:** 면 크기는 v5부터 **픽셀 기준**(`w`, `h`)이다. 캐비닛 수는 여기서 계산한다. `gapBefore`는 이 면 앞에 갭을 둘지 정한다.
- **BorderSet:** [보더 편집기](../borders/border-editor.md) 참조.
- 공통 메타: `id`(UUID), `order`, `createdAt`, `updatedAt`, `deletedAt?`(소프트 삭제).

## IndexedDB 저장소

`src/db.ts`는 `idb` 래퍼로 DB `zuno-led`(DB 버전 2)를 연다.

| 스토어 | 키 | 인덱스 | 내용 |
| --- | --- | --- | --- |
| `meta` | `key` | | `schema`(데이터 스키마 버전), `settings`, 동기화 메타 등 |
| `projects` | `id` | | Project |
| `leds` | `id` | `projectId` | Led |
| `borders` | `id` | `projectId` | BorderSet (DB v2에서 추가) |
| `exports` | `id` | `createdAt` | ExportRecord(Blob 포함) |

**DB 버전**(오브젝트 스토어 구조)과 **데이터 스키마 버전**(`SCHEMA_VERSION`, 현재 6)은 별개다.

### 데이터 마이그레이션

`migrations[N]`은 스키마 N−1 → N 변환 함수다. `migrate(d, from)`이 `from+1`부터 `SCHEMA_VERSION`까지 차례로 적용한다.

- v2: 로고 원·링 옵션 기본 켜기, `logoTint` 기본값
- v3: 하단 바 → 코너 태그(`infoTag`)
- v4: `fitCircle` 옵션
- v5: 면 크기를 캐비닛 수(`cols`·`rows`) → 픽셀로 변환
- v6: 예전 기본 포인트 컬러 `#A855F7`을 `#5613C8`로 (직접 고른 색은 유지)

`loadAll()`은 `meta.schema` 버전이 낮으면 projects·leds·settings를 변환해 한 트랜잭션으로 다시 쓰고 버전을 올린다. `meta.schema`가 아예 없으면 `fresh: true`를 돌려준다. 앱 셸은 이때 프로젝트가 없으면 샘플(`createSample`: 면 3개짜리 "SAMPLE SHOW")을 만든다. 백업 가져오기(`importBackup`, `mergeBackup`)도 같은 `migrate`를 거친다. 마이그레이션은 projects·leds·settings에만 적용되고 borders에는 적용되지 않는다. 그래서 보더 필드는 선택 필드로만 늘려야 한다.

**스키마를 바꿀 때:** `SCHEMA_VERSION`을 올리고 `migrations`에 변환 함수를 추가한다(README에도 적힌 절차). 더 새 스키마로 만든 백업은 "앱을 업데이트하세요" 오류로 거부된다.

## 메모리 스토어 (`store.ts`)

- 전역 객체 `state` 하나와 구독자 집합을 쓴다. `set(patch)`/`emit()`이 구독자에게 알리고, 컴포넌트는 `useStore()`로 구독해 강제로 다시 렌더된다. 셀렉터나 불변성 비교는 없어서, 구독한 컴포넌트는 모든 변경에 다시 렌더된다.
- **변경 흐름:** `saveLed`/`saveProject`/`saveBorder`/`saveSettings`는 `updatedAt = Date.now()`를 찍고, `state`를 바꾸고, `emit()`한 뒤 `schedule(key, 쓰기)`에 넣는다. `schedule`은 같은 키의 쓰기를 덮어쓰며 **0.25초 디바운스** 뒤 `flush()`로 IndexedDB에 쓴다. `pagehide`나 문서가 숨겨질 때도 즉시 `flush()`한다.
- `updateLed(id, fn)`/`updateBorder(id, fn)`은 `structuredClone`한 사본을 고친 뒤 저장하는 불변 업데이트 헬퍼다.
- 생성(`createProject`, `addLed`, `addBorder`)은 디바운스 없이 바로 DB에 쓴다.
- 모든 로컬 변경은 `localChange` 구독자에게 알린다. 드라이브 자동 동기화와 클라우드 업로드가 이것을 구독한다([백업 · 동기화](../sync/backup-and-sync.md)).

## 삭제·복원·복제 규칙

- **휴지통 = 소프트 삭제:** `trash*`는 `deletedAt`을 찍는다(그러면서 `updatedAt`도 갱신되므로 동기화로 퍼진다). 조회 함수(`liveProjects`, `ledsOf`, `bordersOf`)는 삭제된 항목을 뺀다.
- **복원:** LED·보더를 복원하면 부모 프로젝트가 휴지통에 있을 경우 함께 복원한다.
- **영구 삭제(`purge*`):** DB에서 지운다. 프로젝트를 영구 삭제하면 그 LED·보더도 지운다.
- **공연 삭제:** 안의 LED·보더를 휴지통으로 보내고 공연 목록에서 뺀다.
- **복제:** 새 UUID를 주고, 면 id를 새로 만들며, 수동 위치·완료 표시(`doneAt`)·`deletedAt`은 지운다. 공연·프로젝트 복제는 안의 LED·보더를 함께 복제한다.
- `newLedInShow`: 공연에 LED가 있으면 마지막 LED를 복제해 캐비닛·면(=같은 해상도)을 이어받는다(면 id는 새로, 인풋 수동 위치는 새 id로 다시 매핑).

## 원격 변경 반영

`applyRemote(kind, item)`은 받은 항목의 `updatedAt`이 이 기기 것보다 **클 때만** `state`와 IndexedDB에 반영하고 `true`를 돌려준다. 같으면 무시한다. 이 경로는 `schedule`/`localChange`를 거치지 않으므로 받은 변경을 다시 올리지 않는다. `removeRemote`는 원격에서 문서가 지워졌을 때 로컬에서도 영구 삭제한다.

## 기타

- `requestPersist()`: 브라우저에 저장소 영구 보존을 요청한다(iOS의 저장소 정리 대비).
- `ask()`/`notice()`: 브라우저 `confirm` 대신 앱 안 모달을 쓴다(PWA·인앱 브라우저에서 막힐 수 있어서).
- `applyAccent()`: 포인트 컬러를 CSS 변수 `--accent`로 넣는다.
- 내보낸 파일 Blob은 `exports` 스토어에만 있고 백업·동기화에는 들어가지 않는다.
