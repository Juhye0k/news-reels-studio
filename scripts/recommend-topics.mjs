#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import {
  getTodayStr,
  loadDotEnv,
  loadRecentPublishedHistory,
} from "./curate-and-script.mjs";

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
    const res = await fetch("https://generativelanguage.googleapis.com/v1beta/openai/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.3,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
      }),
    });
    if (res.status === 429 || res.status >= 500) {
      lastErr = new Error(`HTTP ${res.status}`);
      continue;
    }
    if (!res.ok) {
      throw new Error(`Gemini error HTTP ${res.status}: ${(await res.text()).slice(0, 260)}`);
    }
    const data = await res.json();
    const content = data?.choices?.[0]?.message?.content;
    if (content) return extractJsonObject(content);
  }
  throw lastErr || new Error("Gemini call failed");
}

async function main() {
  loadDotEnv();
  const args = process.argv.slice(2);
  const themeIdx = args.indexOf("--theme");
  const theme = themeIdx !== -1 ? args[themeIdx + 1] : (process.env.DAILY_THEMES || "politics").split(",")[0].trim();
  const pickIdx = args.indexOf("--pick");
  const pickNum = pickIdx !== -1 ? Number(args[pickIdx + 1]) : null;
  const skipFetch = args.includes("--skip-fetch");
  const shouldUpload = args.includes("--upload");
  const dateStr = getTodayStr();
  const recPath = path.resolve(process.cwd(), "data", "briefs", dateStr, `recommended-${theme}.json`);

  if (Number.isInteger(pickNum) && pickNum >= 1 && fs.existsSync(recPath)) {
    const saved = JSON.parse(fs.readFileSync(recPath, "utf8").replace(/^\uFEFF/, ""));
    const chosen = (saved.topics || []).find((t) => Number(t.rank) === pickNum) || saved.topics?.[pickNum - 1];
    if (!chosen) {
      throw new Error(`추천 번호 ${pickNum}번을 찾을 수 없습니다. 먼저 'npm run topics'를 실행하세요.`);
    }
    console.log(`\n🎯 선택된 소재 #${pickNum}: ${chosen.hookTitle}`);
    const runArgs = ["scripts/run-daily.mjs", "--theme", theme, "--count", "1", "--skip-fetch", "--topic", chosen.topic];
    if (shouldUpload) runArgs.push("--upload");
    const res = spawnSync(process.execPath, runArgs, { stdio: "inherit" });
    process.exit(res.status ?? 1);
  }

  if (!skipFetch) {
    const fetchRes = spawnSync(process.execPath, ["scripts/fetch-news.mjs", "--theme", theme], {
      stdio: "inherit",
    });
    if (fetchRes.status !== 0) {
      throw new Error("fetch-news.mjs failed");
    }
  }

  const rawPath = path.resolve(process.cwd(), "data", "briefs", dateStr, `raw-${theme}.json`);
  const raw = JSON.parse(fs.readFileSync(rawPath, "utf8").replace(/^\uFEFF/, ""));
  const articles = (raw.items || []).slice(0, 40).map((a, idx) => ({
    idx: idx + 1,
    title: a.title,
    source: a.source,
    multiOutletCount: a.multiOutletCount || 1,
    isTrending: Boolean(a.isTrending),
    directFullArticle: !/news\.google\.com/i.test(a.url || ""),
    summary: a.summary,
  }));

  const recent = loadRecentPublishedHistory(7).map((h) => h.headline || h.topic).filter(Boolean);

  const systemPrompt =
    "당신은 한국 정치·시사 1분 쇼츠/릴스 수석 기획 PD입니다. 편향 없이 중립적으로, 한국 대중이 가장 관심을 갖고 클릭·토론할 전국구 정치 이슈 TOP 5를 골라 순수 JSON으로만 반환하세요.";
  const userPrompt = `오늘 날짜: ${dateStr}, 테마: ${theme}
아래 기사 목록에서 오늘 유튜브 쇼츠·인스타 릴스로 조회수와 댓글 토론 반응이 가장 좋을 **서로 다른 TOP 5 주제**를 추천하세요.

선정 규칙:
1) multiOutletCount >= 2 또는 isTrending: true처럼 여러 언론사가 동시에 보도하는 전국구 핵심 정치 이슈 최우선!
2) 국민 지갑·생활(세금·연금·부동산·복지·노동법안), 대통령실·국회·헌재·대법원·특검 중대 결정, 외교·관세·안보, 여야 핵심 정면 충돌 쟁점(양측 근거가 뚜렷한 주제) 우선!
3) 특정 대학 내부 행사, 지자체 단순 행사·MOU·수상, 실질 내용 없는 말싸움 논평은 제외!
4) 각 주제는 중립적·균형 잡힌 시각으로 찬성/추진 측 vs 반대/우려 측 쟁점을 1줄로 요약!
${recent.length > 0 ? `5) 최근 7일 이미 다룬 주제 제외: ${recent.join(" / ")}` : ""}

JSON 형식:
{
  "topics": [
    {
      "rank": 1,
      "topic": "핵심 사안명 (20자 내외)",
      "hookTitle": "쇼츠 3초 훅 제목 (28자 이내)",
      "whyViral": "사람들이 클릭하고 댓글 달 이유 1줄",
      "balancePoint": "찬성/추진 측 vs 반대/우려 측 핵심 대립 1줄",
      "outlets": ["언론사1", "언론사2"]
    }
  ]
}

기사 목록:
${JSON.stringify(articles, null, 2)}`;

  const result = await callGeminiJson(systemPrompt, userPrompt);
  const topics = Array.isArray(result.topics) ? result.topics.slice(0, 5) : [];

  fs.mkdirSync(path.dirname(recPath), { recursive: true });
  fs.writeFileSync(recPath, JSON.stringify({ date: dateStr, theme, topics }, null, 2), "utf8");

  console.log(`\n================================================================`);
  console.log(` 🔥 오늘의 정치 화제 소재 추천 TOP ${topics.length} (${dateStr})`);
  console.log(`================================================================`);
  for (const t of topics) {
    console.log(`\n[${t.rank}번] ${t.hookTitle}`);
    console.log(`  • 핵심 사안 : ${t.topic}`);
    console.log(`  • 화제 이유 : ${t.whyViral}`);
    console.log(`  • 양측 쟁점 : ${t.balancePoint}`);
    console.log(`  • 보도 언론 : ${(t.outlets || []).join(", ")}`);
  }
  console.log(`\n👉 마음에 드는 번호 바로 제작+업로드: npm run make:topic -- 1 --upload\n`);
}

main().catch((err) => {
  console.error(`[topics] ERROR: ${err.message}`);
  process.exit(1);
});
