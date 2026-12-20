// 8AM 디자인 하네스 v2 토큰 — 트립고잉(@_tripgoing) 레퍼런스. 규칙은 docs/DESIGN_HARNESS.md.
// 흑백 타이포로 통일하고 강조색은 빨강 태그 1개로 제한한다. 이 파일 밖에서 색을 직접 쓰지 않는다.

export const color = {
  ink: "#0A0A0A",
  paper: "#FFFFFF",
  signal: "#E60012", // 속보 태그 전용
  highlight: "#FFFFFF", // 색 하이라이트 금지 — 강조는 검정/흰색 반전
  white: "#FFFFFF",
  muted: "rgba(255,255,255,0.8)",
  subtitleBg: "#000000",
} as const;

export const font = {
  headline: "GmarketSans",
  body: "Pretendard",
} as const;

// 릴스 1080x1920 — 제목 블록은 하단, 그리드에서 캐러셀과 같은 띠로 읽혀야 한다
export const reel = {
  width: 1080,
  height: 1920,
  marginX: 60, // 화면 너비의 약 5.5%
  safeTop: 120,
  safeBottom: 360,
  safeRight: 140,
  logoSize: 40,
  chipSize: 28,
  headlineSize: 88, // 화면 너비의 7~9%, 2줄, 줄당 7~12자
  headlineLineHeight: 1.2,
  headlineTopRatio: 0.14,
  subtitleSize: 54,
  subtitleBottomRatio: 0.18,
  metaSize: 26,
  progressHeight: 5,
  radius: 0, // 각진 바, 둥근 모서리 금지
} as const;

// 캐러셀 1080x1350
export const carousel = {
  width: 1080,
  height: 1350,
  marginX: 60,
  logoSize: 44,
  coverTitleSize: 84,
  bodyTitleSize: 52,
  bodySize: 36,
  metaSize: 24,
  radius: 0,
} as const;

export const contentRules = {
  durationSec: { min: 25, max: 35, hardMax: 40 },
  scenes: 5,
  headlineMaxCharsPerLine: 12,
  headlineMaxLines: 2,
  maxHighlightWords: 1,
  subtitleMaxCharsPerLine: 16,
  subtitleMaxLines: 2,
} as const;
