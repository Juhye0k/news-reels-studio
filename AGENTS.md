# News Reels Studio — Agent Harness Rules

이 워크스페이스는 **8AM (`@8am_newsletter`)** — 매일 아침 8시, 내 돈·일상 바뀌는 정치·경제 뉴스만 30초로 정리하는 숏폼(릴스/쇼츠) 스튜디오입니다. 디자인 규칙은 `docs/DESIGN_SYSTEM.md`, 토큰은 `src/design/tokens.ts`가 단일 출처입니다.

## 핵심 파이프라인 (Agent + Harness + Skills)

1. **수집 (`news-curator` 스킬)**
   - `npm run fetch`로 최신 RSS 뉴스를 수집합니다.
2. **본문 크롤링 & 8AM 대본 생성**
   - `curate-and-script.mjs`가 선정된 기사 원문 본문을 크롤링(`enrich-article.mjs`)한 뒤, **25~35초 · 5씬(훅→무슨 일→숫자/영향→찬반→아웃트로)** 스토리보드를 작성합니다. 첫 씬은 날짜 인사 없이 결론·숫자·갈등으로 시작하고, 마지막 씬은 이진 선택 질문 + 다음 결정 시점으로 마무리합니다.
3. **자동 하네스 검증 게이트 (`validate-harness.mjs`)**
   - `npm run validate:harness -- <storyboard.json>`으로 40초 하드 캡, 날짜 인사·좋아요/저장 구걸 금지어, 훅 신호, 헤드라인 길이, 자막 하이라이트, 정치 동일 계열사 중복 출처 차단을 자동 검증합니다.
4. **음성·자료화면·립싱크·렌더링 (`reels-renderer` 스킬)**
   - `npm run render:reel -- <storyboard.json>`으로 **Typecast 여성 아나운서 TTS(0.08초 점프컷, 1.08x) → 관련 사진/영상 B-roll → 1번 씬 Kling LipSync → Remotion 9:16 MP4 → `REVIEW.md`(하네스 점수 포함)**를 일괄 생성합니다.
5. **반자동 30초 검수 (필수)**
   - 완성된 MP4와 `REVIEW.md`를 사용자에게 전달해 최종 확인 후 업로드하도록 안내합니다.

## 디렉토리 구조

- `docs/DESIGN_SYSTEM.md` — 8AM 디자인 시스템 v1 (A. 에디토리얼 네이비)
- `.agents/skills/` — 5개 전문 스킬 (`news-curator`, `just-1min-style`, `reels-ai-tech`, `reels-politics`, `reels-renderer`)
- `scripts/` — 뉴스 수집, 원문 크롤링, 하네스 검증기, Typecast/Gemini TTS, B-roll 수집, Kling LipSync, Remotion 렌더러
- `src/` — Remotion 템플릿 (`PoliticsReel`, `PoliticsCarousel`, `SubtitleBox`, `EditorialCard`), `src/design/tokens.ts` 디자인 토큰
