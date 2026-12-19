---
name: reels-politics
description: >-
  Transforms cross-verified full-body Korean politics articles into deep,
  balanced 44-56 second 6-scene date-news Reels/Shorts storyboards combining
  original press visuals with Original Article Highlighter and Pro/Con VS Compare cards.
---

# 정치 당일 날짜 1분 뉴스 에디토리얼 스킬 (v8)

정치 채널은 **실제 보도 사진**과 **원문 기사 형광펜 하이라이트 · 찬반 VS 비교 카드 · 핵심 경위 스펙 보드**를 교차 배치해 44~56초 동안 공정하고 직관적으로 정리합니다.

## 절대 안전 규칙
1. **서로 다른 언론사 그룹 2곳 이상 교차 검증 필수** (동일 계열사 중복 불가)
2. **출처 귀속 화법 강제:** 모든 주장·비판에 주체 명시 (`~측은 주장했습니다`, `~측은 반박했습니다`)
3. **찬반 분량 균형:** `s3`(찬성·추진 측)와 `s4`(반대·우려 측) 각 2~3문장(60~85자) 동등 유지

## 권장 시각 모드 교차 배치
- `s1` (`hook`): `media` (원본 보도 대표 사진)
- `s2` (`fact`): `article-highlight` (원문 기사 경위·수치 형광펜 스윕)
- `s3` (`pro`): `spec-board` 또는 `media` (찬성·추진 측 핵심 논리 2~3개)
- `s4` (`con`): `compare-card` (추진 측 `compareLeft` VS 반대 측 `compareRight` 핵심 대립)
- `s5` (`outlook`): `article-highlight` 또는 `spec-board` (향후 일정·생활 파장)
- `s6` (`cta`): 좋아요 엔딩 카드

## 릴스·숏츠 본문 (`caption`) — 영상 안 봐도 이해되는 상세 브리핑 (550~900자)
- 첫 줄 훅(핵심 쟁점 질문 + `⚖️`) → 빈 줄 → 쉬운 구어체 도입(2~3문장) → 4단 체크박스 상세 정리(`☑️ 1. 무슨 일인가요?` / `☑️ 2. 찬성 · 추진 측 입장` / `☑️ 3. 반대 · 우려 측 입장` / `☑️ 4. 앞으로 어떻게 되나요?`, 각 항목 `-` 하위 불릿 2줄씩 구체 수치·날짜·발언·출처 귀속 포함) → `💬 여러분은 이번 사안 어떻게 보시나요?` → `출처:`(2곳+) + 핵심 해시태그 4~5개
