---
type: subsystem
title: 보더 (마스크) 편집기
description: 프로젝트 안 보더 묶음(BorderSet)의 데이터 구조, 보이기/가리기 창을 합쳐 페더 마스크를 만드는 엔진(border.ts), 공연 LED 해상도 따라가기, 편집기 화면과 PNG 내보내기 규칙을 설명한다.
tags: [border, mask, feather, canvas, editor]
verified:
  - by: openwiki/0.9.0
    at: 2026-12-07T10:26:15.605Z
---

# 보더 (마스크) 편집기

## 역할

보더는 LED 영상 위에 얹는 가장자리 마스크 PNG다. 원래 독립 도구 `public/tools/border-maker.html`이었지만, 지금은 프로젝트(행사) 안의 데이터(`BorderSet`)로 들어와 LED 가이드와 같은 공연(Show)에 묶인다. 구성은 세 부분이다.

- **데이터와 상태:** `BorderSet` · `BorderLayer` · `BorderWin` 타입(`src/types.ts`), 생성·수정·복제·휴지통 함수(`src/store.ts`). 저장 방식은 [데이터 모델 · 스토어](../data/model-and-persistence.md)와 같다.
- **마스크 엔진:** `src/border.ts`. DOM에 거의 기대지 않는 순수 계산이고, 결과는 `ImageData`나 캔버스다.
- **편집기 화면:** `src/ui/BorderEditor.tsx` (`#/border/<id>`).

## 데이터 구조

- `BorderSet`(보더 묶음) = 캔버스 크기 `W×H` 하나 + 레이어 여러 장. `projectId`, `showId`로 행사·공연에 속하고, `follow`(기본 켜짐)는 공연 LED 해상도를 따라갈지 정한다.
- `BorderLayer` 한 장 = 내보낼 보더 PNG 한 장. 페더 방향 `dir`(center/out/in), 곡선 `curve`(gauss/smooth/linear), `edgeOpen`, 출력 `mode`(overlay/matte), 색·불투명도·`invert`를 가진다.
- `BorderWin` 하나 = 레이어 안의 창. `t: 'hole'`은 영상이 보이는 창이고 `t: 'block'`은 그 영역만 가리는 창이다. 위치·크기, 테두리 두께 `b`, 페더 `f`, 모서리 반경 `r`, 볼록한 변 `cv`(좌우)·`ch`(상하)를 가진다.

## 마스크 엔진 (`border.ts`)

마스크 값 1은 영상이 보이는 곳, 0은 가리는 곳이다.

1. `buildMask`: 보이기 창이 하나도 없으면 전체 1에서 시작한다. 있으면 0에서 시작해 각 보이기 창을 `stamp`로 찍어 **최댓값(합집합)**을 취한다. 가리기 창들은 따로 마스크를 만든 뒤 `mask = min(mask, 1 - block)`으로 깎는다.
2. `stamp`: 창 하나를 라운드 사각형 SDF(볼록 변은 타원 호로 안쪽을 깎음)로 하드 마스크를 만들고, 페더 폭 `F`를 분리형 박스 블러 N패스(gauss 3 / smooth 2 / linear 1)로 부드럽게 한다. 계산은 창 주변 영역(페더 여유 포함)에서만 하고 결과를 max로 합친다.
   - `dir`: `in`이면 SDF를 `+F/2`, `out`이면 `−F/2` 옮겨 페더가 어느 쪽으로 번질지 정한다. 가리기 창은 부호가 반대다.
   - `edgeOpen`: 캔버스 가장자리(0.5px 이내)에 닿은 변은 바깥으로 아주 멀리 늘린다. 그래서 그 변에는 페더가 생기지 않는다.
   - 가리기 창에는 테두리 두께 `b`를 적용하지 않는다.
3. `layerImage`: 마스크를 RGBA로 바꾼다.
   - overlay: 가리는 영역(1−mask)에 레이어 색 × 불투명도로 알파를 준다.
   - matte: 흑백 불투명 이미지(흰색 = 보임, `invert`면 반대).
4. `renderMerged`: 보이는 레이어를 **목록 끝(아래)부터 처음(위)**으로 겹쳐 한 장으로 그린다.

모든 함수가 `scale`을 받는다. 편집 미리보기는 낮은 배율로 그리고, 내보내기는 `scale = 1`(원본 해상도)로 그린다.

## 공연 해상도 따라가기

공연 해상도 `showSize()`는 공연에 직접 지정한 `size`가 있으면 그것을 쓰고, 없으면 그 공연 첫 LED(기준 LED)의 인풋 레이아웃 크기를 쓴다. `syncShowBorders(pid)`는 `follow !== false`이고 크기가 다른 보더만 `W×H`를 공연 해상도로 바꾼다. 행사 화면(`ProjectView`)과 보더 편집기가 렌더될 때마다 이 함수를 불러, LED 구성이 바뀌면 보더 캔버스도 따라간다. 사용자가 "따라가는 중"을 끄면 `follow = false`로 고정되고, 다시 켜면 공연 해상도로 맞춘다.

`newBorderSet`은 공연 해상도(없으면 1920×1080)와 가운데 75% 크기 보이기 창 하나짜리 레이어(`newLayer`)로 시작한다.

## 이름 규칙

- 보더 기본 이름은 `defaultBorderName` = `<기준 이름>_Border`, 두 번째부터 `_Border 2`… 기준 이름(`borderBaseName`)은 공연 첫 LED 이름, 없으면 공연 이름(기본 이름 "공연 N"은 제외), 그다음 프로젝트 이름, 마지막으로 `ZUNO`다.
- 레이어 PNG: `<기준 이름>_<레이어 이름>[_matte].png`. 같은 이름이 겹치면 `_2`, `_3`을 붙인다.
- 합친 PNG: `<기준 이름>_<보더 이름>_MERGED.png`.
- 앱 부팅 때 예전 기본 이름(`보더 1`, `Border 1`, `프로젝트명_Border 2`)을 이 규칙으로 바꾼다([앱 셸](../architecture/app-shell.md)).

## 편집기 화면

- `BorderStage`는 캔버스를 화면 폭 × DPR(최대 2), 긴 변 최대 1400px 기준으로 그리고, 드래그 중에는 배율을 절반으로 줄여 반응성을 지킨다. requestAnimationFrame으로 한 번에 모아 그린다.
- "겹쳐 보기 / 선택 레이어만" 전환, 창 테두리 표시, 스냅을 켜고 끌 수 있다.
- **가이드 겹쳐보기:** 같은 공연 LED의 인풋 가이드를 그 자리에서 렌더해서([렌더링 · 내보내기](../guides/rendering-and-export.md)), 또는 아무 이미지 파일을 골라 반투명 오버레이로 깐다. 출력에는 들어가지 않는다.
- 저장: 레이어별 PNG는 `deliverMany`(아이폰 공유 시트 / PC ZIP), 합친 PNG는 `deliver`로 내보낸다. PNG 생성이 실패하면 "캔버스가 너무 큽니다" 토스트가 뜬다.

## 예전 Border Maker 이전

`main.tsx`의 `importOldBorderMaker()`는 처음 한 번만(`localStorage 'zuno.borderImported'`) 예전 도구 설정 `borderMaker.v3`를 읽는다. 창이 있으면 "이전 Border Maker" 프로젝트와 `follow: false`인 보더 묶음 하나로 옮긴다.

## 확장 시 주의

- 새 창 속성을 추가하면 `stamp`의 SDF 계산과 `BorderWin` 타입, 그리고 필요하면 예전 데이터 이전 코드를 함께 바꾼다. 선택 필드(`cv?`, `ch?`처럼)로 두면 스키마 마이그레이션 없이 예전 데이터와 호환된다.
- 블러는 페더 폭과 해상도에 비례해 무거워진다. 4K 이상 다층 보더는 미리보기 배율에 기대므로 편집 화면에서 `scale = 1` 렌더는 피한다.
