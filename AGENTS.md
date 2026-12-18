# News Reels Studio — Agent Harness Rules

이 워크스페이스는 **AI/테크**와 **정치** 2개 숏폼(릴스/쇼츠) 계정을 **`1분만` (`@JUST1MIN`)** 초압축 뉴스 컨셉으로 매일 반자동 제작하는 스튜디오입니다.

## 핵심 파이프라인 (Agent + Harness + Skills)

1. **수집 (`news-curator` 스킬)**
   - `npm run fetch`로 최신 RSS 뉴스를 수집합니다.
2. **본문 크롤링 & ‘1분만’ 대본 생성 (`just-1min-style` + `reels-ai-tech` / `reels-politics`)**
   - `curate-and-script.mjs`가 선정된 기사 원문 본문을 크롤링(`enrich-article.mjs`)한 뒤, **35~56초 · 5씬 · 구체적 사례 · 중간 브릿지 훅 · 칼컷 엔딩** 스토리보드를 작성합니다.
3. **자동 하네스 검증 게이트 (`validate-harness.mjs`)**
   - `npm run validate:harness -- <storyboard.json>`으로 60초 미만 하드 캡, 금지어, 3초 훅, 브릿지 훅, 자막 길이/하이라이트, 구체적 사례·B-roll 키워드, 정치 동일 계열사 중복 출처 차단을 자동 검증합니다.
4. **음성·자료화면·립싱크·렌더링 (`reels-renderer` 스킬)**
   - `npm run render:reel -- <storyboard.json>`으로 **Typecast 여성 아나운서 TTS(0.08초 점프컷, 1.08x) → 관련 사진/영상 B-roll → 1번 씬 Kling LipSync → Remotion 9:16 MP4 → `REVIEW.md`(하네스 점수 포함)**를 일괄 생성합니다.
5. **반자동 30초 검수 (필수)**
   - 완성된 MP4와 `REVIEW.md`를 사용자에게 전달해 최종 확인 후 업로드하도록 안내합니다.

## 디렉토리 구조

- `.agents/rules/just-1min-concept.md` — `1분만` 컨셉 상시 워크스페이스 규칙
- `.agents/skills/` — 5개 전문 스킬 (`news-curator`, `just-1min-style`, `reels-ai-tech`, `reels-politics`, `reels-renderer`)
- `scripts/` — 뉴스 수집, 원문 크롤링, 하네스 검증기, Typecast/Gemini TTS, B-roll 수집, Kling LipSync, Remotion 렌더러
- `src/` — Remotion 9:16 방송국 교차편집 템플릿 (`AiTechReel`, `PoliticsReel`, `AnchorLayer`, `MediaBrollLayer`, `SubtitleBox`)
