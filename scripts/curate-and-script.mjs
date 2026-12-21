#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { enrichArticles } from "./enrich-article.mjs";
import { validateHarness, formatHarnessReport } from "./validate-harness.mjs";

const PROVIDER_PRESETS = {
  gemini: {
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    keyEnv: "GEMINI_API_KEY",
    defaultModel: "gemini-3.5-flash-lite",
  },
  muse: {
    baseUrl: "https://api.meta.ai/v1",
    keyEnv: "META_API_KEY",
    defaultModel: "meta/muse-ember-1.1",
  },
  openrouter: {
    baseUrl: "https://openrouter.ai/api/v1",
    keyEnv: "OPENROUTER_API_KEY",
    defaultModel: "meta/muse-ember-1.1",
  },
};

export function loadDotEnv(cwd = process.cwd()) {
  const envPath = path.resolve(cwd, ".env");
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, "utf8").replace(/^\uFEFF/, "").split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

export function getTodayStr() {
  const now = new Date();
  const kst = new Date(now.getTime() + 9 * 60 * 60 * 1000);
  return kst.toISOString().slice(0, 10);
}

export function resolveLlmConfig(theme) {
  loadDotEnv();
  const provider = (process.env.LLM_PROVIDER || "gemini").toLowerCase();
  const preset = PROVIDER_PRESETS[provider] || PROVIDER_PRESETS.gemini;

  const baseUrl = (process.env.LLM_BASE_URL || preset.baseUrl).replace(/\/+$/, "");
  const apiKey = process.env.LLM_API_KEY || process.env[preset.keyEnv] || "";

  let model = process.env.LLM_MODEL || preset.defaultModel;
  if (theme === "politics" && process.env.LLM_POLITICS_MODEL) {
    model = process.env.LLM_POLITICS_MODEL;
  } else if (theme === "ai-tech" && process.env.LLM_AI_MODEL) {
    model = process.env.LLM_AI_MODEL;
  }

  return { provider, baseUrl, apiKey, model, keyEnv: preset.keyEnv };
}

function readSkillFile(skillName) {
  const p = path.resolve(process.cwd(), ".agents", "skills", skillName, "SKILL.md");
  if (!fs.existsSync(p)) {
    throw new Error(`Skill file not found: ${p}`);
  }
  return fs.readFileSync(p, "utf8");
}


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
  const trimmed = String(text || "").trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  const firstBrace = candidate.indexOf("{");
  const lastBrace = candidate.lastIndexOf("}");
  if (firstBrace === -1 || lastBrace === -1) {
    throw new Error("LLM response did not contain a valid JSON object.");
  }
  return JSON.parse(sanitizeJsonControlChars(candidate.slice(firstBrace, lastBrace + 1)));
}

function slugify(text, fallback) {
  const ascii = String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return ascii || fallback;
}

async function callChatCompletion({ baseUrl, apiKey, model, systemPrompt, userPrompt }) {
  const endpoint = `${baseUrl}/chat/completions`;
  const headers = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${apiKey}`,
  };
  if (baseUrl.includes("openrouter.ai")) {
    headers["HTTP-Referer"] = "https://github.com/news-reels-studio";
    headers["X-Title"] = "News Reels Studio";
  }

  const candidateModels =
    model === "gemini-3.5-flash-lite"
      ? ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-3.5-flash"]
      : [model];

  let lastErr;
  for (const activeModel of candidateModels) {
    const body = {
      model: activeModel,
      temperature: 0.35,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
    };

    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const res = await fetch(endpoint, {
          method: "POST",
          headers,
          body: JSON.stringify(body),
        });

        if (res.status === 429 || res.status >= 500) {
          const errText = await res.text();
          lastErr = new Error(`HTTP ${res.status}: ${errText.slice(0, 300)}`);
          if (attempt < 3) {
            const waitMs = attempt * 4000;
            console.warn(`  [RETRY ${attempt}/3] ${activeModel} HTTP ${res.status} — waiting ${waitMs / 1000}s...`);
            await new Promise((r) => setTimeout(r, waitMs));
            continue;
          }
          console.warn(`  [FALLBACK] ${activeModel} busy (HTTP ${res.status}) -> trying backup model...`);
          break;
        }

        if (!res.ok) {
          const errText = await res.text();
          throw new Error(`LLM API Error (HTTP ${res.status}): ${errText.slice(0, 500)}`);
        }

        const data = await res.json();
        const content = data?.choices?.[0]?.message?.content;
        if (!content) {
          throw new Error("Empty response content from LLM API.");
        }
        return { content, usage: data?.usage || null };
      } catch (err) {
        lastErr = err;
        if (attempt < 3 && /fetch failed|ECONNRESET|ETIMEDOUT/i.test(err.message)) {
          await new Promise((r) => setTimeout(r, attempt * 3000));
          continue;
        }
        throw err;
      }
    }
  }
  throw lastErr;
}

const HISTORY_FILE = path.resolve(process.cwd(), "data", "published-history.json");

export function loadRecentPublishedHistory(days = 7) {
  if (!fs.existsSync(HISTORY_FILE)) return [];
  try {
    const raw = JSON.parse(fs.readFileSync(HISTORY_FILE, "utf8").replace(/^\uFEFF/, ""));
    const list = Array.isArray(raw) ? raw : [];
    const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
    return list.filter((item) => !item.timestamp || item.timestamp >= cutoff);
  } catch {
    return [];
  }
}

export function recordPublishedHistory(entry) {
  const dir = path.dirname(HISTORY_FILE);
  fs.mkdirSync(dir, { recursive: true });
  const existing = loadRecentPublishedHistory(30);
  const next = [
    ...existing.filter((e) => !(e.slug === entry.slug && e.date === entry.date)),
    {
      ...entry,
      timestamp: Date.now(),
    },
  ];
  fs.writeFileSync(HISTORY_FILE, JSON.stringify(next, null, 2), "utf8");
}

function extractMeaningfulTokens(text = "") {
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

export async function curateAndGenerateStoryboard({
  theme,
  dateStr = getTodayStr(),
  rawPath = null,
  dryRun = false,
  excludeTopics = [],
  excludeUrls = [],
  preferredTopic = null,
}) {
  if (!["ai-tech", "politics", "daily-life"].includes(theme)) {
    throw new Error(`Invalid theme "${theme}". Use "ai-tech", "politics", or "daily-life".`);
  }

  const config = resolveLlmConfig(theme);
  const curatorSkill = readSkillFile("news-curator");
  const styleSkill = readSkillFile("just-1min-style");
  const directorSkillName =
    theme === "politics"
      ? "reels-politics"
      : theme === "daily-life"
        ? "reels-daily-life"
        : "reels-ai-tech";
  const directorSkill = readSkillFile(directorSkillName);

  const resolvedRawPath = rawPath
    ? path.resolve(process.cwd(), rawPath)
    : path.resolve(process.cwd(), "data", "briefs", dateStr, `raw-${theme}.json`);

  if (!fs.existsSync(resolvedRawPath)) {
    throw new Error(
      `Raw news file not found: ${resolvedRawPath}\n먼저 'npm run fetch'를 실행해 뉴스를 수집하세요.`
    );
  }

  const rawNews = JSON.parse(fs.readFileSync(resolvedRawPath, "utf8").replace(/^\uFEFF/, ""));
  const allArticles = rawNews.items || [];
  if (allArticles.length === 0) {
    throw new Error(`No articles found in ${resolvedRawPath}`);
  }

  const recentHistory = loadRecentPublishedHistory(7).map((h) => h.headline || h.topic).filter(Boolean);
  const mergedExcludes = Array.from(new Set([...recentHistory, ...(excludeTopics || [])]));
  const excludeUrlSet = new Set((excludeUrls || []).filter(Boolean));
  const excludeTokenSets = mergedExcludes.map((t) => new Set(extractMeaningfulTokens(t)));

  // Physically filter out already-used URLs or same-event articles (>=2 shared meaningful tokens)
  const filteredArticles = allArticles.filter((a) => {
    if (excludeUrlSet.has(a.url)) return false;
    if (excludeTokenSets.length === 0) return true;
    const artTokens = extractMeaningfulTokens(a.title);
    for (const exSet of excludeTokenSets) {
      let overlap = 0;
      for (const tok of artTokens) {
        if (exSet.has(tok)) overlap++;
      }
      if (overlap >= 2) return false;
    }
    return true;
  });

  const articles = (filteredArticles.length >= 4 ? filteredArticles : allArticles).slice(0, 35);
  if (filteredArticles.length < allArticles.length) {
    console.log(
      `  [DEDUP] Filtered out ${allArticles.length - filteredArticles.length} overlapping/recent articles (${articles.length} remaining)`
    );
  }

  const compactArticles = articles.map((a, idx) => ({
    idx: idx + 1,
    title: a.title,
    source: a.source,
    directFullArticle: !/news\.google\.com/i.test(a.url || ""),
    multiOutletCount: a.multiOutletCount || 1,
    isTrending: Boolean(a.isTrending),
    publishedAt: a.publishedAt,
    summary: a.summary,
  }));

  console.log(`\n[CURATE:${theme}] Provider=${config.provider}, Model=${config.model}, Articles=${articles.length}`);

  if (dryRun) {
    console.log(`[DRY-RUN] Endpoint: ${config.baseUrl}/chat/completions`);
    console.log(`[DRY-RUN] API Key configured: ${Boolean(config.apiKey && !config.apiKey.includes("여기에_"))}`);
    console.log(`[DRY-RUN] 2-Pass mode: Pass1(select) -> enrichArticle -> Pass2(4-scene concrete case storyboard)`);
    return { dryRun: true, config };
  }

  if (!config.apiKey || config.apiKey.includes("여기에_")) {
    throw new Error(
      `API 키가 설정되지 않았습니다.\n.env.example을 .env로 복사하고 ${config.keyEnv}를 입력하세요.`
    );
  }

  // PASS 1: Pick the best #1 story and STRICTLY same-topic related article indices
  console.log(`  [PASS 1] Selecting top story & strictly same-topic articles for deep body fetch...`);
  const excludeBlock =
    mergedExcludes.length > 0
      ? `\n- **중복 금지 (이미 제작·업로드된 주제이므로 절대 다시 고르지 마세요):**\n${mergedExcludes.map((t) => `  * ${t}`).join("\n")}`
      : "";
  const preferBlock = preferredTopic
    ? `\n- **사용자 지정 우선 주제 (최우선 반영):** "${preferredTopic}" — 이 주제와 직접 관련된 기사를 최우선으로 고르세요!`
    : "";

  const pass1Prompt = `오늘 날짜: ${dateStr}, 테마: ${theme}
아래 기사 목록에서 오늘 유튜브 쇼츠·인스타 릴스로 시청자 관심도와 조회수가 가장 높을 1개 주제를 고르세요.
중요 규칙 (주제 혼입 절대 금지 & 원문 확보 최우선):
- **반드시 \`directFullArticle: true\`인 기사를 최우선 선택하세요!** (\`false\`인 Google News 래퍼는 원문 본문과 실제 보도 사진 추출이 불가능합니다.)
- articleIndices에는 반드시 **선택한 1개 주제와 정확히 같은 사건/발표**를 다룬 기사 번호만 넣으세요! 다른 주제의 기사를 채워 넣으면 관련 없는 사진이 섞이므로 절대 금지입니다.${excludeBlock}${preferBlock}
${
  theme === "politics"
    ? `- **정치 화제성 최우선 기준 (국민 관심도 높은 전국구 빅이슈만!):**
  1) \`multiOutletCount >= 2\` 또는 \`isTrending: true\`처럼 여러 언론사가 동시에 보도하는 전국구 핵심 이슈 최우선!
  2) 국민 생활·지갑에 직결되는 법안·세금·연금·부동산·복지·노동 정책, 대통령실·국회·헌재·대법원·특검의 중대 결정, 한미·관세·외교·안보 빅이슈, 여야 정면 충돌 핵심 쟁점(찬반 근거가 뚜렷해 시청자 토론이 활발한 주제)을 최우선 선택하세요.
  3) **지루하거나 지엽적인 기사 절대 제외:** 특정 대학 학생총회·성명서, 지자체 단순 행사·MOU·수상, 지역구 단발 소식, 실질 변화 없는 대변인 말싸움 논평은 고르지 마세요!
  4) 반드시 서로 다른 언론사 그룹 2곳 이상이 같은 사안을 다룬 경우를 선택하세요(연합뉴스+연합뉴스TV처럼 같은 계열사는 1곳으로 취급).`
    : theme === "daily-life"
      ? "- 일상 테마는 물가·지원금·교통비·생활제도·환급·건강 등 일반 시청자의 지갑과 출근길에 당장 도움이 되는 기사를 최우선 선택하세요. 같은 사안이 1건뿐이면 [번호] 1개만 넣으세요."
      : "- IT 테마(조코딩 쇼츠 스타일)는 GeekNews·AI타임스·TechCrunch 등에서 실제 출시·데모·실무 활용 가치가 뚜렷한 기사를 최우선 선택하세요. 같은 발표가 1건뿐이면 [번호] 1개만 넣으세요."
}
JSON으로만 응답:
{
  "selectedTopic": "선정된 핵심 주제 한 줄",
  "selectedReason": "선정 이유",
  "articleIndices": [1, 4],
  "top3Summary": [
    { "rank": 1, "title": "...", "whyViral": "..." },
    { "rank": 2, "title": "...", "whyViral": "..." },
    { "rank": 3, "title": "...", "whyViral": "..." }
  ]
}

기사 목록:
${JSON.stringify(compactArticles, null, 2)}`;

  const pass1Res = await callChatCompletion({
    baseUrl: config.baseUrl,
    apiKey: config.apiKey,
    model: config.model,
    systemPrompt: `당신은 뉴스 큐레이터입니다. 아래 규칙을 따르세요.\n${curatorSkill}`,
    userPrompt: pass1Prompt,
  });

  const selection = extractJsonObject(pass1Res.content);
  const pickedIndices = Array.isArray(selection.articleIndices)
    ? selection.articleIndices.filter((n) => Number.isInteger(n) && n >= 1 && n <= articles.length)
    : [1];
  const pickedArticles = (pickedIndices.length > 0 ? pickedIndices : [1])
    .slice(0, 3)
    .map((n) => articles[n - 1]);

  console.log(`  [ENRICH] Fetching full article text, original photos & official source links for ${pickedArticles.length} articles...`);
  const {
    articles: enrichedArticles,
    searchGrounding,
    sourceMedia,
    officialUrls,
  } = await enrichArticles(
    pickedArticles,
    selection.selectedTopic || pickedArticles[0]?.title || ""
  );
  const fullBodyCount = enrichedArticles.filter((a) => a.hasFullBody).length;
  console.log(
    `  [ENRICH] Full body=${fullBodyCount}/${enrichedArticles.length}, SourceMedia=${sourceMedia.length} (OfficialPages=${officialUrls.length}), SearchGrounding=${searchGrounding ? "YES" : "NO"}`
  );

  const dateMatch = String(dateStr).match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  const krMonthDay = dateMatch ? `${Number(dateMatch[2])}월 ${Number(dateMatch[3])}일` : "오늘";

  const originalMediaSummary =
    sourceMedia.length > 0
      ? `확보된 실제 원본 사진/공식 시연 영상 총 ${sourceMedia.length}건:\n` +
        sourceMedia
          .slice(0, 5)
          .map((m, idx) => `  ${idx + 1}) [${m.kind.toUpperCase()}] ${m.credit} — ${m.alt || "원본 자료"}`)
          .join("\n")
      : "확보된 원본 사진/영상 0건 (모든 본론 씬을 원문 형광펜·스펙 보드·VS 비교 카드로 구성하세요)";

  // PASS 2: 8AM 5-scene storyboard (25~35s) — docs/DESIGN_SYSTEM.md
  const systemPrompt = [
    "당신은 매일 아침 8시, 내 돈·일상 바뀌는 뉴스만 30초로 정리하는 8AM(@8am_newsletter)의 수석 편집장입니다.",
    "아래 2개 Skill 규칙을 100% 준수하여, 제공된 기사 원문 전체에서 구체적인 스펙·요금제·메뉴명·수치·실제 시연/사례·공식 발언·경쟁 비교를 빠짐없이 뽑아 **정확히 5개 씬(s1~s5), 총 길이 25~35초(공백 제외 총 150~210자)**의 스토리보드 JSON을 작성하세요. 첫 2초에 결론·숫자·갈등 중 하나가 반드시 나와야 합니다.",
    "실제 제품 화면·공식 시연 영상이 확보된 씬은 visualMode: 'media'로 보여주고, 나머지 씬은 억지 그림 대신 'article-highlight'(원문 형광펜) · 'spec-board'(핵심 스펙 3단 팝인) · 'compare-card'(VS 비교)를 교차 배치해 글과 실제 화면이 어우러져 쉽게 이해되게 만드세요.",
    "반드시 순수 JSON 객체 1개만 반환하세요.",
    "\n--- [STYLE PLAYBOOK: just-1min-style] ---\n" + styleSkill,
    "\n--- [DIRECTOR SKILL] ---\n" + directorSkill,
  ].join("\n");

  const recommendedMediaSlots = Math.min(4, Math.max(1, sourceMedia.length));

  const captionGuideByTheme =
    theme === "politics"
      ? `    - [정치·시사 '영상 안 봐도 완벽 이해되는' 상세 브리핑 양식 — 목표 250~420자]
      1줄) 첫 줄 훅(22~36자, '더 보기' 전 영역): 핵심 쟁점 요약/질문 + 끝 이모지 1개(⚖️)
      2줄) 빈 줄 + 2~3문장 친근하고 담백한 도입: 오늘 누가·언제·무엇을 했는지 처음 접하는 사람도 상황 전체를 바로 파악할 수 있게 쉽게 요약
      3단) 빈 줄 + 4단 체크박스 상세 브리핑 (각 항목 사이 빈 줄 필수, 항목마다 '-' 하위 불릿 2줄씩 구체적 수치·날짜·발언·주체 포함!):
           ☑️ 1. 무슨 일인가요? (핵심 배경·경위)\\n- [사건이 벌어진 계기, 날짜·기관·핵심 수치 1~2문장]\\n- [왜 지금 논란/이슈가 됐는지 맥락 1문장]\\n\\n☑️ 2. 찬성 · 추진 측 입장\\n- [추진 측 주체 명시 + 핵심 논리와 기대 효과 1~2문장]\\n- [원문에 나온 구체적 발언이나 수치 근거 1문장]\\n\\n☑️ 3. 반대 · 우려 측 입장\\n- [반대 측 주체 명시 + 핵심 비판·우려 근거 1~2문장]\\n- [원문에 나온 구체적 반박이나 문제 제기 사례 1문장]\\n\\n☑️ 4. 앞으로 어떻게 되나요? (일정 · 파장)\\n- [향후 국회·헌재·정부 일정이나 국민 생활·경제에 미칠 실질 영향 1~2문장]
      4단) 빈 줄 + 단일 참여 CTA 1줄: "이진 선택 질문 1줄 + 내일 아침 8시 팔로우 약속 1줄"
      5단) 출처: 언론사1 · 언론사2`
      : theme === "daily-life"
        ? `    - [일상·생활 '영상 안 봐도 다 챙기는' 상세 가이드 양식 — 목표 250~420자]
      1줄) 첫 줄 훅(22~36자, '더 보기' 전 영역): 지갑·일상 직결 훅 ("모르면 진짜 손해예요 💸" / "이번 달부터 크게 바뀌어요 📌")
      2줄) 빈 줄 + 2~3문장 친근한 공감 구어체: 무슨 제도가/이슈가 왜 중요한지 처음 보는 사람도 바로 이해되게 요약
      3단) 빈 줄 + 4단 체크박스 상세 정리 (항목 사이 빈 줄, 항목마다 구체 조건·금액·기한·방법 2줄씩!):
           ☑️ 1. 핵심 내용 (무엇이 바뀌나요?)\\n- [구체적 변경 사항·금액·혜택 1~2문장]\\n- [기존과 달라진 점 비교 1문장]\\n\\n☑️ 2. 대상과 기간\\n- [누가 해당되는지 정확한 조건 1문장]\\n- [신청 기간·시행일 등 중요 날짜 1문장]\\n\\n☑️ 3. 신청 방법 · 실생활 꿀팁\\n- [어디서 어떻게 신청/대처하는지 구체 절차 1~2문장]\\n\\n☑️ 4. 주의할 점\\n- [놓치기 쉬운 예외 조건이나 유의사항 1문장]
      4단) 빈 줄 + 단일 저장/공유 CTA 1줄: "이진 선택 질문 1줄 + 내일 아침 8시 팔로우 약속 1줄"
      5단) 출처: 언론사명`
        : `    - [IT·조코딩 스타일 '영상 안 봐도 이해되는' 상세 브리핑 양식 — 목표 250~420자]
      1줄) 첫 줄 훅(22~36자, '더 보기' 전 영역): 파격적 결과/업데이트 1줄 + 끝 이모지 1개(👀 또는 ⚡)
      2줄) 빈 줄 + 2~3문장 친근한 실무자 구어체: 어떤 회사에서 무엇을 내놨고 왜 화제인지 쉽게 소개
      3단) 빈 줄 + 4단 체크박스 상세 정리 (항목 사이 빈 줄, 항목마다 구체 기능·요금·활용법 2줄씩!):
           ☑️ 1. 무엇이 나왔나요?\\n- [출시 기능/제품의 핵심 작동 방식과 쉬운 비유 1~2문장]\\n\\n☑️ 2. 구체 스펙 · 요금제\\n- [무료/유료 가격, 지원 OS/기기, 성능 수치 1~2문장]\\n\\n☑️ 3. 기존 대비 달라진 점\\n- [경쟁 제품이나 이전 버전과의 체감 차이 1~2문장]\\n\\n☑️ 4. 실무 활용 팁\\n- [당장 어디에 써먹으면 좋은지 구체 사례 1~2문장]
      4단) 빈 줄 + 단일 저장 CTA 1줄: "이진 선택 질문 1줄 + 내일 아침 8시 팔로우 약속 1줄"
      5단) 출처: 언론사명 · 공식 블로그`;

  const userPrompt = `오늘 날짜: ${dateStr} (${krMonthDay})
테마: ${theme}
선정 주제: ${selection.selectedTopic || ""}

${originalMediaSummary}

반드시 지켜야 할 8AM 5씬 공식 (총 25~35초 · 공백 제외 총 150~210자 · 전 씬 layout: "media"):
1. **정확히 5개 씬(s1~s5), 총 길이 25~35초(40초 절대 초과 금지), 모든 씬 \`"layout": "media"\`**로 구성하세요.
2. **상단 대형 2줄 헤드라인(\`headlineTop\`, \`headlineBottom\`)**: 각 줄 7~12자. 설명문이 아니라 충돌문으로 쓰세요. 질문·인용·반격·금액 중 하나가 반드시 들어가고, 날짜·"오늘의 뉴스" 문구는 금지입니다.
3. **시각 모드 교차 배치 (\`visualMode\` + \`sourceMediaIndex\` 필수 지정 — 원본 사진/영상 최대 활용!):**
   - 확보된 실제 원본 자료가 ${sourceMedia.length}건이므로, \`s1~s4\` 중 **반드시 ${recommendedMediaSlots}개 씬(예: s1${recommendedMediaSlots >= 2 ? ", s3" : ""}${recommendedMediaSlots >= 3 ? ", s4" : ""}${recommendedMediaSlots >= 4 ? ", s5" : ""})을 \`"visualMode": "media"\`**로 지정하고, 위 원본 자료 번호 중 내용과 가장 잘 맞는 번호를 \`"sourceMediaIndex": 1\`(1부터 시작, 씬 간 중복 금지)로 매칭하세요!
   - 나머지 1~2개 본론 씬에는 내용에 가장 잘 어울리는 에디토리얼 카드를 교차 지정하세요:
     * **\`"article-highlight"\`** (최소 1개 씬 필수!): 저작권 공정 이용(단문 인용) 원칙에 따라 원문 핵심 1문장 이내(\`articleExcerpt\`, 반드시 **70자 이하**)만 짧게 인용하고, 형광펜으로 칠할 핵심 구절(\`highlightQuote\`, \`articleExcerpt\` 안에 정확히 포함)을 지정하세요. 모든 나레이션과 본문은 기사 원문을 복제하지 말고 완전히 새로운 문장으로 재서술하세요!
     * **\`"spec-board"\`**: 대형 수치(\`statValue\`, \`statLabel\`) + 한눈에 읽히는 핵심 포인트 3개(\`visualBullets\`, 각 12~26자)
     * **\`"compare-card"\`**: 기존 vs 변화 또는 찬성 vs 반대 비교(\`compareLeft: { label, value }\`, \`compareRight: { label, value }\`)
4. **s1 (\`"role": "hook"\`, 2~3초, 1문장 — 결론 먼저):** 대사(\`narration\`)는 날짜 인사 없이 결론·숫자·갈등 중 하나로 바로 시작하세요. 예: "대법원장 탄핵, 헌재가 멈췄습니다." / "월급은 그대로인데 세금만 40만 원 늘어납니다." (공백 제외 18~32자, "[날짜] 오늘의 뉴스" 형식 절대 금지)
5. **s2 (\`"role": "${theme === "politics" ? "fact" : "case"}"\`, 6~8초, 1~2문장 · 공백 제외 35~50자 — 무슨 일):** 누가·언제·무엇을 했는지 쉬운 말로 설명하세요.
6. **s3 (\`"role": "${theme === "politics" ? "pro" : "feature"}"\`, 6~8초, 1~2문장 · 공백 제외 35~50자 — 숫자·영향):** 시청자가 얻거나 잃는 금액·비율·일정 등 핵심 숫자를 반드시 포함하세요. 돈·정책 뉴스는 전후 비교(예: "월 20만 원에서 40만 원으로")를 쓰세요.
7. **s4 (\`"role": "${theme === "politics" ? "con" : "compare"}"\`, 6~8초, 1~2문장 · 공백 제외 35~50자 — 찬반·반대 측):** 반대·우려 측 핵심 근거를 출처 귀속 화법으로 한 줄로 정리하세요.
8. **s5 (\`"role": "cta"\`, 3~4초, 1문장 — 아웃트로):** 이진 선택 질문으로 마무리하세요. 예: "절차 문제일까요, 발목잡기일까요?" ("좋아요 눌러주세요", "저장해 두세요" 금지) 함께 \`outroQuestion\`(같은 질문)과 \`nextDecision\`("내일 아침 8시, ○○ 결과부터 알려줄게요." 형식, 다음 결정 시점 포함)을 채우세요.
10. **대사-자막 100% 일치 & 자연스러운 숫자 표기:** \`subtitles\`는 \`narration\`을 임의로 줄이거나 생략하지 말고 **모든 단어를 빠짐없이 순서대로** 2~3어절(6~13자, \`highlight\` 정확 포함) 청크로 쪼개세요. 숫자·해상도·단위는 "칠십이피", "사에서"처럼 한글로 풀지 말고 반드시 **\`720p\`, \`4초에서 30초\`, \`3배\`**처럼 자연스럽게 표기하세요.
11. **릴스·숏츠 본문(\`caption\`) — 트립고잉 캡션 공식 (200~340자):** 첫 문장 핵심 사실+이모지 1개, 본문 3~4문장 구어체 존댓말("~인데요"), 이진 선택 질문 1줄, 끝은 ☑️, 빈 줄 뒤 "📸 출처". 해시태그는 캡션에 넣지 마세요.
    - **핵심 원칙:** 첫 줄은 표지 제목과 다른 각도의 질문/숫자(두 번째 커버). 본문은 핵심 3줄 이내로 짧게 쓰고, 영상 내용을 캡션에 전부 옮기지 마세요(시청 이유를 남깁니다). 끝줄은 이진 선택 질문 + "내일 아침 8시, ○○ 결과부터 알려줄게요. 놓치기 싫다면 팔로우"로 마무리하세요. 저장/공유 구걸 문구 금지.
    - AI 상투어("전격 공개", "1분 만에 확인하세요", "혁신적인 변화", "패러다임을 바꿀"), 딱딱한 보도자료 문어체, 난잡한 이모지 도배(🚀🔥✨) 절대 금지!
    - 인스타 검색에 잘 걸리는 핵심 키워드를 문맥에 자연스럽게 녹이고, 해시태그는 4~5개만 깔끔히 정리하세요.
${captionGuideByTheme}
${
  theme === "politics"
    ? "12. 정치 테마는 sources에 서로 다른 언론사 그룹 2곳 이상(연합뉴스+연합뉴스TV 중복 불가)을 기입하고, s3(찬성 측)와 s4(반대 측)에 출처 귀속 화법을 적용하세요."
    : ""
}

출력 JSON 형식:
{
  "storyboard": {
    "theme": "${theme}",
    "slug": "english-kebab-case-slug",
    "date": "${dateStr}",
    "categoryBadge": "8AM · ${theme === "politics" ? "정치·경제" : theme === "daily-life" ? "생활·돈" : "IT"}",
    "headline": "핵심 타이틀 (24자 이내)",
    "headlineTop": "상단 1줄 충돌 헤드라인 (7~12자)",
    "headlineBottom": "상단 2줄 강조 헤드라인 (7~12자)",
    "voice": "ko-KR-SunHiNeural",
    "voiceRate": "${theme === "politics" ? "+8%" : "+10%"}",
    "sources": ["언론사1", "언론사2"],
    "caption": "핵심 사실 첫 문장.⚖️ 배경과 숫자를 3~4문장으로 설명하는데요. 이진 선택 질문일까요?☑️\n\n📸 언론사1 · 언론사2",
    "outroQuestion": "절차 문제일까요, 발목잡기일까요?",
    "nextDecision": "내일 아침 8시, 헌재 첫 변론 결과부터 알려줄게요.",
    "hashtags": ["#해시태그1", "#해시태그2"],
    "reviewNotes": ["검수 포인트 1", "검수 포인트 2"],
    "scenes": [
      {
        "id": "s1",
        "layout": "media",
        "visualMode": "media",
        "role": "hook",
        "kicker": "오늘의 핵심",
        "visualTitle": "대표 화면 1줄 제목",
        "mediaQuery": "specific english keywords",
        "narration": "결론·숫자·갈등으로 바로 시작하는 훅 문장.",
        "subtitles": [
          { "text": "대사 그대로", "highlight": "강조단어" },
          { "text": "2~3어절씩", "highlight": "숫자" }
        ]
      },
      {
        "id": "s2",
        "layout": "media",
        "visualMode": "article-highlight",
        "role": "${theme === "politics" ? "fact" : "case"}",
        "kicker": "${theme === "politics" ? "구체적 경위" : "핵심 배경"}",
        "visualTitle": "원문 기사 핵심 제목",
        "caseDetail": "원문 기반 구체적 요약 1줄",
        "articleExcerpt": "원문 기사에서 발췌한 실제 핵심 문장 1~2줄 (50~110자)",
        "highlightQuote": "articleExcerpt 안에 정확히 포함된 형광펜 강조 핵심 구절",
        "articleSourceLabel": "언론사명",
        "statValue": "핵심수치(선택)",
        "statLabel": "수치설명(선택)",
        "narration": "2~3문장의 구체적이고 쉬운 배경 설명",
        "subtitles": [
          { "text": "대사 그대로 2~3어절", "highlight": "강조단어" }
        ]
      },
      {
        "id": "s3",
        "layout": "media",
        "visualMode": "${recommendedMediaSlots >= 2 ? "media" : "spec-board"}",
        "role": "${theme === "politics" ? "pro" : "feature"}",
        "kicker": "구체적 스펙",
        "visualTitle": "핵심 작동 방식 및 스펙",
        "caseDetail": "요금제·메뉴명·지원 조건 요약",
        "statValue": "핵심수치",
        "statLabel": "수치설명",
        "visualBullets": ["핵심 포인트 1", "핵심 포인트 2", "핵심 포인트 3"],
        "narration": "2~3문장의 구체적 작동 방식·스펙 설명",
        "subtitles": [
          { "text": "대사 그대로 2~3어절", "highlight": "강조단어" }
        ]
      },
      {
        "id": "s4",
        "layout": "media",
        "visualMode": "${recommendedMediaSlots >= 3 ? "media" : "compare-card"}",
        "role": "${theme === "politics" ? "con" : "compare"}",
        "kicker": "실제 사례 · 비교",
        "visualTitle": "기존 방식 VS 새 변화",
        "caseDetail": "실제 시연·비교 요약",
        "compareLeft": { "label": "기존 방식", "value": "구체적 기존 한계" },
        "compareRight": { "label": "새 기능 도입", "value": "구체적 변화·사례" },
        "narration": "반대·우려 측 핵심 근거 한 줄",
        "subtitles": [
          { "text": "대사 그대로 2~3어절", "highlight": "강조단어" }
        ]
      },
      {
        "id": "s5",
        "layout": "media",
        "visualMode": "compare-card",
        "role": "cta",
        "kicker": "내일 결정",
        "visualTitle": "이진 선택 질문",
        "narration": "절차 문제일까요, 발목잡기일까요?",
        "subtitles": [
          { "text": "절차 문제일까요,", "highlight": "절차" },
          { "text": "발목잡기일까요?", "highlight": "발목잡기" }
        ]
      }
    ]
  }
}

수집된 원문 기사 자료:
${JSON.stringify(enrichedArticles, null, 2)}

${
  searchGrounding
    ? `구글 실시간 검색 팩트 조사 자료 (구체적 배경·실제 사례·수치 — 반드시 적극 활용하세요):
${searchGrounding.dossier}`
    : ""
}

참고용 동일 테마 주변 헤드라인 (교차검증용):
${JSON.stringify(compactArticles.slice(0, 12), null, 2)}`;

  console.log(`  [PASS 2] Generating 8AM 5-scene storyboard (25~35s)...`);
  const pass2Res = await callChatCompletion({
    baseUrl: config.baseUrl,
    apiKey: config.apiKey,
    model: config.model,
    systemPrompt,
    userPrompt,
  });

  const parsed = extractJsonObject(pass2Res.content);
  const storyboard = parsed.storyboard || parsed;

  if (!storyboard || !Array.isArray(storyboard.scenes) || storyboard.scenes.length === 0) {
    throw new Error("Generated storyboard JSON is missing `scenes`.");
  }

  storyboard.theme = theme;
  storyboard.date = dateStr;
  storyboard.slug = slugify(storyboard.slug, `${theme}-${dateStr}`);
  storyboard.sourceUrls = [...new Set([...officialUrls, ...enrichedArticles.map((a) => a.url).filter(Boolean)])];
  storyboard.sourceMedia = sourceMedia;

  // Enforce 8AM 5-scene structure & defensive field normalization
  storyboard.scenes = storyboard.scenes.slice(0, 5).map((s, idx) => ({
    ...s,
    id: s.id || `s${idx + 1}`,
    layout: "media",
    narration:
      s.narration ||
      s.inText ||
      s.script ||
      (Array.isArray(s.subtitles) ? s.subtitles.map((c) => c.text).join(" ") : ""),
  }));

  // Run deterministic '1분만' Harness Gate with auto-fix
  let harnessReport = validateHarness(storyboard, { autoFix: true });
  if (!harnessReport.passed) {
    console.warn("  [HARNESS] First draft failed checks, running 1-shot auto-repair...");
    console.warn(formatHarnessReport(harnessReport));
    try {
      const repairRes = await callChatCompletion({
        baseUrl: config.baseUrl,
        apiKey: config.apiKey,
        model: config.model,
        systemPrompt,
        userPrompt: `아래 스토리보드 JSON이 '1분만' 하네스 검증에서 실패했습니다.
실패 항목만 정확히 수정해서 완전한 { "storyboard": { ... } } JSON을 다시 반환하세요.

검증 실패 리포트:
${formatHarnessReport(harnessReport)}

기존 스토리보드:
${JSON.stringify(storyboard, null, 2)}`,
      });
      const repaired = extractJsonObject(repairRes.content);
      const nextSb = repaired.storyboard || repaired;
      if (nextSb && Array.isArray(nextSb.scenes) && nextSb.scenes.length > 0) {
        nextSb.theme = theme;
        nextSb.date = dateStr;
        nextSb.slug = storyboard.slug;
        nextSb.sourceUrls = storyboard.sourceUrls;
        nextSb.sourceMedia = storyboard.sourceMedia;
        nextSb.scenes = nextSb.scenes.slice(0, 5).map((s, idx) => ({
          ...s,
          id: s.id || `s${idx + 1}`,
          layout: "media",
          narration: s.narration || s.inText || s.script || "",
        }));
        Object.assign(storyboard, nextSb);
        harnessReport = validateHarness(storyboard, { autoFix: true });
      }
    } catch (err) {
      console.warn(`  [WARN] Auto-repair skipped (${err.message}), keeping auto-fixed draft.`);
    }
  }
  console.log(formatHarnessReport(harnessReport));

  if (theme === "politics" && (!Array.isArray(storyboard.sources) || storyboard.sources.length < 2)) {
    throw new Error(
      `정치 스토리보드 교차검증 실패: sources가 2개 미만입니다 (${JSON.stringify(storyboard.sources)}).`
    );
  }

  const briefDir = path.resolve(process.cwd(), "data", "briefs", dateStr);
  fs.mkdirSync(briefDir, { recursive: true });
  const curatedPath = path.join(briefDir, `curated-${theme}.json`);
  fs.writeFileSync(
    curatedPath,
    JSON.stringify(
      {
        theme,
        date: dateStr,
        provider: config.provider,
        model: config.model,
        selectedTopic: selection.selectedTopic || storyboard.headline,
        selectedReason: selection.selectedReason || "",
        top3Summary: selection.top3Summary || [],
        enrichedArticles: enrichedArticles.map((a) => ({
          title: a.title,
          source: a.source,
          url: a.url,
          hasFullBody: a.hasFullBody,
        })),
        usage: { pass1: pass1Res.usage, pass2: pass2Res.usage },
      },
      null,
      2
    ),
    "utf8"
  );

  const sbDir = path.resolve(process.cwd(), "data", "storyboards", dateStr);
  fs.mkdirSync(sbDir, { recursive: true });
  const storyboardPath = path.join(sbDir, `${theme}-${storyboard.slug}.json`);
  fs.writeFileSync(storyboardPath, JSON.stringify(storyboard, null, 2), "utf8");

  console.log(`[CURATE:${theme}] Selected: "${storyboard.headline}" (${storyboard.scenes.length} scenes)`);
  console.log(`[CURATE:${theme}] Storyboard saved -> ${storyboardPath}`);

  return {
    storyboardPath,
    curatedPath,
    storyboard,
    selectedTopic: selection.selectedTopic || storyboard.headline,
    pickedUrls: pickedArticles.map((a) => a.url).filter(Boolean),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
  const themeIdx = args.indexOf("--theme");
  const rawIdx = args.indexOf("--raw");
  const dateIdx = args.indexOf("--date");

  const theme = themeIdx !== -1 ? args[themeIdx + 1] : "ai-tech";
  const rawPath = rawIdx !== -1 ? args[rawIdx + 1] : null;
  const dateStr = dateIdx !== -1 ? args[dateIdx + 1] : getTodayStr();

  curateAndGenerateStoryboard({ theme, dateStr, rawPath, dryRun }).catch((err) => {
    console.error(`[ERROR] ${err.message}`);
    process.exit(1);
  });
}
