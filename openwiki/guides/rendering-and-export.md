---
type: subsystem
title: 가이드 렌더링 · PNG/영상 내보내기
description: Canvas 2D 가이드 렌더러(render.ts)의 base/top 레이어 구조와 모션 타임라인, PNG 내보내기와 iOS 저장 경로, H.264 MP4(WebCodecs + mp4-muxer)와 ProRes 422 HQ(ffmpeg.wasm + 직접 조립한 MOV) 영상 인코딩, FrameSun 테스트 영상, ZIP 일괄 저장, '최근' 기록을 설명한다.
tags: [render, canvas, export, video, prores, webcodecs, ios]
verified:
  - by: openwiki/0.9.0
    at: 2026-12-07T10:26:15.605Z
---

# 가이드 렌더링 · PNG/영상 내보내기

## 흐름 한눈에

```
Led ──layoutFor(IN|OUT)──▶ Layout ──buildLayers──▶ Layers{base, top, geo}
                                                    │
               drawFrame(ctx, L, t, 'static'|'loop'|'build')
                 │                     │                       │
            PNG (t=0.9s 정지)     MP4 (WebCodecs)        ProRes MOV (ffmpeg.wasm)
                 └──── record() → IndexedDB exports + doneAt ──┘
                                   └── deliver()/deliverMany() → 공유 시트 / 다운로드 / ZIP / iOS 폴백
```

레이아웃 계산은 [레이아웃 계산](layout-engine.md)을 본다. 모든 렌더링은 브라우저 메인 스레드의 Canvas 2D에서 하고, 원본 해상도로 그린다.

## 렌더러 (`src/render.ts`)

- **색:** 파일 맨 위 `GUIDE_COLORS` 하나만 바꾸면 PNG·영상 색이 함께 바뀐다. 픽셀맵(캐비닛 체커)·그리드·캐비닛 번호는 설정의 **포인트 컬러**(기본 `#5613C8`)를 블랙/화이트와 섞어 만든다. 갭 배경은 `#0B0912`다. 인풋맵 감지기가 이 색을 빈 곳으로 인식한다([인풋맵 불러오기](inputmap-import.md)).
- **모션 상수:** `MOTION` = 30fps, 동시 링 3개, PNG 정지 프레임 시점 0.9초.
- **로고:** LED에 첨부한 로고(dataURL)가 없으면 기본 ZUNO 로고를 쓴다. 설정 `logoTint`(white/accent)로 색을 입힌 캔버스를 캐시한다.
- **`buildLayers`:** 정적인 부분을 미리 두 장의 캔버스로 굽는다.
  - `base`: 픽셀맵, 갭, 캔버스 외곽선
  - `top`: 면 테두리, 브래킷, 라벨, 헤더 바
  - `geo`: 면마다 로고 원 중심·반지름. 원 크기는 모든 면이 같다(가장 작은 면 기준, `logoScale` 배율).
  - 아웃풋 늘이기(`FaceRect.src`)가 있으면 `buildStretched`가 대신 처리한다. 먼저 인풋 배치·원래 크기로 "시트"를 그린다(늘였을 때 흐려지지 않게 최대 2배, 1600만 픽셀 이내). 그다음 각 면 영역을 늘려 붙인다. 원·로고·링은 시트에 이미 정지 상태로 그려지므로, 늘인 아웃풋 영상에서는 링이 움직이지 않는다.
- **`drawFrame(ctx, L, t, mode)`:**
  - `static`: base → 핏 원 → 로고 원 → top → 코너 태그
  - `loop`: static과 같되 링이 `motion.loop` 주기로 퍼진다.
  - `build`: `buildTimeline` 순서를 따른다. ① sweep 동안 캐비닛이 왼쪽 아래부터 가로로 쌓이고, ② fade 동안 테두리·로고·라벨·태그가 함께 페이드인하며, ③ hold 동안 링이 유지된다. 길이는 0.1초 단위로 올림한다. 시간 값은 LED의 `motion`(기본 sweep 2.4 / fade 1.2 / hold 3 / loop 4초)에서 온다.
- `drawGuide`: PNG·정지 미리보기용으로 scale 1 레이어를 만들어 `t = 0.9s` static 프레임을 그린다.
- 폰트: `loadGuideFonts`(부팅 때)와 `ensureFontsFor`(LED의 이름·헤더·면 이름 글자에 맞춘 Pretendard/ZunoTitle 서브셋 미리 로드). 그래서 첫 렌더에서 한글이 대체 폰트로 찍히지 않는다.

## PNG 내보내기 (`src/export.ts`)

- `renderToCanvas`는 `W×H > MAX_CANVAS_PX`(약 16.7MP, iOS 한도)면 "이미지가 너무 큽니다" 오류를 던진다.
- `exportPng`: 렌더 → PNG Blob → `record()` → `deliver()`.
- `record()`는 `ExportRecord`(Blob 포함)를 IndexedDB `exports`에 넣고, LED의 `input.doneAt`/`output.doneAt`을 찍어 완료 표시를 남긴 뒤 '최근' 목록을 새로 고친다.
- `exportPngMany`: 여러 LED × IN/OUT을 차례로 렌더·기록한 뒤 `deliverMany`로 한 번에 저장한다(행사 화면의 "여러 개 선택").

## 파일 전달 (`deliver` / `deliverMany`)

- **iOS:** `navigator.share({ files })` 공유 시트를 연다. 사용자가 취소하면(`AbortError`) 조용히 끝낸다. 공유가 실패하면(사용자 제스처 만료 등) `saveFallback` 오버레이로 넘어간다. 이미지는 길게 눌러 "사진에 저장"하고, 영상은 '최근'에서 다시 공유하도록 안내한다.
- **PC:** `<a download>`로 내려받고 토스트를 띄운다.
- **여러 파일:** iOS는 공유 시트에 한꺼번에 넣고, PC(또는 공유 불가)는 `makeZip`으로 `ZUNO_<n>files_<날짜시각>.zip` 하나를 만든다. `src/zip.ts`는 외부 라이브러리 없이 무압축(stored) ZIP을 만들고 CRC32를 계산하며, 같은 이름이면 `_2`를 붙인다.

## 영상 내보내기

`exportVideo(l, kind, variant, onProgress, format)`. `variant`는 `LOOP`(링이 계속 퍼짐) 또는 `BUILD`(빌드업)이고, `format` 기본값은 `prores`다.

### ProRes 422 HQ (`src/prores.ts`)

- 인코더는 `public/tools/vendor/ffmpeg/`의 ffmpeg.wasm이다(DJ 인스타 도구와 같은 파일). 서비스 워커 프리캐시에서 빠져 있어서 **처음 쓸 때 온라인으로 약 30MB를 받는다**([앱 셸](../architecture/app-shell.md)).
- 30프레임 단위로 PNG를 그려 wasm 파일 시스템에 쓰고, `prores_ks`(profile 3 = HQ, `yuv422p10le`)로 **프레임 패킷만** 뽑아낸다. MOV 컨테이너(ftyp/mdat/moov, co64, 프레임마다 키프레임, NTSC fps는 `60000/1001` 같은 분수)는 JS에서 직접 조립한다. wasm 메모리(약 2GB)에 결과 전체를 담지 않으므로 큰 해상도와 긴 영상도 된다.
- 해상도 제한이 없어서 원본 크기 그대로 만든다(홀수면 1px 패딩).
- 실패하면 ffmpeg 인스턴스를 종료하고 다음 호출 때 새로 띄운다.
- 파일명: `<PNG 이름에서 .png를 뺀 것>_<LOOP|BUILD>_ProRes.mov`.

### H.264 MP4 (`src/video.ts`)

- 실시간 녹화가 아니라 **프레임마다 오프라인으로 그려** `VideoEncoder`(WebCodecs)에 넣고 `mp4-muxer`로 MP4를 만든다. 그래서 4K에서도 프레임이 빠지지 않는다. 1초마다 키프레임을 넣고, 인코더 큐가 4를 넘으면 기다린다.
- 비트레이트는 `w·h·fps·0.12`를 6–60Mbps로 자른 값이다. AVC 코덱 문자열 여러 개 × 하드웨어 선호/무관 조합을 `isConfigSupported`로 차례로 시험한다.
- `encodeCandidates`: 원본 → 4096×4096 → 4096×2304 넓이 한도 → 3840×2160 → … → 1280×720 순으로 비율을 지킨 후보 크기를 만든다. `exportVideo`는 큰 후보부터 **실제로 인코딩해 보고** 실패하면 다음 크기로 넘어간다. 줄였을 때는 토스트로 알리고 "원본 크기는 ProRes로"라고 안내한다.
- WebCodecs가 없으면 `MediaRecorder` + `canvas.captureStream`으로 실시간 녹화한다(mp4 또는 webm).
- 300MB 이상인 영상은 '최근' 기록(IndexedDB)을 건너뛰고 파일만 전달한다.

### FrameSun (`src/framesun.ts`)

프레임 딜레이 테스트 영상이다. 그리는 코드는 도구 페이지와 같은 `public/tools/framesun.js`를 런타임 `import()`로 불러 쓴다. LED 캔버스 전체에 하나를 그리거나(`canvas`), 면마다 하나씩 그린다(`faces`). fps는 60/59.94/50/30/25/24 중에서 고른다. 패턴이 1초마다 반복되므로 정수 초로 만들면 끊김 없이 루프된다. ProRes는 원본 크기, MP4는 위와 같은 후보 크기 축소 규칙을 따른다. 파일명은 `<공연명>_<fps>fps_<초>s[_ProRes].mov|mp4`이고, 공연 이름이 기본값 "공연 N"이면 프로젝트 이름을 쓴다. FrameSun은 '최근' 기록을 남기지 않는다.

## '최근' 화면 (`src/ui/Recent.tsx`, `#/recent`)

`state.exportsMeta`(Blob을 뺀 메타, 최신순)를 IN/OUT으로 걸러 보여 준다. 썸네일·다시 저장·삭제는 그때그때 `getExport`로 Blob을 꺼낸다. 여러 개를 골라 `deliverMany`로 묶어 저장하거나 지울 수 있다. 내보낸 파일은 기기 IndexedDB에만 있고 백업·동기화 대상이 아니다.

## 주의

- iOS Safari에서 공유 시트는 사용자 제스처 안에서만 열린다. 렌더나 인코딩이 길어 제스처가 만료되면 폴백 경로로 간다. 이것은 정상 동작이다.
- 렌더링과 인코딩은 메인 스레드에서 돌고 `setTimeout(0)`으로 틈틈이 양보한다. 무거운 단계를 더할 때도 같은 방식으로 진행률 콜백과 양보를 넣는다.
