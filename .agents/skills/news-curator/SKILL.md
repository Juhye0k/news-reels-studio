---
name: news-curator
description: >-
  Collects daily AI/Tech and Korean Politics news from RSS feeds and web research,
  deduplicates stories, filters clickbait, and outputs structured fact briefs ready
  for Reels/Shorts script skills. Use when the user asks to gather today's news,
  find Reel topics, or start the daily news pipeline.
---

# Daily News Curator Skill

매일 **AI/테크(`ai-tech`)**와 **정치(`politics`)** 2개 채널용 원재료 팩트 브리핑을 수집·정제하는 스킬입니다.

## 실행 절차

### 1단계: 자동 RSS 수집 실행
프로젝트 루트에서 수집 스크립트를 실행해 최신 기사 목록을 확보합니다.

```bash
npm run fetch
# 또는 특정 테마만:
npm run fetch:ai
npm run fetch:politics
```

수집 결과는 `data/briefs/YYYY-MM-DD/raw-<theme>.json`에 저장됩니다.
추가로 심층 맥락이나 공식 발표 원문이 필요하면 웹 검색을 병행해 최신 팩트를 보강합니다.

### 2단계: 소재 선별 기준 (각 테마 Top 3 선정)

**AI / 테크 (`ai-tech`) 선정 기준:**
1. **체감 변화:** 일반인·직장인·개발자가 바로 써보거나 체감할 수 있는 출시/업데이트/무료화/가격 변화
2. **시각·비교 가능성:** "기존 vs 신기능" 또는 수치(속도, 가격, 성능)로 3초 안에 설명 가능한 이슈
3. **제외 대상:** 단순 루머, 주가 등락만 다룬 단신, 홍보성 보도자료

**정치 (`politics`) 선정 기준:**
1. **생활 밀착 & 공론화:** 세금, 부동산, 연금, 노동, 복지, 주요 법안 통과/거부권, 핵심 국회 충돌 등 시청자 삶과 직결되거나 토론이 활발한 사안
2. **교차 검증 가능성 (필수):** 최소 **2개 이상 서로 다른 성향의 주류 언론** 또는 공식 기관(국회/정부/정당 공식 발표)에서 동일 사실이 확인되는 사안만 채택
3. **제외 대상:** 출처 불명 지라시, 확인되지 않은 의혹, 단일 매체 단독 추측성 기사, 인신공격성 가십

### 3단계: 정제 브리핑 파일 저장
선별된 Top 3 소재를 `data/briefs/YYYY-MM-DD/curated-<theme>.json`으로 저장합니다.

```json
{
  "theme": "ai-tech",
  "date": "2026-12-17",
  "candidates": [
    {
      "rank": 1,
      "slug": "short-kebab-slug",
      "title": "핵심 사건 한 줄 요약",
      "whyViral": "조회수가 나올 이유 (저장/공유 또는 토론 포인트)",
      "facts": [
        "확인된 핵심 팩트 1 (수치/날짜 포함)",
        "확인된 핵심 팩트 2"
      ],
      "perspectives": {
        "pro": "찬성/여당 또는 긍정 평가 측 핵심 논리 (정치 테마 필수)",
        "con": "반대/야당 또는 우려 측 핵심 논리 (정치 테마 필수)"
      },
      "sources": [
        { "outlet": "언론사명", "title": "기사 제목", "url": "https://..." }
      ]
    }
  ]
}
```

### 4단계: 검증 체크
- `politics` 후보 중 `sources`가 2개 미만인 항목은 반드시 제거하거나 추가 검색으로 교차 검증합니다.
- 모든 숫자와 날짜는 원문 기사와 일치하는지 재확인합니다.
- 사용자에게 Top 3 후보를 요약해 주거나, 바로 다음 스킬(`reels-ai-tech`, `reels-politics`)로 넘깁니다.
