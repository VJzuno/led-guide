---
type: subsystem
title: LED 가이드 레이아웃 계산
description: LED 한 개의 면 목록에서 ① 인풋 가이드(Resolume 컴포지션 좌표)와 ② 아웃풋 가이드(UHD/DCI/FHD/커스텀 출력 캔버스) 배치를 계산하는 layout.ts, 드래그·늘이기 편집이 이를 덮어쓰는 방식, 캐비닛 계산, 파일명·좌표 텍스트, 숫자 칸 수식 파서(calc.ts)를 설명한다.
tags: [layout, led, input-guide, output-guide, calc]
verified:
  - by: openwiki/0.9.0
    at: 2026-12-07T10:26:15.605Z
---

# LED 가이드 레이아웃 계산

## 역할

`src/layout.ts`는 순수 함수 모음이다. `Led` 하나를 받아 `Layout`(캔버스 `W×H`, 면 사각형 `FaceRect[]`, 갭 사각형, 사용률, 넘침 여부)을 돌려준다. 렌더러([렌더링 · 내보내기](rendering-and-export.md)), 미리보기, 좌표표, 공연 해상도 계산(`showSize`)이 모두 이 결과를 쓴다. 그래서 위치 규칙을 바꾸면 PNG·영상·보더 크기까지 함께 바뀐다.

앱의 작업 흐름은 "프로젝트 → LED → ① 인풋 가이드 → ② 아웃풋 가이드"다. 화면은 `src/ui/InputGuide.tsx`(`#/led/<id>`), `src/ui/OutputGuide.tsx`(`#/led/<id>/out`)이다.

## 기본 단위

- 면 크기는 **픽셀**이다(`Face.w/h`). `facePx`는 반올림하고 최소 1px로 맞춘다.
- 캐비닛 수 = 면 px ÷ 캐비닛 px(`cabCount`). 소수가 될 수 있다. 표시는 정수면 그대로, 아니면 소수 2자리(`fmtCab`).
- 실제 크기(m) = 캐비닛 수 × 캐비닛 mm ÷ 1000(`meters`). 총 캐비닛 수는 `totalCabinets`.

## ① 인풋 레이아웃 (`inputLayout`)

1. **자동 배치:** 면을 왼쪽→오른쪽으로 y=0에 한 줄로 놓는다. `gapBefore`가 켜진 면(첫 면 제외) 앞에는 `gapPx`만큼 띄운다.
2. **수동 위치:** `input.manual[faceId]`가 있으면 그 면은 그 위치를 쓴다(자동 배치보다 우선).
3. **갭 표시:** `gapBefore` 면과 바로 앞 면 사이에 실제로 빈 공간이 있고 세로로 겹칠 때만 갭 사각형을 만든다.
4. **캔버스:** `input.canvas.mode === 'custom'`이면 입력한 W×H(Resolume 컴포지션 크기처럼)를 쓰고, 아니면 면 배치의 bbox(`contentW×contentH`)다.
5. 캔버스를 벗어난 면(음수 좌표 포함)은 `overflow`로 표시한다. 화면은 경고와 빨간 표시를 띄운다.

`inX`는 인풋에서의 X 좌표다. 아웃풋 좌표표에 "IN X → OUT x,y"로 함께 보여 준다.

## ② 아웃풋 레이아웃 (`outputLayout`)

인풋 레이아웃의 면 순서·크기를 그대로 받아 출력 캔버스 안에 다시 놓는다.

- **캔버스 크기 (`outputSize`):** 프리셋 `UHD` 3840×2160, `DCI` 4096×2160, `FHD` 1920×1080, 또는 `CUSTOM`(customW×customH). 새 LED의 기본 프리셋은 설정의 `defaultPreset`이다.
- **흐름:**
  - `row-wrap`: 왼쪽 위부터 가로로 놓다가 폭을 넘으면 다음 줄로 간다(줄 높이 = 그 줄 최대 높이).
  - `column-wrap`: 위→아래로 쌓다가 높이를 넘으면 다음 열로 간다.
- **갭:** 기본은 갭을 지운다(`keepGap: false`). 유지하면 같은 줄·열 안에서만 `gapPx`를 넣는다. 줄이나 열의 첫 칸에는 넣지 않는다.
- **수동 위치:** `output.manual`이 있으면 그 면 위치가 우선한다.
- **늘이기:** `output.size`에 크기가 하나라도 있으면, 모든 면에 `src`(인풋 위치·원래 크기 사각형)를 붙이고 지정된 면은 그 크기로 바꾼다. 렌더러는 원래 크기로 그린 시트에서 `src` 영역을 잘라 늘려 넣는다. 그래서 원·로고도 함께 늘어난다.
- **정렬:** `align: 'center'`는 수동 위치와 늘이기가 **둘 다 없을 때만** 내용 bbox를 캔버스 가운데로 옮긴다.
- 캔버스 오른쪽·아래를 넘는 면은 `overflow`.

### FULL (`fullFit`)

"FULL (캔버스 꽉 채우기)"는 인풋 순서대로 한 줄 배치(갭 유지 설정 반영)를 만든 뒤, 그 bbox를 출력 캔버스에 가로·세로 따로 늘려 맞춘다. 결과를 `output.manual`과 `output.size`로 저장한다. 각 면의 끝 좌표를 반올림해서 크기를 구하므로 면 사이에 틈이나 겹침이 생기지 않는다. "원래 크기로"는 `output.size`만 지운다.

## 드래그 편집 (미리보기)

`src/ui/common.tsx`의 `GuidePreview`가 편집 모드에서 면 드래그를 처리한다.

- 처음 끌 때 **현재 배치 전체를 `manual`로 고정**한다. 그래야 한 면을 옮겨도 다른 면이 다시 흐르지 않는다. 이후 그 면의 `manual`만 바뀐다.
- 스냅(`snapPos`): 캔버스 가장자리·중앙과 다른 면의 가장자리에, 면의 왼쪽/오른쪽/가운데 끝이 임계값(화면 12px 상당) 안이면 붙는다.
- 아웃풋에서는 모서리·변 핸들로 크기를 늘일 수 있다(Shift = 비율 유지). 이 값은 `output.size`에 들어간다.
- 매 포인터 이동은 requestAnimationFrame으로 모아 `updateLed`한다. 그래서 디바운스 저장과 동기화를 그대로 탄다([데이터 모델](../data/model-and-persistence.md)).
- "수동 위치 지우고 자동 배치로"는 `manual`을 지운다. 면을 삭제하면 그 면의 인풋/아웃풋 `manual` 항목도 같이 지운다.

인풋맵 불러오기도 같은 필드(`faces`, `gapPx`, `input.manual`, `input.canvas`)를 채운다([인풋맵 불러오기](inputmap-import.md)).

## 파일명 · 좌표 텍스트

- PNG 파일명: `<번호>_<이름>_INPUT|OUTPUT_<W>x<H>.png`. `safeName`은 파일명에 못 쓰는 문자와 공백을 `_`로 바꾼다.
- `coordsText`: 면마다 X/Y/W/H와 After Effects용 중심 좌표(`AE cx,cy`)를 고정폭으로 늘어놓은 복사용 텍스트. 아웃풋은 `(IN X → OUT x,y)`를 덧붙인다.
- `MAX_CANVAS_PX = 16,777,216`: iOS Safari 캔버스 최대 픽셀 수. 렌더링·인풋맵 분석에서 상한으로 쓴다.

## 수식 입력 (`calc.ts`)

숫자 칸(`NumInput`)은 `230/2`, `128*8+100`, `(1920-100)/2`, `3x128` 같은 수식을 받는다.

- `evalExpr`는 `eval` 없이 만든 재귀 하강 파서다. `× ÷ x X − ＋ （ ）`와 쉼표 소수점을 정규화한 뒤 숫자, `+ - * /`, 괄호, 단항 부호만 허용한다. 수식이 아니거나 틀리면 `null`을 돌려준다.
- `NumInput`은 입력 중 문자열을 그대로 두고, 값이 유효하고(정수 칸은 반올림, `min` 이상) 바뀌었을 때만 `onChange`한다. 수식이면 옆에 `= 결과`를 보여 준다.
- 터치 기기에서는 `CalcBar`가 키보드 위(visualViewport 기준)에 `÷ × − + ( )` 버튼 줄을 띄운다.

## 확장 시 주의

- `Layout`을 쓰는 곳이 많다(렌더러, 공연 해상도, 보더 크기, 미리보기, 좌표표). 배치 규칙을 바꾸면 기존 LED의 출력 좌표가 조용히 바뀐다. 사용자에게 보이는 결과가 달라지는 변경이면 새 옵션 필드로 두는 편이 안전하다.
- `output.manual`은 타입 주석에 "향후 드래그 편집용"이라고 적혀 있지만, 이미 드래그·FULL이 쓰고 있다.
