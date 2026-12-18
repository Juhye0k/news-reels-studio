# News Reels Studio (AI/Tech + Politics)

매일 **AI/테크**와 **정치** 2개 채널의 릴스/쇼츠(9:16, 1080×1920)를 **Antigravity Skills + Gemini 무료 티어(또는 Meta Muse) + Remotion**으로 0원부터 반자동 제작하는 스튜디오입니다.

## 빠른 시작 (3분 세팅)

### 1) 의존성 설치
```bash
npm install
```

### 2) 무료 Gemini API 키 설정 (0원)
1. [Google AI Studio](https://aistudio.google.com/apikey)에서 무료 API 키를 발급합니다.
2. `.env.example`을 `.env`로 복사한 뒤 `GEMINI_API_KEY`에 붙여넣습니다.
   ```powershell
   Copy-Item .env.example .env
   ```
   *(나중에 Meta Muse Ember/Spark 또는 OpenRouter로 바꾸고 싶다면 `.env`에서 `LLM_PROVIDER=muse`로 한 줄만 변경하면 됩니다.)*

### 3) 원클릭 일일 실행 (수집 → 선별/대본 → 무료 TTS → MP4 렌더링)
```bash
# AI/테크 + 정치 2편 한 번에 제작
npm run daily

# 한 계정만 제작
npm run daily:ai
npm run daily:politics
```

### 4) Remotion Studio로 템플릿 실시간 미리보기
```bash
npm run studio
```

### 5) 동작 과정 인터랙티브 가이드 보기
```powershell
Start-Process "docs/workflow-guide.html"
```

## 내 입맛에 맞게 수정하는 법 (Single Source of Truth)
`scripts/curate-and-script.mjs`가 `.agents/skills/`의 `SKILL.md`를 직접 읽어 프롬프트로 사용합니다.
- AI/테크 후킹·말투·금지어 수정 → `.agents/skills/reels-ai-tech/SKILL.md`
- 정치 중립·교차검증·질문 규칙 수정 → `.agents/skills/reels-politics/SKILL.md`
- 영상 디자인·색상·폰트 수정 → `src/compositions/AiTechReel.tsx`, `src/compositions/PoliticsReel.tsx`

## 출력물 (반자동 30초 검수 패키지)
렌더링이 끝나면 `output/<theme>/<date>/<slug>/` 아래에 다음 파일이 생성됩니다:
- `<slug>.mp4` — 1080×1920 30fps 최종 릴스/쇼츠 영상
- `caption.txt` — 인스타그램/유튜브 복붙용 캡션 + 해시태그
- `REVIEW.md` — 업로드 전 30초 검수 체크리스트 (정치 계정은 2개 이상 출처 교차 검증 강제)
