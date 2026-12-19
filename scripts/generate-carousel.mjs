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
    "당신은 한국 최고 수준의 인스타그램 정치 카드뉴스(4:5 매거진 스타일) 수석 디자이너 겸 에디터입니다. 중립적이고 균형 잡힌 시각으로 모든 주장에 출처를 귀속하며 순수 JSON 객체 1개만 반환하세요.",
    `오늘 날짜: ${dateStr}
선정 주제: ${pass1.selectedTopic || ""}

참고 기사 원문 (사실과 수치·발언은 반드시 아래 원문에서만 인용하세요):
${enriched
  .map(
    (a, i) =>
      `[${i + 1}] (${a.source}) ${a.title}\n${(a.fullBody || a.summary || "").slice(0, 1800)}`
  )
  .join("\n\n")}

아래 5장 '8AM 데일리뉴스' 매거진 카드뉴스 JSON 스키마를 정확히 채우세요.
**핵심 작성 원칙 (트립고잉 · 도씨브 매거진 스타일 — 처음 보는 사람도 문장만 읽으면 100% 이해!):**
- 키워드 나열이나 지나치게 짧은 요약체 절대 금지! **coverLead, slide2Summary, slide3Summary, slide4Summary**는 뉴스를 처음 접하는 독자에게 차근차근 설명해 주는 **자연스럽고 완전한 문장(~는데요, ~했습니다, ~전망입니다)**으로 2~3문장 작성하세요.
- 각 설명 문단(Summary) 안에서 가장 핵심이 되는 구절 1~2개는 \`**강조 구절**\`처럼 별표 2개로 감싸 시각적 포인트를 주세요.
- 단, 카드 레이아웃이 넘치지 않도록 아래 글자 수 가이드를 반드시 지키세요!

{
  "slug": "english-kebab-slug-max-36-chars",
  "coverTag": "상단 노란 태그 (8~16자, 예: 이 뉴스 처음 보는 사람 주목 / 핵심 정치 이슈)",
  "coverLine1": "표지 큰 제목 1줄 (8~13자, 화이트)",
  "coverLine2Yellow": "표지 핵심 강조 2줄 (8~13자, 노랑)",
  "coverLead": "표지 도입 설명 문단 (반드시 2문장, 70~105자, 예: 방미 순방 중인 이재명 대통령이 국정원장과 통일부 장관 등 5명의 인선을 연달아 재가했는데요. 여야가 정면으로 충돌한 배경을 쉽게 풀어드립니다.)",
  "coverTeaser": "표지 하단 궁금증 유도 1줄 (16~26자, 예: 왜 이렇게까지 갈등이 커졌는지 1분 만에 정리)",
  "slide2Badge": "2번 슬라이드 노란 태그 (8~15자, 예: 처음 보는 사람용 쉽게 정리)",
  "slide2Title": "2번 슬라이드 제목 (8~14자)",
  "slide2Summary": "배경과 사건 경위를 처음 보는 사람도 단번에 이해할 수 있게 풀어쓴 설명 문단 (2~3문장, 110~155자, 핵심 구절 1~2곳에 **강조** 적용! 누가·언제·무엇을 했고 왜 논란이 됐는지 친절한 완결 문장으로 서술)",
  "slide2Items": [
    { "context": "언제·누가 맥락 1줄 (16~26자)", "headline": "핵심 사실 결론 1줄 (14~22자)", "accentWord": "headline 안의 강조 키워드 1개" },
    { "context": "핵심 수치/사건 맥락 1줄 (16~26자)", "headline": "핵심 사실 결론 1줄 (14~22자)", "accentWord": "headline 안의 강조 키워드 1개" },
    { "context": "직접적 대응/반응 맥락 1줄 (16~26자)", "headline": "핵심 사실 결론 1줄 (14~22자)", "accentWord": "headline 안의 강조 키워드 1개" }
  ],
  "slide2Bridge": "다음 장 궁금증 브릿지 1줄 (14~24자, 예: 근데 양쪽 입장이 완전히 갈리는데..)",
  "slide3Title": "3번 슬라이드 제목 (8~14자)",
  "slide3Question": "핵심 질문 1줄 (16~26자, Q. 제외, 예: 왜 지금 이 시점에 갈등이 폭발했을까?)",
  "slide3Summary": "왜 양측 입장이 팽팽히 맞서는지 핵심 배경을 쉽게 설명하는 도입 문단 (2문장, 85~125자, 핵심 구절 1~2곳에 **강조** 적용)",
  "slide3Pro": {
    "title": "찬성 · 추진 측 (주체 명시, 10~18자)",
    "bullets": ["완결된 설명 문장 1개 (35~54자, 구체적 근거와 발언)", "완결된 설명 문장 1개 (35~54자, 구체적 수치·기대효과)"]
  },
  "slide3Con": {
    "title": "반대 · 우려 측 (주체 명시, 10~18자)",
    "bullets": ["완결된 설명 문장 1개 (35~54자, 구체적 반박과 지적)", "완결된 설명 문장 1개 (35~54자, 우려 지점과 파장)"]
  },
  "slide3Bridge": "다음 장 궁금증 브릿지 1줄 (14~24자, 예: 그래서 앞으로 정국과 우리 생활엔 어떤 영향이 있을까?)",
  "slide4Title": "4번 슬라이드 제목 (8~14자, 예: 앞으로의 변수와 향후 전망)",
  "slide4Question": "생활·전망 질문 1줄 (16~26자, Q. 제외)",
  "slide4Summary": "향후 일정과 우리 생활·경제·정국에 미칠 파장을 풀어쓴 설명 문단 (2~3문장, 105~145자, 핵심 구절 1~2곳에 **강조** 적용)",
  "slide4Items": [
    { "context": "국민 생활·정국 영향 맥락 1줄 (16~26자)", "headline": "구체 체감 영향 1줄 (14~22자)", "accentWord": "headline 안의 강조 키워드 1개" },
    { "context": "향후 일정·절차 맥락 1줄 (16~26자)", "headline": "핵심 분수령 1줄 (14~22자)", "accentWord": "headline 안의 강조 키워드 1개" },
    { "context": "남은 변수·관전 포인트 맥락 1줄 (16~26자)", "headline": "주목할 결과 1줄 (14~22자)", "accentWord": "headline 안의 강조 키워드 1개" }
  ],
  "sources": ["언론사1", "언론사2"],
  "caption": "영상을 안 보거나 카드를 못 넘긴 사람도 완벽히 이해되는 550~900자 상세 브리핑 (첫 줄 훅 + ⚖️, 빈 줄, ☑️ 1~4단 정리, 댓글 유도 1줄, 출처: 언론사1 · 언론사2, 해시태그 4~5개)",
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
