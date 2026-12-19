<div align="center">

<img src="docs/assets/brand-logo.jpg" width="128" style="border-radius: 24px;" alt="News Reels Studio 8AM Logo" />

# 📺 8AM 데일리뉴스 — News Reels Studio

**노트북이 꺼져 있어도 매일 아침 08:00, 최신 뉴스를 교차 검증해 9:16 숏폼 영상 2편 + 4:5 매거진 카드뉴스 1편을 렌더링하고<br/>YouTube Shorts · Instagram Reels · Carousel에 자동 발행하는 Zero-Cost AI 미디어 파이프라인**

<br/>

[![Node.js](https://img.shields.io/badge/Node.js-20.x-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.6-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-18-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![Remotion](https://img.shields.io/badge/Remotion-4.0-0B84F3?style=for-the-badge&logo=remotion&logoColor=white)](https://www.remotion.dev/)
[![Gemini](https://img.shields.io/badge/Gemini_API-Flash_Lite-8E75B2?style=for-the-badge&logo=googlegemini&logoColor=white)](https://ai.google.dev/)
[![GitHub Actions](https://img.shields.io/badge/GitHub_Actions-Cloud_Cron-2088FF?style=for-the-badge&logo=githubactions&logoColor=white)](https://github.com/features/actions)

<br/>

**[🎬 라이브 YouTube Shorts (`@null대학교`)](https://www.youtube.com/watch?v=l1snRAF2BM0)** · **[📱 라이브 Instagram Reels (`@dailynews_suzi`)](https://www.instagram.com/reel/DhHf9NHp_J8/)** · **[🧭 인터랙티브 가이드](docs/workflow-guide.html)**

<br/>

[서비스 소개](#-서비스-소개) · [시연 화면 (GIF)](#-서비스-시연-화면) · [시스템 아키텍처](#-시스템--cicd-아키텍처) · [동작 흐름](#-파이프라인-동작-흐름) · [저작권·AI 윤리 설계](#-저작권--ai-윤리--플랫폼-정책-안전-설계) · [트러블슈팅](#-트러블슈팅--엔지니어링-의사결정) · [기술 스택](#-기술-스택) · [빠른 시작](#-빠른-시작)

</div>

---

## 💡 서비스 소개

### 왜 만들었나요?
기존 숏폼 뉴스 제작은 **① 매일 1~2시간 이상 걸리는 수동 편집**, **② 단일 언론사 편향 보도**, **③ AI 영상 생성 모델 특유의 한글 깨짐·이질감·높은 API 비용**이라는 한계가 있었습니다.

**News Reels Studio**는 AI 영상 생성기 대신 **React + TypeScript + Remotion 기반의 코드형 방송 편집기**를 구축해, 뉴스 수집부터 교차 검증·음성 합성·밀리초 자막 정렬·MP4 렌더링·SNS 예약 발행까지 **100% 무인 클라우드 자동화**를 **월 0원**으로 달성했습니다.

### 핵심 성과 & 지표
| 항목 | 구현 결과 |
| :--- | :--- |
| **완전 무인 클라우드 운영** | GitHub Actions(`ubuntu-latest`) 매일 `06:17 KST` 선제작 → `08:00` · `08:02` · `08:05 KST` 정각 자동 발행 |
| **멀티 포맷 동시 발행** | 매일 **9:16 숏폼 2편**(YT+IG) + **4:5 6장 데일리 브리핑 카드뉴스 1편**(1페이지 1뉴스 × 4건, IG) = **일 5건 자동 게시** |
| **클라우드 처리 속도** | 2편 풀 파이프라인(수집·크롤링·TTS·싱크·30fps 렌더링·R2 업로드) **총 4분 35초** |
| **품질 보증 하네스** | **8종 결정론적 품질 게이트** (언론사 2곳+ 교차검증, 38~58초 길이, 금지어, 본문 깊이, 1-shot Auto-Repair) |
| **운영 비용** | **월 0원** (Gemini 무료 티어 + Typecast 무료 크레딧 + GitHub Actions 무료 + Zernio 2계정 영구 무료) |

---

## 🎬 서비스 시연 화면

> 실제 파이프라인이 생성한 1080×1920(30fps) MP4에서 직접 추출한 시연 GIF입니다.

<div align="center">

| ① 보도사진 + 2줄 컴팩트 자막 + 형광펜 스윕 | ② 찬반 VS 비교 카드 & 교차 전환 | ③ 멀티 테마 확장 (IT·테크 공식 미디어) |
| :---: | :---: | :---: |
| <img src="docs/assets/demo-politics-reel.gif" width="240" alt="Politics Reel Demo" /> | <img src="docs/assets/demo-compare-card.gif" width="240" alt="Pro Con Compare Card Demo" /> | <img src="docs/assets/demo-ai-tech-reel.gif" width="240" alt="AI Tech Reel Demo" /> |
| 원본 보도사진 Ken Burns 줌 +<br/>`40px` 균형 2줄 자막(~3.2초 체류) +<br/>KBS 스타일 원문 형광펜 애니메이션 | 찬성·추진 측 vs 반대·우려 측<br/>균형 VS 비교 카드(`compare-card`)<br/>및 언론사 교차 검증 출처 표기 | IT/테크·일상 테마 확장 지원<br/>공식 블로그/X 시연 영상 추출 +<br/>스펙 보드(`spec-board`) 교차 배치 |

</div>

### 🗂️ 4:5 데일리 뉴스 브리핑 캐러셀 시연 (`8AM 데일리뉴스` · 날짜 표지 + 1페이지 1뉴스 × 4건 · TTS 0원)

<div align="center">

| 1/6 날짜 표지 & 당일 TOP 4 목차 | 2/6 `01` 핵심 뉴스 #1 (외교·안보) | 3/6 `02` 핵심 뉴스 #2 (국내 정치) |
| :---: | :---: | :---: |
| <img src="docs/assets/carousel-slide-1.jpg" width="240" alt="Daily Briefing Cover" /> | <img src="docs/assets/carousel-slide-2.jpg" width="240" alt="Daily Briefing Story 1" /> | <img src="docs/assets/carousel-slide-3.jpg" width="240" alt="Daily Briefing Story 2" /> |

</div>

<details>
<summary><b>📝 실제 자동 생성되는 ‘영상 안 봐도 이해되는’ 4단 상세 본문 예시 보기 (994자)</b></summary>

```text
한미정상회담서 트럼프 대통령이 900억 달러 무역적자를 거론하며 주한미군 철수 가능성을 시사하자,
이재명 대통령이 핵추진잠수함 협의 가속과 자체 국방력 강화를 강조했습니다. ⚖️

18일(현지시간) 미국 마라라고 리조트에서 열린 한미정상회담에서 양국 정상은 안보와 통상 현안을 두고
팽팽한 논의를 벌였습니다.

☑️ 1. 무슨 일인가요?
- 18일 미국 플로리다 마라라고 리조트에서 이재명 대통령과 도널드 트럼프 미국 대통령이 정상회담을 진행했습니다.
- 트럼프 대통령은 한국과의 무역적자가 900억 달러에 달한다며 주한미군 주둔 비용 문제를 정조준했습니다.

☑️ 2. 찬성 · 추진 측 입장 (이재명 대통령 측)
- 핵추진잠수함 및 원자력 분야의 실질적 진전을 위한 양국 협의 가속화를 당부했습니다.
- GDP 대비 3.5% 국방비 지출 목표 등을 통해 자체적인 국방력을 강화하겠다고 강조했습니다.

☑️ 3. 반대 · 우려 측 입장 (트럼프 미국 대통령 측)
- 미국이 군사적 지원을 제공하는 동안 한국이 900억 달러 규모의 무역흑자를 기록했다고 지적했습니다.
- 시정되지 않으면 주한미군 주둔에 영향을 줄 수 있다며 통상과 안보를 연계했습니다.

☑️ 4. 앞으로 어떻게 되나요?
- 양국은 조선 분야 협력과 북미 대화 추진 필요성에 공감대를 형성하며 후속 이행 작업을 가속화할 방침입니다.

💬 여러분은 이번 사안 어떻게 보시나요? 댓글로 의견 남겨주세요!

출처: 동아일보 · 연합뉴스
```

</details>

---

## 🏗 시스템 & CI/CD 아키텍처

> 코드로 정의한 React/SVG 아키텍처 다이어그램([ArchitectureDiagram.tsx](src/compositions/ArchitectureDiagram.tsx))을 Remotion으로 렌더링한 실제 시스템 구조도입니다.

<div align="center">
  <img src="docs/assets/architecture.png" width="100%" alt="8AM 데일리뉴스 System & CI/CD Cloud Architecture" />
</div>

---

## 🔄 파이프라인 동작 흐름

```mermaid
sequenceDiagram
  autonumber
  participant GH as GitHub Actions (06:17 KST)
  participant News as News Fetcher & Enricher
  participant AI as Gemini Curator + Harness
  participant Media as Typecast + Transcribe + Remotion
  participant Zernio as Zernio Cloud (R2 + Scheduler)
  participant SNS as YouTube Shorts & IG Reels

  GH->>News: 8개 피드 45건 수집 및 교차 보도 랭킹
  News->>News: 7일 이력 + 키워드 겹침 기사 물리 필터링
  News->>AI: 후보 35건 전달 (Pass 1 핵심 이슈 선정)
  AI->>News: 선정된 동일 사건 기사 2~3건 원문 & 원본 사진 크롤링
  AI->>AI: Pass 2 6씬 스토리보드 + 550~900자 본문 생성 + 8종 하네스 검수
  AI->>Media: 확정 스토리보드 전달
  Media->>Media: 씬별 MP3 음성 생성 → 0.03초 단어 싱크 → 40px 2줄 자막 정렬
  Media->>Media: Headless Chrome 30fps 렌더링 (Frame-0 썸네일 커버 포함)
  Media->>Zernio: MP4 R2 업로드 + 08:00 / 08:02 KST 예약 발행 요청
  GH->>GH: data/published-history.json 자동 커밋 (다음 날 중복 차단)
  Zernio->>SNS: 08:00 / 08:02 KST 정각 2편 동시 자동 공개
```

---

## ⚖️ 저작권 · AI 윤리 · 플랫폼 정책 안전 설계

자동화 뉴스 미디어 파이프라인을 실제로 클라우드 운영하면서 발생할 수 있는 **저작권 침해·선거법 리스크·플랫폼 수익화 제한·라이선스 이슈**를 사전에 식별하고, 코드 레벨에서 강제되는 안전장치(Guardrails)로 반영했습니다.

| 영역 | 잠재 리스크 | 코드 · 운영 레벨 해결 설계 |
| :--- | :--- | :--- |
| **1. 보도사진 저작권** | 언론사·통신사(연합뉴스·뉴시스 등)의 유료 보도사진 무단 전재 시 저작권 분쟁 위험 | **`COPYRIGHT_SAFE_MODE=true` 기본 적용** ([copyright-safe-media.mjs](scripts/copyright-safe-media.mjs), [enrich-article.mjs](scripts/enrich-article.mjs), [fetch-media.mjs](scripts/fetch-media.mjs)) — 상업 언론사 이미지 도메인을 자동 차단하고, **공공누리(`.go.kr`/`korea.kr`) · Wikimedia Commons(`CC0`/`CC-BY`) · Openverse(`CC`) · Remotion 코드 인포그래픽**만 허용 |
| **2. 기사 원문 저작권** | 기사 문장을 그대로 복제·낭독할 경우 2차 저작물 침해 소지 | **공정 이용 단문 인용 가드** ([curate-and-script.mjs](scripts/curate-and-script.mjs)) — `article-highlight` 인용구를 **70자 이내 1문장 + 출처 명시**로 제한하고, 모든 나레이션·캐러셀·캡션은 복수 기사 팩트를 기반으로 완전 재서술(Paraphrasing) |
| **3. AI 생성 고지 & 정치 중립성** | 유튜브/인스타의 AI 합성 미디어 고지 의무 및 정치 이슈 편향·공직선거법(AI 딥페이크/허위사실) 리스크 | **자동 고지 문구 삽입 & 다중 언론 교차 검증** — [render-reel.mjs](scripts/render-reel.mjs)와 [generate-carousel.mjs](scripts/generate-carousel.mjs)가 모든 캡션 하단에 `AI 요약·음성 활용 및 정치적 중립성 고지`를 자동 부착하며, 실존 정치인 AI 얼굴/음성 딥페이크를 일절 사용하지 않음. 선거기간에는 `YT_POLITICS_PRIVACY=unlisted` 또는 비정치 테마(`ai-tech`/`daily-life`) 전환 지원 |
| **4. TTS 상업 라이선스** | Typecast 무료 티어는 비상업적(Non-commercial) 용도 제한 | **프로바이더 교체 추상화** ([generate-tts.mjs](scripts/generate-tts.mjs)) — 포트폴리오·비영리 운영은 무료 티어로 유지하되, 채널 수익화·협찬 전환 시 `.env`의 `TTS_PROVIDER`만 변경해 Typecast 유료 API 또는 Gemini TTS로 무중단 전환 가능 |
| **5. 플랫폼 반복 콘텐츠 정책** | YouTube/Instagram의 대량 복제·저품질 AI 슬롭(Slop) 채널 수익화 제한 | **변형적 가치(Transformative Value) 구조화** — 단순 기사 낭독 대신 `① 2개+ 언론 교차 요약 → ② 찬반/쟁점 비교 카드 → ③ 시민 체감 영향 → ④ 4:5 매거진 캐러셀`의 독자 포맷으로 재구성 |
| **6. 크롤링 예의 & 보안 위생** | 과도한 스크래핑 부하 및 API 키·OAuth 토큰 유출 위험 | **1일 1회 저빈도 수집** (`06:17 KST` 선정 기사 2~3건만 조회) + GitHub Secrets 분리 관리 + `.env` 및 렌더링 산출물 `.gitignore` 영구 제외 |

---

## 🛠 트러블슈팅 & 엔지니어링 의사결정

실제 클라우드 운영과 SNS 발행 과정에서 마주친 문제와 해결 기록입니다.

<details>
<summary><b>1. 한국 언론사 CMS <code>&lt;article&gt;</code> 중첩 파싱 오류 → 원문 추출률 0%에서 100%로 복구</b></summary>

* **문제:** 기존 정규식(`<article>...</article>`)이 AI타임스 등 국내 언론사 CMS 상단의 `<article class="gl-logo-container">` 위젯에서 먼저 닫혀 본문 추출이 `0자`로 실패했습니다.
* **해결:** [enrich-article.mjs](scripts/enrich-article.mjs)에 태그 깊이를 추적하는 **균형 HTML 컨테이너 파서**를 구현하고 `article-view-content-div` 등 본문 후보 중 텍스트 밀도가 가장 높은 블록을 선별해 `0자 → 1,647자+` 원문과 원본 보도사진을 안정적으로 추출했습니다.

</details>

<details>
<summary><b>2. 자막 싱크 밀림 및 1초 깜빡임 피로도 → 0.03초 정렬 + 40px 균형 2줄 컴팩트 자막</b></summary>

* **문제:** 초기에는 LLM이 대사를 임의 요약해 음성과 자막이 어긋났고, 13자(3어절) 단위로 쪼개자 47초 동안 자막이 38회(약 1.1초마다) 바뀌며 `58px` 크기로 화면을 과도하게 차지했습니다.
* **해결:**
  * [align-subtitles.mjs](scripts/align-subtitles.mjs): 무료 `gemini-transcribe-1`의 단어별 타임스탬프를 실제 대본 철자에 1:1 매핑하고, **24~34자(5~7어절) 절·문장 단위**로 묶어 교체 횟수를 `38회 → 15회`(평균 `3.2초` 체류)로 안정화했습니다.
  * [SubtitleBox.tsx](src/components/SubtitleBox.tsx): `40px` 폰트 + 중앙 띄어쓰기 기준 **대칭 2줄 분할(`splitBalancedTwoLines`)** + 4프레임 잔잔한 페이드를 적용해 화면 높이 점유율을 **5.5% 미만**으로 줄였습니다.

</details>

<details>
<summary><b>3. 인스타·쇼츠 썸네일 검은 화면 & 상단 제목 잘림 → Frame-0 중앙 안전영역 커버 설계</b></summary>

* **문제:** 유튜브·인스타는 자동 썸네일로 `Frame 0`을 캡처하는데, ① 첫 씬 페이드인(`opacity: 0`) 때문에 검은 화면이 잡혔고 ② 상단 제목(`top: 138px`)이 인스타 프로필 그리드(`3:4` `y=240~1680`, `1:1` `y=420~1500`) 바깥으로 잘렸습니다.
* **해결:** [PoliticsReel.tsx](src/compositions/PoliticsReel.tsx)에서 첫 씬은 `Frame 0`부터 `opacity: 1`로 즉시 표시하고, `0.0~0.35초` 동안 **중앙 `1:1`/`3:4` 안전영역(`y=505~1245`)에 방송 썸네일 타이틀 커버**를 오버레이한 뒤 자연스럽게 본편으로 전환했습니다. 본편 제목도 `top: 255px`로 내려 어떤 비율로 크롭되어도 제목이 잘리지 않도록 보정했습니다.

</details>

<details>
<summary><b>4. GitHub Actions 2코어 Ubuntu CI 렌더링 크래시 & 무료 크론 큐 지연 대응</b></summary>

* **문제:** 로컬 8코어 기준으로 고정한 `Config.setConcurrency(4)`가 GitHub Actions 2코어 Ubuntu 러너에서 `concurrency is set higher than available CPU cores` 에러를 유발했고, UTC 22시대 피크 큐 지연으로 `07:20 KST` 크론이 `10:23 KST`에 늦게 시작되는 현상이 발생했습니다.
* **해결:**
  * [remotion.config.ts](remotion.config.ts): `os.availableParallelism()` 기반 `Math.min(4, Math.max(1, cpuCount))` 동적 감지 적용.
  * [daily-news-8am.yml](.github/workflows/daily-news-8am.yml): 크론을 비인기 시각인 **`06:17 KST` (`17 21 * * *`)**로 앞당겨 선제작 후 Zernio 예약 기능으로 `08:00` / `08:02 KST` 정각 발행을 보장했습니다.

</details>

<details>
<summary><b>5. 같은 날 2편 동일 사건 중복 선별 차단 & 7일 이력 클라우드 영속화</b></summary>

* **문제:** 프롬프트 텍스트 제외만으로는 같은 사안의 다른 언론사 기사(예: 한미정상회담 관련 연합뉴스·동아일보 기사)가 1편과 2편에 중복 선정되는 경우가 발생했습니다.
* **해결:** [curate-and-script.mjs](scripts/curate-and-script.mjs)에서 이미 사용한 URL과 **핵심 한국어 명사 토큰이 2개 이상 겹치는 기사를 Pass 1 전에 물리적으로 제거**하고, GitHub Actions가 매 실행 후 `data/published-history.json`을 자동 커밋해 7일간 클라우드 간 중복을 원천 차단했습니다.

</details>

<details>
<summary><b>6. AI 티 제거(De-AI) 방송국 디자인 & LLM 503 장애 대응</b></summary>

* **문제:** Windows/Ubuntu 서버에서 웹폰트 로딩 실패 시 기본 시스템 폰트로 폴백되거나, `gemini-3.5-flash-lite`의 일시적 HTTP 503 장애로 파이프라인이 중단될 위험이 있었습니다.
* **해결:** `GmarketSansBold.woff`와 `Pretendard` 4종을 `public/fonts/`에 로컬 번들링해 [src/fonts.ts](src/fonts.ts)의 `FontFace` + `delayRender`로 결정론적 로딩을 보장했고, `gemini-3.5-flash-lite → gemini-3.1-flash-lite → gemini-3.5-flash` 3단 자동 폴백 체인을 구현했습니다.

</details>

---

## 🧰 기술 스택

| 영역 | 기술 / 도구 | 선정 이유 |
| :--- | :--- | :--- |
| **Runtime & Language** | Node.js 20, TypeScript 5.6 | 순수 ESM 스크립트 파이프라인 + Remotion React 컴포넌트 타입 안정성 |
| **Video Engine** | Remotion 4, React 18, FFmpeg | 코드 기반 1080×1920 30fps 렌더링으로 한글 자막·형광펜·보도사진 픽셀 완벽 제어 |
| **AI & Audio** | Gemini (`3.5-flash-lite`, `transcribe-1`), Typecast (`ssfm-v31`) | 무료 티어 기반 2-Pass 대본 기획 + 0.03초 STT 단어 정렬 + 자연스러운 한국어 아나운서 TTS |
| **Data & Ingestion** | `fast-xml-parser`, Balanced HTML Parser, `music-metadata` | Google Trends KR 및 8대 언론사 RSS 수집, 원문 본문·보도사진 직접 추출 |
| **Publishing & CI/CD** | GitHub Actions (`ubuntu-latest`), Zernio REST API (Cloudflare R2) | 로컬 PC 전원 OFF 상태에서도 매일 `06:17 → 08:00/08:02 KST` 무인 예약 발행 |
| **Quality & Governance** | Antigravity Skills (`.agents/skills/`), Deterministic Harness | 프롬프트 규칙을 코드와 분리(Single Source of Truth)하고 8항목 자동 채점·보정 |

---

## 📂 디렉토리 구조

```text
news-reels-studio/
├── .github/workflows/
│   └── daily-news-8am.yml          # 매일 06:17 KST 클라우드 무인 제작 → 08:00/08:02 예약 발행
├── .agents/
│   ├── rules/just-1min-concept.md  # '오늘의 1분 뉴스' 불변 제작 규칙
│   └── skills/                     # Single Source of Truth (정치·IT·일상·스타일·큐레이터 스킬)
├── data/
│   ├── published-history.json      # 7일 중복 방지 발행 이력 (GitHub Actions 자동 커밋)
│   └── storyboards/sample-*.json   # Remotion 기본 컴포지션 샘플 Props
├── docs/
│   ├── assets/                     # README 시연 GIF 3종 & 브랜드 로고
│   └── workflow-guide.html         # 인터랙티브 아키텍처 설명서
├── public/fonts/                   # 로컬 번들 방송용 한글 폰트 (GmarketSans + Pretendard 4종)
├── scripts/
│   ├── fetch-news.mjs              # 8개 피드 수집 & 다수 언론 교차 보도(multiOutletCount) 랭킹
│   ├── copyright-safe-media.mjs    # 저작권 안전 도메인 필터 · Wikimedia/Openverse CC 수집 · AI 고지 삽입
│   ├── enrich-article.mjs          # 균형 HTML 파서 기반 원문 본문 & 저작권 안전 미디어 추출
│   ├── curate-and-script.mjs       # 2-Pass 대본·상세 본문 생성 + 공정 이용 70자 인용 가드 + 3단 폴백
│   ├── validate-harness.mjs        # 8종 결정론적 품질 검수 & 1-shot Auto-Repair 게이트
│   ├── generate-tts.mjs            # Typecast / Gemini / Edge 멀티 프로바이더 음성 합성
│   ├── align-subtitles.mjs         # gemini-transcribe-1 밀리초 단어 정렬 → 절 단위 2줄 자막 청킹
│   ├── fetch-media.mjs             # 저작권 안전 CC/공공누리 미디어 매칭 & 에디토리얼 카드 자동 승격
│   ├── generate-carousel.mjs       # 8AM 데일리뉴스 4:5 5장 매거진 카드뉴스 캐러셀 자동 생성 (TTS 0원)
│   ├── render-reel.mjs             # Remotion 렌더링 + AI 고지 포함 caption.txt / REVIEW.md 패키징
│   ├── upload-zernio.mjs           # R2 Presign 업로드 & 08:00/08:02/08:05 KST 영상+캐러셀 예약 발행
│   ├── recommend-topics.mjs        # 오늘의 화제 이슈 TOP 5 추천 & 선택 번호 즉시 제작
│   ├── publish-assist.mjs          # 1클릭 반자동 로컬 업로드 대시보드 (publish-today.html)
│   ├── check-readiness.mjs         # 환경변수·계정·스케줄러·디스크 1초 진단 (npm run doctor)
│   └── run-daily.mjs               # 전체 일일 파이프라인 오케스트레이터
└── src/
    ├── Root.tsx / fonts.ts / types.ts
    ├── compositions/               # PoliticsReel · AiTechReel · DailyLifeReel
    └── components/                 # SubtitleBox (40px 균형 2줄) · EditorialCard (형광펜/스펙/VS)
```

---

## 🚀 빠른 시작

### 1. 설치 및 환경 변수 설정
```bash
git clone https://github.com/Juhye0k/news-reels-studio.git
cd news-reels-studio
npm install
cp .env.example .env
```
`.env`에 발급받은 키를 입력합니다:
- **제작 키:** `GEMINI_API_KEY`, `TYPECAST_API_KEY`
- **자동 업로드 키:** `ZERNIO_API_KEY`, `ZERNIO_YT_ACCOUNT_ID`, `ZERNIO_IG_ACCOUNT_ID`

### 2. 주요 명령어
| 명령어 | 설명 |
| :--- | :--- |
| `npm run doctor` | 제작 키, YouTube/Instagram 연결 상태, 디스크 여유 공간 1초 진단 |
| `npm run topics` | 오늘 한국 언론 교차 보도 기준 **화제 정치 이슈 TOP 5** 추천 |
| `npm run make:topic -- 1 --upload` | 추천 목록 중 원하는 번호(예: `1번`) 즉시 제작 및 업로드 |
| `npm run daily:upload` | 정치 핵심 이슈 2편 자동 제작 + `08:00`/`08:02 KST` 예약 업로드 |
| `npm run publish:open` | 로컬 1클릭 업로드 대시보드(`output/publish-today.html`) 브라우저 실행 |
| `npm run studio` | Remotion Studio 웹 편집기에서 레이아웃·애니메이션 실시간 미리보기 |
| `npm run typecheck` | TypeScript 정적 타입 검증 |

---

<div align="center">
  <sub>Built with ❤️ by <b>Juhye0k</b> · Powered by Remotion 4, Gemini & GitHub Actions</sub>
</div>
