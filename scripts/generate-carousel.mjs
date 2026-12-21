#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import {
  getTodayStr,
  loadDotEnv,
  recordPublishedHistory,
} from "./curate-and-script.mjs";
import { enrichArticles } from "./enrich-article.mjs";
import {
  appendAiDisclosure,
  isCopyrightSafeMode,
  searchCopyrightSafePhotos,
} from "./copyright-safe-media.mjs";


// Escape raw control characters inside JSON string literals (LLMs sometimes
// emit literal newlines/tabs in strings, which JSON.parse rejects).
function sanitizeJsonControlChars(jsonText) {
  let out = "";
  let inString = false;
  let escaped = false;
  for (const ch of jsonText) {
    if (inString) {
      if (escaped) { out += ch; escaped = false; continue; }
      if (ch === "\\") { out += ch; escaped = true; continue; }
      if (ch === '"') { out += ch; inString = false; continue; }
      if (ch === "\n") { out += "\\n"; continue; }
      if (ch === "\r") { out += "\\r"; continue; }
      if (ch === "\t") { out += "\\t"; continue; }
      if (ch.charCodeAt(0) < 0x20) continue;
      out += ch;
    } else {
      if (ch === '"') inString = true;
      out += ch;
    }
  }
  return out;
}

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
  return JSON.parse(sanitizeJsonControlChars(cleaned.slice(start, end + 1)));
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
    storyCount = Number(process.env.CAROUSEL_STORY_COUNT || 4),
    skipFetch = false,
    dryRun = false,
  } = options;

  const targetCount = Math.max(3, Math.min(5, Number(storyCount) || 4));
  const safeSlug = `daily-briefing-${dateStr}`;
  const outDir = path.resolve("output", "carousel", dateStr, safeSlug);
  const deckPath = path.join(outDir, "carousel.json");
  if (skipFetch && !dryRun && process.env.CAROUSEL_REUSE_DECK === "true") {
    const deck = JSON.parse(fs.readFileSync(deckPath, "utf8"));
    if (deck.date !== dateStr || deck.stories.length !== targetCount) throw new Error("Deck date or story count mismatch");
    return renderDeck(deck, outDir, deckPath, false);
  }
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
  const articles = (rawNews.items || []).slice(0, 45);
  console.log(`\n[CAROUSEL] Curating ${dateStr} Daily Digest TOP ${targetCount} distinct stories from ${articles.length} articles...`);

  if (dryRun) {
    console.log(`[CAROUSEL DRY-RUN] Would generate ${targetCount + 2}-slide 4:5 (1080x1350) daily multi-news digest.`);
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

  // PASS 1: Pick 4 completely distinct top news stories of the day + distinct photo queries
  const pass1 = await callGeminiJson(
    "당신은 인스타그램 매일 아침 뉴스 브리핑(1페이지 1뉴스 카드뉴스) 수석 편집장입니다. 순수 JSON만 반환하세요.",
    `오늘 날짜: ${dateStr}
아래 기사 목록에서 오늘 하루 꼭 알아야 할 **서로 완전히 다른 핵심 뉴스 ${targetCount}개**를 선별하세요.

선별 규칙:
1) ${targetCount}개 뉴스는 **절대 같은 사건이 겹치면 안 됩니다! 같은 회담·같은 사건의 세부 발언을 2개로 쪼개는 것 절대 금지!** (예: 한미 정상회담의 핵잠 합의와 트럼프 무역적자 압박은 반드시 1개 뉴스로 묶고, 나머지 2·3·4번은 장관 인선, 대법원장 탄핵, 한국은행/경제·국회 정책 등 완전히 별개 사건으로 채우세요!)
2) 각 뉴스마다 가능하면 \`directFullArticle: true\` 기사 1~2건을 묶어 근거를 확보하세요.
3) 단순 지자체 행사, 부고/인사 단신, 스포츠/연예 가십 제외.
4) 각 뉴스마다 Wikimedia Commons에서 서로 다른 실제 **가로형 랜드마크·기관·현장 건물 사진**(인물 클로즈업 지양 — 얼굴 잘림 방지!)을 찾을 수 있도록 구체적이고 서로 다른 영어 사진 검색어(\`photoQuery\`)를 지정하세요 (예: "White House Washington DC exterior", "National Assembly of South Korea Seoul", "Supreme Court of Korea Seoul", "Bank of Korea Seoul building", "Gwanghwamun Square Seoul").

JSON 형식:
{
  "selectedStories": [
    {
      "topic": "뉴스 1 핵심 주제",
      "tag": "분야 태그 (예: 외교 · 안보)",
      "articleIndices": [1, 4],
      "photoQuery": "distinct English Wikimedia Commons query 1"
    }
  ]
}

기사 목록:
${JSON.stringify(compact, null, 2)}`
  );

  const selectedList = Array.isArray(pass1.selectedStories) ? pass1.selectedStories.slice(0, targetCount) : [];
  if (selectedList.length !== targetCount) {
    throw new Error("Pass 1 returned wrong story count for daily digest carousel");
  }

  // Enrich full article bodies for each of the selected stories
  const enrichedStories = [];
  for (let i = 0; i < selectedList.length; i++) {
    const item = selectedList[i];
    const idxs = (Array.isArray(item.articleIndices) ? item.articleIndices : [])
      .filter((n) => Number.isInteger(n) && n >= 1 && n <= articles.length)
      .slice(0, 2);
    const picked = (idxs.length > 0 ? idxs : [Math.min(i + 1, articles.length)]).map((n) => articles[n - 1]);
    console.log(`  [CAROUSEL:ENRICH ${i + 1}/${selectedList.length}] "${item.topic}" (${picked.length} articles)...`);
    const { articles: enriched, sourceMedia } = await enrichArticles(picked, item.topic || picked[0]?.title || "");
    enrichedStories.push({
      ...item,
      enriched,
      sourceMedia,
    });
  }

  // PASS 2: Generate crisp De-AI 1-slide-1-news JSON for all 4 stories
  const storiesPromptBlock = enrichedStories
    .map(
      (st, idx) =>
        `=== 뉴스 ${idx + 1} (${st.tag || "시사"}) : ${st.topic} ===\n` +
        st.enriched
          .map(
            (a, j) =>
              `[${j + 1}] (${a.source}) ${a.title}\n${(a.fullBody || a.summary || "").slice(0, 1200)}`
          )
          .join("\n\n")
    )
    .join("\n\n");

  const krDateMatch = dateStr.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  const krShortDate = krDateMatch ? `${Number(krDateMatch[2])}월 ${Number(krDateMatch[3])}일` : dateStr;

  const deckJson = await callGeminiJson(
    "당신은 인스타그램 10만+ 팔로워 시사 브리핑 채널('8AM 데일리뉴스', _tripgoing · ho.ongs_ 스타일) 수석 에디터입니다. AI 상투어와 딱딱한 보도자료 문체를 배제하고, 처음 보는 사람도 단번에 이해할 수 있는 자연스러운 해요체로 순수 JSON 객체 1개만 반환하세요.",
    `오늘 날짜: ${dateStr} (${krShortDate})
아래 ${enrichedStories.length}개의 서로 다른 핵심 뉴스를 **한 페이지당 뉴스 1개씩** 정리하는 데일리 브리핑 카드뉴스 JSON을 작성하세요.

${storiesPromptBlock}

🚨 **AI 티 제거 & 가독성 필수 규칙 (반드시 준수!)**:
1. **중복 금지**: 각 슬라이드 안의 3개 포인트(\`points[0~2]\`)는 서로 다른 역할로 구성하세요:
   - \`1번\`: 무슨 일이 벌어졌는지 (날짜·인물·직책·수치 포함)
   - \`2번\`: 왜 쟁점이 되거나 중요한지 (찬반·핵심 이유)
   - \`3번\`: 기사에서 확인되는 다음 일정이나 영향. 근거가 없으면 별도의 사실을 쓰고 추측하지 마세요.
2. **AI 상투어 절대 금지**:
   - ❌ 금지: "핵심 정치 이슈", "팽팽한 공방전", "정국 경색", "새로운 뇌관", "후폭풍 수습", "본격화 전망", "갈등 고조", "파장이 예상", "귀추가 주목", "~지적했습니다", "~전망입니다", "~입장을 보이고 있습니다"
   - ✅ 사람 에디터 문체: \`~했어요\`, \`~했는데요\`, \`~라는 거예요\`, \`~될 수 있어요\`, \`~걸려 있어요\`처럼 또렷하고 쉬운 해요체!
3. **각 뉴스 제목(\`title\`)은 표지 목차(TOC)에도 그대로 들어가므로 10~15자로 임팩트 있고 한눈에 사건이 드러나게 작성하세요!**

출력 JSON 스키마:
{
  "coverHeadline": "오늘의 핵심 뉴스",
  "coverSubline": "${enrichedStories.length}가지 한눈에 정리",
  "stories": [
    {
      "tag": "분야 태그 (4~8자, 예: 외교 · 안보 / 국내 정치 / 경제 · 금융 / 국회 · 정책)",
      "art": "법원·사법은 justice, 인사·임명은 appointment, 국제·외교는 globe, 그 외는 photo",
      "title": "뉴스 제목 (10~15자, 사건이 바로 보이게)",
      "points": [
        {
          "detail": "처음 보는 사람도 이해되는 구체적 1~2문장 설명 (35~52자, 날짜·인물·수치 포함, 해요체, 핵심 1곳 **볼드** 가능)"
        },
        {
          "detail": "왜 쟁점이거나 중요한지 구체적 1~2문장 설명 (35~52자, 해요체)"
        },
        {
          "detail": "향후 일정·변수·영향 구체적 1~2문장 설명 (35~52자, 해요체)"
        }
      ],
      "sources": ["언론사1", "언론사2"]
    }
  ],
  "caption": "카드를 못 넘긴 사람도 ${krShortDate} 핵심 뉴스 ${enrichedStories.length}가지를 모두 파악할 수 있는 600~950자 아침 브리핑 본문 (첫 줄 '${krShortDate} 아침 꼭 알아야 할 뉴스 ${enrichedStories.length}가지 🗞️', 빈 줄, ☑️ 1~${enrichedStories.length}번 뉴스별 2줄 정리, 댓글 질문 1줄, 출처 정리, 해시태그 4~5개)",
  "hashtags": ["#데일리뉴스", "#아침뉴스", "#뉴스요약", "#${krShortDate.replace(/\s+/g, "")}뉴스"]
}`
  );

  const mediaRelDir = path.join("media", `carousel-${safeSlug}`);
  const mediaAbsDir = path.resolve(process.cwd(), "public", mediaRelDir);
  fs.mkdirSync(mediaAbsDir, { recursive: true });

  // Fetch distinct copyright-safe landscape photos for EACH story slide
  const usedUrls = new Set();
  const fallbackPool = [
    "National Assembly of South Korea Seoul",
    "Gwanghwamun Square Seoul South Korea",
    "Seoul South Korea skyline buildings",
    "Bank of Korea Seoul building",
    "Blue House Cheong Wa Dae Seoul",
    "Seoul City Hall South Korea",
  ];

  let coverImagePath, coverCredit;
  const finalStories = [];
  const rawStories = Array.isArray(deckJson.stories) ? deckJson.stories : [];

  if (rawStories.length !== targetCount) throw new Error("Wrong carousel story count");
  for (let i = 0; i < rawStories.length; i++) {
    const st = rawStories[i];
    const meta = enrichedStories[i] || {};
    const art = ["justice", "appointment", "globe"].includes(st.art) ? st.art : undefined;
    let candidates = (meta.sourceMedia || []).filter((m) => m.kind === "image" && m.url);

    // Article photos first (credited, bosuinsight-style). CC landmark
    // photos only as fallback when the article has no usable image.
    if (!candidates.length) {
      const queries = [meta.photoQuery, fallbackPool[i % fallbackPool.length]].filter(Boolean);
      console.log(`  [PHOTO-FALLBACK ${i + 1}/${rawStories.length}] No article photo, searching CC (${queries[0]})...`);
      candidates = await searchCopyrightSafePhotos(queries, 5);
    }

    let imagePath = "";
    let imageCredit = "";
    for (const m of candidates) {
      if (!m?.url || usedUrls.has(m.url)) continue;
      const saved = await downloadImageToPublic(m.url, path.join(mediaAbsDir, `story-${i + 1}.jpg`));
      if (saved) {
        usedUrls.add(m.url);
        imagePath = path.relative(path.resolve(process.cwd(), "public"), saved).replace(/\\/g, "/");
        imageCredit = m.credit ? `사진: ${m.credit.replace(/^(?:사진|자료):\s*/i, "")}` : "";
        break;
      }
    }

    if (i === 0 && imagePath) {
      coverImagePath = imagePath;
      coverCredit = imageCredit;
    }
    finalStories.push({
      art,
      tag: st.tag || meta.tag || "주요 뉴스",
      title: st.title || meta.topic || `핵심 뉴스 ${i + 1}`,
      imagePath: imagePath || undefined,
      imageCredit: imageCredit || undefined,
      points: Array.isArray(st.points) ? st.points.slice(0, 3) : [],
      sources: Array.from(
        new Set(
          (Array.isArray(st.sources) && st.sources.length > 0
            ? st.sources
            : (meta.enriched || []).map((a) => a.source)
          )
            .map((s) => String(s || "").trim())
            .filter(Boolean)
        )
      ).slice(0, 2),
    });
  }

  const deck = {
    date: dateStr,
    slug: safeSlug,
    brandName: process.env.CAROUSEL_BRAND_NAME || "8AM 데일리뉴스",
    brandSubtitle: process.env.CAROUSEL_BRAND_SUBTITLE || "매일 아침 8시 · 오늘 꼭 알아야 할 핵심 뉴스",
    coverHeadline: deckJson.coverHeadline || "오늘의 핵심 뉴스",
    coverSubline: deckJson.coverSubline || `${finalStories.length}가지 한눈에 정리`,
    coverImagePath,
    coverCredit,
    stories: finalStories,
    caption: deckJson.caption || "",
    hashtags: Array.isArray(deckJson.hashtags) ? deckJson.hashtags : ["#데일리뉴스", "#아침뉴스"],
  };

  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(deckPath, JSON.stringify(deck, null, 2), "utf8");

  return renderDeck(deck, outDir, deckPath, true);
}

async function renderDeck(deck, outDir, deckPath, recordHistory) {
  const {date: dateStr, slug: safeSlug, stories: finalStories} = deck;
  const [, month, day] = dateStr.split("-").map(Number);
  const krShortDate = `${month}월 ${day}일`;
  const captionPath = path.join(outDir, "caption.txt");
  const rawFullCaption = String(deck.caption || "").includes("#")
    ? String(deck.caption).trim()
    : `${String(deck.caption || "").trim()}\n${(deck.hashtags || []).join(" ")}`.trim();
  const fullCaption = appendAiDisclosure(rawFullCaption);
  fs.writeFileSync(captionPath, fullCaption, "utf8");

  const totalSlides = finalStories.length + 2; // Cover + N stories + Outro
  console.log(`  [CAROUSEL:RENDER] Bundling once and rendering ${totalSlides} slides (1080x1350 JPEG)...`);
  const { bundle } = await import("@remotion/bundler");
  const { renderStill, selectComposition } = await import("@remotion/renderer");
  const entryPoint = path.resolve(process.cwd(), "src", "index.ts");
  const serveUrl = await bundle({ entryPoint, publicDir: path.resolve(process.cwd(), "public") });
  const composition = await selectComposition({
    serveUrl,
    id: "PoliticsCarousel",
    inputProps: deck,
  });

  const slidePaths = [];
  for (let frame = 0; frame < totalSlides; frame++) {
    const outSlide = path.join(outDir, `slide-${frame + 1}.jpg`);
    await renderStill({
      composition,
      serveUrl,
      output: outSlide,
      frame,
      imageFormat: "jpeg",
      jpegQuality: 92,
      inputProps: deck,
    });
    const kb = (fs.statSync(outSlide).size / 1024).toFixed(1);
    console.log(`    ✅ Rendered slide-${frame + 1}.jpg (${kb} KB)`);
    slidePaths.push(outSlide);
  }

  if (recordHistory) recordPublishedHistory({
    theme: "daily-briefing-carousel",
    date: dateStr,
    slug: safeSlug,
    headline: `${krShortDate} 핵심 뉴스 ${finalStories.length}가지`,
  });

  console.log(`\n=== ${totalSlides}장 데일리 뉴스 브리핑 캐러셀 생성 완료 ===`);
  console.log(`- 제목: ${krShortDate} ${deck.coverHeadline} (${finalStories.map((s) => s.title).join(" / ")})`);
  console.log(`- 폴더: ${outDir}`);
  console.log(`- 장수: ${slidePaths.length}장 (표지 + 뉴스 ${finalStories.length}장 + 아웃트로)`);

  return {
    outDir,
    deckPath,
    captionPath,
    slidePaths,
    headline: `${krShortDate} ${deck.coverHeadline} ${finalStories.length}가지`,
    slug: safeSlug,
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
