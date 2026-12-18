---
name: reels-renderer
description: >-
  Runs the full v2 broadcast assembly pipeline: multi-provider Korean female TTS
  (Typecast default -> Gemini TTS -> Edge-TTS), automated B-roll photo/video
  sourcing (Pexels / Wikimedia Commons), Scene 1 opening Kling LipSync via fal.ai,
  Remotion 9:16 cross-cut MP4 rendering, and semi-auto REVIEW.md generation.
---

# Reels/Shorts v2 방송국 교차편집 렌더링 스킬

스토리보드 JSON을 입력받아 **음성 생성 → 관련 사진/영상 수집 → 1번 씬 아나운서 립싱크 → Remotion 9:16 MP4 렌더링 → 검수 패키지**를 일괄 실행합니다.

## 실행 명령

### 1) 최초 1회: 아나운서 10초 베이스 루프 영상 생성 (`FAL_KEY` 설정 후)
```bash
npm run anchor:loop
```
* `anchor-chic-blue.jpg`, `anchor-chic-lavender.jpg`에서 자연스럽게 눈을 깜빡이고 호흡하는 10초 베이스 영상을 1회만 생성해 둡니다. 이후 매일 Kling LipSync가 편당 ~20원에 동작합니다.

### 2) Typecast 여성 아나운서 보이스 ID 조회 (`TYPECAST_API_KEY` 설정 후)
```bash
npm run voices:typecast
```

### 3) 영상 렌더링 일괄 실행
```bash
npm run render:reel -- data/storyboards/YYYY-MM-DD/<file>.json
```
* 선택 플래그: `--silent` (무음 테스트), `--still` (스틸 프리뷰), `--skip-media`, `--skip-lipsync`, `--frame=200` (특정 프레임 스틸 확인)
