#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import {
  getTodayStr,
  loadDotEnv,
  loadRecentPublishedHistory,
  recordPublishedHistory,
} from "./curate-and-script.mjs";
import { enrichArticles } from "./enrich-article.mjs";
import {
  appendAiDisclosure,
  isCopyrightSafeMode,
  searchCopyrightSafePhotos,
} from "./copyright-safe-media.mjs";

function extractJsonObject(text) {
  const cleaned = String(text || "")
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end === -1) {
    throw new Error(`Invalid JSON from LLM: ${cleaned.slice(0, 220)}`);
  }
  return JSON.parse(cleaned.slice(start, end + 1));
}

function extractTokens(text = "") {
  const stop = new Set([
    "오늘", "내일", "어제", "뉴스", "정치", "국회", "정부", "대통령", "기자", "발표",
    "추진", "논의", "입장", "주장", "관련", "속보", "단독", "종합", "대한", "위해",
  ]);
  return Array.from(
    new Set(
      String(text)
        .replace(/[^\uAC00-\uD7A3a-zA-Z0-9\s]/g, " ")
        .split(/\s+/)
        .map((w) => w.trim().toLowerCase())
        .filter((w) => w.length >= 2 && !stop.has(w))
    )
  );
}

async function callGeminiJson(systemPrompt, userPrompt) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("GEMINI_API_KEY is not set in .env");
  const primary = process.env.LLM_MODEL || "gemini-3.5-flash-lite";
  const models =
    primary === "gemini-3.5-flash-lite"
      ? ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-3.5-flash"]
      : [primary];

  let lastErr;
  for (const model of models) {
    for (let attempt = 1; attempt <= 3; attempt++) {
      const res = await fetch("https://generativelanguage.googleapis.com/v1beta/openai/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          temperature: 0.35,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
          ],
        }),
      });
      if (res.status === 429 || res.status >= 500) {
        lastErr = new Error(`HTTP ${res.status}`);
        if (attempt < 3) {
          await new Promise((r) => setTimeout(r, attempt * 3500));
          continue;
        }
        break;
      }
      if (!res.ok) {
        throw new Error(`Gemini HTTP ${res.status}: ${(await res.text()).slice(0, 260)}`);
      }
      const data = await res.json();
      const content = data?.choices?.[0]?.message?.content;
      if (content) return extractJsonObject(content);
    }
  }
  throw lastErr || new Error("Gemini call failed");
}

async function downloadImageToPublic(url, outAbsPath) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        Accept: "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
      },
    });
    if (!res.ok) return null;
    const ct = (res.headers.get("content-type") || "").toLowerCase();
    if (!ct.includes("image/")) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 12000) return null;
    const ext = ct.includes("png") ? ".png" : ct.includes("webp") ? ".webp" : ".jpg";
    const finalPath = outAbsPath.replace(/\.[^.]+$/, "") + ext;
    fs.mkdirSync(path.dirname(finalPath), { recursive: true });
    fs.writeFileSync(finalPath, buf);
    return finalPath;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function generatePoliticsCarousel(options = {}) {
  loadDotEnv();
  const {
    dateStr = getTodayStr(),
    excludeTopics = [],
    excludeUrls = [],
    skipFetch = false,
    dryRun = false,
  } = options;

  const rawPath = path.resolve(process.cwd(), "data", "briefs", dateStr, "raw-politics.json");
  if (!skipFetch && !fs.existsSync(rawPath)) {
    const fetchRes = spawnSync(process.execPath, ["scripts/fetch-news.mjs", "--theme", "politics"], {
      stdio: "inherit",
    });
    if (fetchRes.status !== 0) throw new Error("fetch-news.mjs failed");
  }
  if (!fs.existsSync(rawPath)) {
    throw new Error(`Raw news file not found: ${rawPath}`);
  }

  const rawNews = JSON.parse(fs.readFileSync(rawPath, "utf8").replace(/^\uFEFF/, ""));
  const allArticles = rawNews.items || [];
  const recentHistory = loadRecentPublishedHistory(7).map((h) => h.headline || h.topic).filter(Boolean);
  const mergedExcludes = Array.from(new Set([...recentHistory, ...excludeTopics]));
  const excludeUrlSet = new Set(excludeUrls.filter(Boolean));
  const excludeTokenSets = mergedExcludes.map((t) => new Set(extractTokens(t)));

  const filtered = allArticles.filter((a) => {
    if (excludeUrlSet.has(a.url)) return false;
    const artTokens = extractTokens(a.title);
    for (const exSet of excludeTokenSets) {
      let overlap = 0;
      for (const tok of artTokens) {
        if (exSet.has(tok)) overlap++;
      }
      if (overlap >= 2) return false;
    }
    return true;
  });

  const articles = (filtered.length >= 4 ? filtered : allArticles).slice(0, 35);
  console.log(`\n[CAROUSEL] Selecting top political card-news issue from ${articles.length} articles...`);

  if (dryRun) {
    console.log(`[CAROUSEL DRY-RUN] Would generate 5-slide 4:5 (1080x1350) carousel deck.`);
    return { dryRun: true };
  }

  const compact = articles.map((a, idx) => ({
    idx: idx + 1,
    title: a.title,
    source: a.source,
    directFullArticle: !/news\.google\.com/i.test(a.url || ""),
    multiOutletCount: a.multiOutletCount || 1,
    isTrending: Boolean(a.isTrending),
    summary: a.summary,
  }));

  const pass1 = await callGeminiJson(
    "당신은 인스타그램 4:5 정치 카드뉴스(캐러셀) 수석 에디터입니다. 순수 JSON만 반환하세요.",
    `오늘 날짜: ${dateStr}
아래 기사에서 인스타그램 카드뉴스(5장 슬라이드)로 저장·공유가 가장 많이 될 **전국구 핵심 정치·경제·안보 이슈 1개**를 고르세요.
규칙:
1) directFullArticle: true & 서로 다른 언론사 그룹 2곳 이상 보도 사안 최우선!
2) 지자체 단순 행사, 특정 대학 내부 행사, 단순 논평 제외.
3) 이미 다룬 주제 제외: ${mergedExcludes.join(" / ") || "없음"}

JSON 형식:
{
  "selectedTopic": "핵심 주제",
  "articleIndices": [1, 3],
  "safeMediaQueries": ["English Wikimedia Commons query 1 (e.g. National Assembly of South Korea)", "English query 2 (e.g. South Korea diplomacy Seoul)"]
}

기사 목록:
${JSON.stringify(compact, null, 2)}`
  );

  const pickedIndices = Array.isArray(pass1.articleIndices)
    ? pass1.articleIndices.filter((n) => Number.isInteger(n) && n >= 1 && n <= articles.length)
    : [1];
  const pickedArticles = (pickedIndices.length > 0 ? pickedIndices : [1]).slice(0, 3).map((n) => articles[n - 1]);

  console.log(`  [CAROUSEL:ENRICH] Fetching full bodies & press photos for ${pickedArticles.length} articles...`);
  const { articles: enriched, sourceMedia } = await enrichArticles(
    pickedArticles,
    pass1.selectedTopic || pickedArticles[0]?.title || ""
  );

  const deckJson = await callGeminiJson(
    "당신은 인스타그램에서 10만+ 팔로워를 모은 한국 시사·매거진 에디터(_tripgoing · ho.ongs_ 스타일)입니다. AI가 쓴 것 같은 딱딱한 보도자료·추상어 문체를 철저히 배격하고, 친구에게 쉽고 정확하게 설명해 주는 자연스러운 사람 문체로 순수 JSON 객체 1개만 반환하세요.",
    `오늘 날짜: ${dateStr}
선정 주제: ${pass1.selectedTopic || ""}

참고 기사 원문 (사실·인물명·날짜·수치는 반드시 아래 원문에서만 가져오세요):
${enriched
  .map(
    (a, i) =>
      `[${i + 1}] (${a.source}) ${a.title}\n${(a.fullBody || a.summary || "").slice(0, 1800)}`
  )
  .join("\n\n")}

🚨 **AI 티 제거 & 중복 금지 필수 규칙 (반드시 준수!)**:
1. **같은 내용 반복 절대 금지**: 2~4번 슬라이드에 별도 줄글 요약은 없습니다. 대신 각 번호 항목(\`headline\` + \`detail\`) 자체를 처음 보는 사람도 단번에 이해할 수 있게 **구체적인 인물명·직책·날짜·수치**로 친절하게 풀어 쓰세요!
2. **AI 상투어·딱딱한 뉴스체 절대 금지**:
   - ❌ 금지 표현: "핵심 정치 이슈", "팽팽한 공방전", "정국 경색", "새로운 뇌관", "후폭풍 수습", "본격화 전망", "갈등 고조", "파장이 예상", "귀추가 주목", "~지적했습니다", "~전망입니다", "~입장을 보이고 있습니다", "일방통행식 불통"
   - ✅ 사람 에디터 문체: \`~했어요\`, \`~했는데요\`, \`~라는 얘기예요\`, \`~걸려 있어요\`, \`~될 수 있어요\`처럼 자연스럽고 또렷한 구어·해요체로 작성하세요!
3. **BAD vs GOOD 예시 (반드시 GOOD 수준으로 작성!):**
   - ❌ BAD (AI 티·추상적): \`headline: "여야 정국 대치 본격화 전망"\`, \`detail: "대통령 귀국 이후 여야 간 대치 전선이 더욱 가파르게 얼어붙으며 험로가 예상됩니다."\`
   - ✅ GOOD (구체적·사람 문체): \`headline: "귀국 직후 국회 상임위 충돌 예고"\`, \`detail: "국민의힘은 강금실·홍익표 임명 철회를 요구하며 다음 주 열릴 국회 상임위 일정 보이콧까지 검토하고 있어요."\`
   - ❌ BAD (태그가 뻔함): \`coverTag: "핵심 정치 이슈"\`
   - ✅ GOOD (사건명이 바로 보임): \`coverTag: "방미 순방 중 장관 인선"\` 또는 \`coverTag: "한미 마러라고 정상회담"\`

아래 5장 '8AM 데일리뉴스' JSON 스키마를 정확히 채우세요:
{
  "slug": "english-kebab-slug-max-36-chars",
  "coverTag": "사건이 바로 드러나는 구체적 태그 (8~15자, '핵심 정치 이슈' 금지! 예: 방미 순방 중 장관 인선)",
  "coverLine1": "표지 큰 제목 1줄 (8~13자, 화이트 — 상황 제시)",
  "coverLine2Yellow": "표지 핵심 강조 2줄 (8~13자, 노랑 — 반전·핵심)",
  "coverLead": "표지 하단 1~2문장 쉬운 도입 (55~85자, 제목을 그대로 반복하지 말고 누가 무엇을 했는지 한눈에 이해되는 해요체 문장)",
  "coverTeaser": "넘기기 유도 1줄 (15~25자, 예: 무슨 일이 있었는지 넘겨서 바로 확인해 보세요)",
  "slide2Badge": "2번 슬라이드 태그 (7~13자, 예: 처음 보는 사람용 정리)",
  "slide2Title": "2번 슬라이드 제목 (8~14자, 예: 순방 중 무슨 일이 있었나)",
  "slide2Items": [
    {
      "headline": "핵심 포인트 1 제목 (10~18자, 구체적 사실)",
      "detail": "처음 보는 사람도 이해할 수 있는 구체적 1~2문장 설명 (48~78자, 날짜·인물·직책·수치 포함, 해요체, 핵심 구절 1곳 **볼드** 가능)",
      "accentWord": "headline 안의 강조 키워드 1개"
    },
    {
      "headline": "핵심 포인트 2 제목 (10~18자, 구체적 사실)",
      "detail": "1번과 겹치지 않는 두 번째 핵심 경위·배경 설명 (48~78자, 해요체)",
      "accentWord": "headline 안의 강조 키워드 1개"
    },
    {
      "headline": "핵심 포인트 3 제목 (10~18자, 반응·쟁점화)",
      "detail": "상대 측이나 현장에서 나온 구체적 반응·발언 설명 (48~78자, 해요체)",
      "accentWord": "headline 안의 강조 키워드 1개"
    }
  ],
  "slide2Bridge": "다음 장 궁금증 1줄 (14~24자, 예: 근데 양쪽은 왜 이렇게 말이 완전히 다를까?)",
  "slide3Title": "3번 슬라이드 제목 (8~14자, 예: 왜 이렇게 부딪힐까)",
  "slide3Question": "사람이 실제로 궁금해할 질문 1줄 (16~28자, Q. 제외, 예: 대통령이 장관 임명하는 건 권한인데 왜 논란일까?)",
  "slide3Pro": {
    "title": "찬성 · 추진 측 (구체 주체 명시, 10~18자)",
    "bullets": [
      "추진 측 논리 1 (40~62자, 원문에 근거한 구체적 이유를 해요체로 설명)",
      "추진 측 논리 2 (40~62자, 1번과 다른 근거·기대효과를 해요체로 설명)"
    ]
  },
  "slide3Con": {
    "title": "반대 · 우려 측 (구체 주체 명시, 10~18자)",
    "bullets": [
      "반대 측 논리 1 (40~62자, 원문에 근거한 구체적 반박을 해요체로 설명)",
      "반대 측 논리 2 (40~62자, 1번과 다른 우려·지적을 해요체로 설명)"
    ]
  },
  "slide3Note": "※ 독자가 배경을 더 잘 이해할 수 있는 1줄 팩트 보충 (34~56자, 예: ※ 인사청문경과보고서 없이도 대통령은 재송부 요청 뒤 임명을 강행할 수 있어요.)",
  "slide3Bridge": "다음 장 궁금증 1줄 (14~24자, 예: 그럼 앞으로 국회랑 우리 생활엔 뭐가 달라질까?)",
  "slide4Title": "4번 슬라이드 제목 (8~14자, 예: 앞으로 달라질 3가지)",
  "slide4Question": "향후 일정·체감 영향 질문 1줄 (16~26자, Q. 제외)",
  "slide4Items": [
    {
      "headline": "앞으로 벌어질 구체 일정·변화 1 (10~18자)",
      "detail": "2~3번 슬라이드 내용을 반복하지 말고, 앞으로 남은 구체 일정·절차·영향을 쉽게 설명 (48~78자, 해요체)",
      "accentWord": "headline 안의 강조 키워드 1개"
    },
    {
      "headline": "구체 변화·영향 2 (10~18자)",
      "detail": "국민 생활·경제·정책 현장에서 실제로 어떤 변화가 생기는지 쉽게 설명 (48~78자, 해요체)",
      "accentWord": "headline 안의 강조 키워드 1개"
    },
    {
      "headline": "가장 중요한 관전 포인트 3 (10~18자)",
      "detail": "결국 어떤 조건이나 시점이 분수령이 될지 구체적으로 설명 (48~78자, 해요체)",
      "accentWord": "headline 안의 강조 키워드 1개"
    }
  ],
  "sources": ["언론사1", "언론사2"],
  "caption": "카드를 못 넘긴 사람도 이해되는 550~900자 친근한 상세 브리핑 (AI 상투어 금지, 첫 줄 훅 + ⚖️, 빈 줄, ☑️ 1~4단 정리, 댓글 질문 1줄, 출처: 언론사1 · 언론사2, 해시태그 4~5개)",
  "hashtags": ["#키워드1", "#키워드2", "#키워드3", "#데일리뉴스"]
}`
  );

  const safeSlug = String(deckJson.slug || `carousel-${Date.now()}`)
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 42);

  const mediaRelDir = path.join("media", `carousel-${safeSlug}`);
  const mediaAbsDir = path.resolve(process.cwd(), "public", mediaRelDir);
  fs.mkdirSync(mediaAbsDir, { recursive: true });

  let photoCandidates = (sourceMedia || []).filter((m) => m.kind === "image" && m.url);
  if (isCopyrightSafeMode() && photoCandidates.length < 2) {
    const safeQueries = Array.isArray(pass1.safeMediaQueries) ? pass1.safeMediaQueries : [];
    console.log(
      `  [COPYRIGHT-SAFE] Searching open-license Wikimedia/Openverse photos (${safeQueries.join(" | ") || "Korea politics"})...`
    );
    const safePhotos = await searchCopyrightSafePhotos(safeQueries, 4);
    photoCandidates = [...photoCandidates, ...safePhotos];
  }
  let coverImagePath = "";
  let coverCredit = "";
  let storyImagePath = "";
  let storyCredit = "";

  for (const m of photoCandidates) {
    if (!coverImagePath) {
      const saved = await downloadImageToPublic(m.url, path.join(mediaAbsDir, "cover.jpg"));
      if (saved) {
        coverImagePath = path.relative(path.resolve(process.cwd(), "public"), saved).replace(/\\/g, "/");
        coverCredit = m.credit ? `사진: ${m.credit.replace(/^(?:사진|자료):\s*/i, "")}` : "";
        continue;
      }
    }
    if (!storyImagePath) {
      const saved = await downloadImageToPublic(m.url, path.join(mediaAbsDir, "story.jpg"));
      if (saved) {
        storyImagePath = path.relative(path.resolve(process.cwd(), "public"), saved).replace(/\\/g, "/");
        storyCredit = m.credit ? `사진: ${m.credit.replace(/^(?:사진|자료):\s*/i, "")}` : "";
        break;
      }
    }
  }

  const deck = {
    ...deckJson,
    date: dateStr,
    slug: safeSlug,
    brandName: process.env.CAROUSEL_BRAND_NAME || "8AM 데일리뉴스",
    brandSubtitle: process.env.CAROUSEL_BRAND_SUBTITLE || "매일 아침 8시 · 정치·시사 핵심 정리",
    coverImagePath: coverImagePath || undefined,
    coverCredit: coverCredit || undefined,
    storyImagePath: storyImagePath || coverImagePath || undefined,
    storyCredit: storyCredit || coverCredit || undefined,
  };

  const outDir = path.resolve(process.cwd(), "output", "carousel", dateStr, safeSlug);
  fs.mkdirSync(outDir, { recursive: true });
  const deckPath = path.join(outDir, "carousel.json");
  fs.writeFileSync(deckPath, JSON.stringify(deck, null, 2), "utf8");

  const captionPath = path.join(outDir, "caption.txt");
  const rawFullCaption = String(deck.caption || "").includes("#")
    ? String(deck.caption).trim()
    : `${String(deck.caption || "").trim()}\n${(deck.hashtags || []).join(" ")}`.trim();
  const fullCaption = appendAiDisclosure(rawFullCaption);
  fs.writeFileSync(captionPath, fullCaption + "\n", "utf8");

  // Render all 5 slides using Remotion bundle + renderStill (bundles ONLY once!)
  console.log(`  [CAROUSEL:RENDER] Bundling once and rendering 5 slides (1080x1350 JPEG)...`);
  const { bundle } = await import("@remotion/bundler");
  const { renderStill, selectComposition } = await import("@remotion/renderer");

  const bundleLocation = await bundle({
    entryPoint: path.resolve(process.cwd(), "src", "index.ts"),
  });
  const composition = await selectComposition({
    serveUrl: bundleLocation,
    id: "PoliticsCarousel",
    inputProps: deck,
  });

  const slidePaths = [];
  for (let i = 0; i < 5; i++) {
    const slideOut = path.join(outDir, `slide-${i + 1}.jpg`);
    await renderStill({
      composition,
      serveUrl: bundleLocation,
      output: slideOut,
      inputProps: deck,
      frame: i,
      imageFormat: "jpeg",
      jpegQuality: 92,
    });
    slidePaths.push(slideOut);
    console.log(`    ✅ Rendered slide-${i + 1}.jpg (${(fs.statSync(slideOut).size / 1024).toFixed(1)} KB)`);
  }

  // Clean up temporary public/media/carousel-<slug>
  try {
    fs.rmSync(mediaAbsDir, { recursive: true, force: true });
  } catch {
    // ignore
  }

  const headlineSummary = `${deck.coverLine1} ${deck.coverLine2Yellow}`.trim();
  recordPublishedHistory({
    theme: "politics-carousel",
    date: dateStr,
    slug: safeSlug,
    headline: headlineSummary,
  });

  console.log(`\n=== 5장 카드뉴스 캐러셀 생성 완료 ===`);
  console.log(`- 제목: ${headlineSummary}`);
  console.log(`- 폴더: ${outDir}`);
  console.log(`- 장수: ${slidePaths.length}장 (1080x1350 JPEG)`);

  return {
    outDir,
    deckPath,
    captionPath,
    slidePaths,
    deck,
    headline: headlineSummary,
    pickedUrls: pickedArticles.map((a) => a.url).filter(Boolean),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const args = process.argv.slice(2);
  const skipFetch = args.includes("--skip-fetch");
  const dryRun = args.includes("--dry-run");
  generatePoliticsCarousel({ skipFetch, dryRun }).catch((err) => {
    console.error(`[generate-carousel] ERROR: ${err.message}`);
    process.exit(1);
  });
}
