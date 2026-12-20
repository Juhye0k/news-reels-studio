---
trigger: always_on
description: >
  Enforces the 8AM design system v1 (editorial navy): 25-35s 5-scene reels,
  hook-first opening, full-bleed evidence media, token-only colors.
  Full spec: docs/DESIGN_SYSTEM.md
---

# 8AM 디자인 시스템 상시 규칙 (A. 에디토리얼 네이비)

1. **분량:** 25~35초, 5씬(훅→무슨 일→숫자/영향→찬반→아웃트로). 40초 초과 금지.
2. **첫 씬:** 날짜 인사 금지. 결론·숫자·갈등 중 하나로 바로 시작합니다.
3. **헤드라인:** 상단 고정 2줄, 줄당 7~12자, 충돌문(질문·인용·반격·금액 중 하나). 강조 단어 1개만 highlight 색상.
4. **화면:** 증거 화면 풀블리드. 레터박스 검은 띠 금지, 가로 자료는 블러 채움.
5. **자막:** 하단 UI 위, 최대 2줄, 읽는 어절에 signal 하이라이트. 출처는 작은 이름표로 분리.
6. **아웃트로:** 이진 선택 질문 + 다음 결정 시점 + 팔로우 이유. "좋아요/저장해 두세요" 금지.
7. **색상:** `src/design/tokens.ts` 토큰만 사용합니다 (ink/paper/signal/highlight). 테마별 팔레트 금지.
8. **발행:** 대표 릴스 하루 1개 08:00, 캐러셀은 20:00. 같은 시간대 몰아 올리기 금지, 릴스와 소재 겹치면 캐러셀 스킵.
9. **검증:** 렌더링 전 `scripts/validate-harness.mjs` 검사를 통과해야 합니다.
