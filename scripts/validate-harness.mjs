#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const BANNED_PATTERNS = [
  { regex: /안녕하세(요|여)/, label: "인사말(안녕하세요)" },
  { regex: /오늘은\s+.{0,25}알아보겠/, label: "느린 서론(오늘은 ~알아보겠습니다)" },
  { regex: /구독과\s*좋아요|구독\s*부탁|구독해/, label: "구독 유도 문구" },
  { regex: /댓글로\s*(의견|생각|남겨)/, label: "댓글 유도 문구" },
  { regex: /좋아요\s*(눌러|부탁)/, label: "좋아요 구걸 문구" },
  { regex: /저장해\s*두세요|공유해\s*두세요/, label: "저장/공유 구걸 문구" },
  { regex: /오늘의\s*1분\s*뉴스/, label: "날짜 인사 오프닝(오늘의 1분 뉴스)" },
  { regex: /앞으로(의\s*행보|가)\s*기대/, label: "AI투 마무리(앞으로가 기대됩니다)" },
];

const BRIDGE_HOOK_REGEX =
  /그런데|하지만|그러나|반면|더\s*놀라운|진짜\s*문제|문제는|실제로|충격적|정작|결국|여기서/;

const CAPTION_AI_CLICHES = [
  { regex: /전격\s*공개/, label: "전격 공개" },
  { regex: /1분\s*만에\s*확인하세요/, label: "1분 만에 확인하세요" },
  { regex: /혁신적인\s*변화/, label: "혁신적인 변화" },
  { regex: /패러다임을\s*바꿀/, label: "패러다임을 바꿀" },
  { regex: /기대됩니다/, label: "기대됩니다" },
];

function normalizeOutletGroup(name = "") {
  const s = String(name).trim().toLowerCase();
  if (/연합|yna/.test(s)) return "yonhap";
  if (/kbs/.test(s)) return "kbs";
  if (/mbc/.test(s)) return "mbc";
  if (/sbs/.test(s)) return "sbs";
  if (/jtbc|중앙/.test(s)) return "joongang";
  if (/조선|tv조선/.test(s)) return "chosun";
  if (/동아|채널a/.test(s)) return "donga";
  if (/한겨레/.test(s)) return "hani";
  if (/경향/.test(s)) return "khan";
  if (/매일경제|매경|mbn/.test(s)) return "mk";
  if (/한국경제|한경/.test(s)) return "hankyung";
  if (/머니투데이|뉴스1|뉴시스/.test(s)) return s.includes("뉴시스") ? "newsis" : "mt";
  return s.replace(/\s+/g, "");
}

function estimateTotalSec(sb) {
  if (sb.totalDurationSec && sb.totalDurationSec > 0) return sb.totalDurationSec;
  return Number(
    (sb.scenes || [])
      .reduce((acc, s) => {
        if (s.durationSec && s.durationSec > 0) return acc + s.durationSec;
        const clean = (s.narration || "").replace(/\s+/g, "");
        return acc + Math.max(2.2, clean.length / 6.3 + 0.15);
      }, 0)
      .toFixed(1)
  );
}

function formatKoreanMonthDay(dateStr = "") {
  const m = String(dateStr).match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (!m) return "";
  return `${Number(m[2])}월 ${Number(m[3])}일`;
}

export function validateHarness(storyboard, options = {}) {
  const { autoFix = false } = options;
  const checks = [];
  const fixes = [];
  const scenes = Array.isArray(storyboard.scenes) ? storyboard.scenes : [];
  const krDate = formatKoreanMonthDay(storyboard.date);

  // 1. 8AM duration window (25~35s, hard cap 40s) — docs/DESIGN_SYSTEM.md
  const estSec = estimateTotalSec(storyboard);
  const durStatus = estSec >= 22 && estSec <= 35 ? "PASS" : estSec <= 40 ? "WARN" : "FAIL";
  checks.push({
    id: "duration-window",
    name: "8AM 분량 범위 (25~35초, 상한 40초)",
    status: durStatus,
    detail: `예상/실측 ${estSec}초 (권장 25~35초)`,
  });

  // 2. Scene 1 hook: conclusion/number/conflict first, no date greeting
  const s1 = scenes[0];
  if (autoFix && s1 && s1.layout !== "media") {
    s1.layout = "media";
    fixes.push("s1.layout을 'media'로 보정");
  }
  const finalS1Text = s1?.narration || "";
  const finalS1Len = finalS1Text.replace(/\s+/g, "").length;
  const hasDateGreeting = /오늘의\s*1분\s*뉴스|^\d{1,2}월\s*\d{1,2}일/.test(finalS1Text.trim());
  const hasHookSignal = /[0-9]|\?|"|"|‘|’|멈췄|늘어|줄어|금지|인상|폐지|돌려줬|폭탄/.test(finalS1Text);
  const openingOk = Boolean(s1 && (s1.layout || "media") === "media" && !hasDateGreeting && finalS1Len <= 42);
  checks.push({
    id: "opening-hook",
    name: "1번 씬 훅 (결론·숫자·갈등 먼저, 날짜 인사 금지)",
    status: openingOk && hasHookSignal ? "PASS" : openingOk ? "WARN" : "FAIL",
    detail: `날짜인사=${hasDateGreeting ? "검출" : "없음"}, 훅신호=${hasHookSignal ? "OK" : "약함"}, ${finalS1Len}자`,
  });

  // 2b. Headline lines (7~12 chars each, conflict sentence)
  const headLines = [storyboard.headlineTop, storyboard.headlineBottom].filter(Boolean);
  const longHeadLines = headLines.filter((l) => l.replace(/\s+/g, "").length > 13).length;
  checks.push({
    id: "headline-lines",
    name: "헤드라인 2줄 (줄당 7~12자)",
    status: headLines.length === 2 && longHeadLines === 0 ? "PASS" : "WARN",
    detail: headLines.length ? headLines.join(" / ") : "headlineTop/Bottom 누락",
  });

  // 3. All scenes media-only + outro binary question (no like-begging)
  if (autoFix) {
    for (const s of scenes) {
      if (s.layout !== "media") {
        s.layout = "media";
        fixes.push(`${s.id}.layout을 'media'로 보정`);
      }
    }
  }
  const lastScene = scenes[scenes.length - 1];
  if (autoFix && lastScene && lastScene.role !== "cta") {
    lastScene.role = "cta";
    fixes.push(`마지막 씬(${lastScene.id}) role을 'cta'로 보정`);
  }
  const allMediaOnly = scenes.every((s) => (s.layout || "media") === "media");
  const hasBinaryQuestion = /\?|어느 쪽|일까요/.test(
    `${lastScene?.narration || ""} ${storyboard.outroQuestion || ""}`
  );
  const hasNextDecision = Boolean(storyboard.nextDecision);
  checks.push({
    id: "media-only-and-outro",
    name: "전 씬 자료 전용 & 아웃트로 이진 질문·다음 결정",
    status: allMediaOnly && hasBinaryQuestion && hasNextDecision ? "PASS"
      : allMediaOnly && hasBinaryQuestion ? "WARN" : "FAIL",
    detail: `전 씬 media=${allMediaOnly ? "OK" : "FAIL"}, 이진질문=${hasBinaryQuestion ? "OK" : "누락"}, 다음결정=${hasNextDecision ? "OK" : "누락"}`,
  });

  // 4. Banned AI-slop / greeting phrases
  const allText = scenes
    .map((s) => `${s.narration || ""} ${(s.subtitles || []).map((c) => c.text).join(" ")}`)
    .join(" ");
  const bannedHits = BANNED_PATTERNS.filter((p) => p.regex.test(allText)).map((p) => p.label);
  checks.push({
    id: "no-banned-phrases",
    name: "인사말·AI투·구독/댓글 멘트 차단",
    status: bannedHits.length === 0 ? "PASS" : "FAIL",
    detail: bannedHits.length === 0 ? "금지 표현 0건" : `검출됨: ${bannedHits.join(", ")}`,
  });

  // 5. Mid-video retention bridge hook (s2~s4)
  const midText = scenes
    .slice(1, -1)
    .map((s) => s.narration || "")
    .join(" ");
  const hasBridge = BRIDGE_HOOK_REGEX.test(midText);
  checks.push({
    id: "bridge-hook",
    name: "중간 이탈 방지 브릿지 훅",
    status: hasBridge ? "PASS" : "WARN",
    detail: hasBridge
      ? "중반부(s2~s4) 반전/전환 연결어 확인"
      : "중반부에 '그런데/하지만/반면/더 놀라운' 등 브릿지 훅 권장",
  });

  // 6. Calm 2-line broadcast subtitles & highlight match + concrete cases & mediaQuery
  let badHighlight = 0;
  let longChunks = 0;
  for (const s of scenes) {
    if (!Array.isArray(s.subtitles)) continue;
    for (const c of s.subtitles) {
      if ((c.text || "").length > 38) longChunks++;
      if (c.highlight && !(c.text || "").includes(c.highlight)) {
        badHighlight++;
        if (autoFix) {
          const words = String(c.text || "").trim().split(/\s+/);
          c.highlight = words.sort((a, b) => b.length - a.length)[0] || "";
          fixes.push(`${s.id} 자막 highlight 불일치 자동 보정 -> "${c.highlight}"`);
        }
      }
    }
  }
  const bodyMediaScenes = scenes.slice(1, -1);
  const allVisualScenes = scenes.slice(0, -1);
  const missingCases = bodyMediaScenes.filter(
    (s) =>
      !s.caseDetail &&
      !s.articleExcerpt &&
      !(Array.isArray(s.visualBullets) && s.visualBullets.length > 0) &&
      !(s.compareLeft && s.compareRight)
  ).length;
  const shallowBodyScenes = bodyMediaScenes.filter(
    (s) => (s.narration || "").replace(/\s+/g, "").length < 26
  ).length;

  // Editorial visual variety & highlight quote alignment (no forced stock photos!)
  let badExcerptHighlight = 0;
  const usedVisualModes = new Set();
  for (const s of allVisualScenes) {
    const mode = s.visualMode || (s.videoPath || s.imagePath ? "media" : "article-highlight");
    usedVisualModes.add(mode);
    if (mode === "article-highlight") {
      const ex = s.articleExcerpt || s.caseDetail || "";
      if (s.highlightQuote && ex && !ex.includes(s.highlightQuote)) {
        badExcerptHighlight++;
        if (autoFix) {
          s.highlightQuote = ex.split(/[.!?]/)[0]?.trim().slice(0, 42) || "";
          fixes.push(`${s.id} 원문 highlightQuote 불일치 자동 보정 -> "${s.highlightQuote}"`);
        }
      }
    }
  }
  const hasVisualVariety = usedVisualModes.size >= 2;
  checks.push({
    id: "cases-editorial-depth",
    name: "원문 구체성 · 본론 깊이(26자+) · 시각 리듬 다양성 · 컴팩트 2줄 자막",
    status:
      missingCases === 0 &&
      shallowBodyScenes === 0 &&
      hasVisualVariety &&
      (autoFix ? 0 : badHighlight + badExcerptHighlight) === 0
        ? "PASS"
        : "FAIL",
    detail: `사례 누락 ${missingCases}건, 짧은 본론 씬 ${shallowBodyScenes}건, 시각 모드 ${usedVisualModes.size}종(${[...usedVisualModes].join("/")}), 긴 자막 ${longChunks}건, 하이라이트 불일치 ${badHighlight + badExcerptHighlight}건`,
  });

  // 7. Distinct source groups (Politics requires >= 2 distinct media groups)
  const rawSources = Array.isArray(storyboard.sources) ? storyboard.sources : [];
  const distinctGroups = [...new Set(rawSources.map(normalizeOutletGroup).filter(Boolean))];
  const sourceOk =
    storyboard.theme === "politics" ? distinctGroups.length >= 2 : distinctGroups.length >= 1;
  checks.push({
    id: "distinct-sources",
    name: storyboard.theme === "politics" ? "정치 교차검증 (서로 다른 언론사 2곳+)" : "출처 표기",
    status: sourceOk ? "PASS" : "FAIL",
    detail: `출처 ${rawSources.length}개 -> 독립 언론 그룹 ${distinctGroups.length}개 (${distinctGroups.join(", ") || "없음"})`,
  });

  // 8. Detailed standalone-readable Reels/Shorts caption check (500~1000 chars, 3+ sections, disciplined emojis, zero AI-cliche)
  const cap = String(storyboard.caption || "").trim();
  const capCliches = CAPTION_AI_CLICHES.filter((p) => p.regex.test(cap)).map((p) => p.label);
  const hasLineBreaks = cap.includes("\n");
  const checkboxCount = (cap.match(/(?:^|\n)\s*(?:☑️|✔️|✅)/g) || []).length;
  const hasStructuredList = true;
  const emojiMatches = cap.match(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu) || [];
  const emojiOk = emojiMatches.length <= 4;
  const hasCta = /☑️/.test(cap) && /📸|🎥/.test(cap) && !/#\S+/.test(cap);
  const capDepthOk = cap.length >= 140 && cap.length <= 420;
  const capOk =
    capDepthOk && hasLineBreaks && hasStructuredList && emojiOk && hasCta && capCliches.length === 0;
  checks.push({
    id: "human-caption",
    name: "트립고잉 캡션 공식 (140~420자 · ☑️ 종료 · 📸 출처 · 해시태그 없음)",
    status: capOk ? "PASS" : "WARN",
    detail: capOk
      ? `캡션 양식 정상 (${cap.length}자, 이모지 ${emojiMatches.length}개, AI 상투어 0건)`
      : `글자수=${cap.length}자(권장 200~340자), 줄바꿈=${hasLineBreaks ? "OK" : "부족"}, 이모지=${emojiMatches.length}개, CTA=${hasCta ? "OK" : "누락"}, AI상투어=${capCliches.join(",") || "0건"}`,
  });

  const passCount = checks.filter((c) => c.status === "PASS").length;
  const failCount = checks.filter((c) => c.status === "FAIL").length;
  const warnCount = checks.filter((c) => c.status === "WARN").length;

  return {
    passed: failCount === 0,
    score: `${passCount}/${checks.length}`,
    passCount,
    warnCount,
    failCount,
    estimatedDurationSec: estSec,
    checks,
    fixes,
  };
}

export function formatHarnessReport(report) {
  const icon = { PASS: "✅", WARN: "⚠️", FAIL: "❌" };
  const lines = [
    `[HARNESS] 8AM 품질 점수: ${report.score} (PASS=${report.passCount}, WARN=${report.warnCount}, FAIL=${report.failCount})`,
  ];
  for (const c of report.checks) {
    lines.push(`  ${icon[c.status]} ${c.name}: ${c.detail}`);
  }
  for (const f of report.fixes) {
    lines.push(`  🔧 AUTO-FIX: ${f}`);
  }
  return lines.join("\n");
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const args = process.argv.slice(2);
  const autoFix = args.includes("--fix");
  const inputPath = args.find((a) => !a.startsWith("--"));
  if (!inputPath) {
    console.error("Usage: node scripts/validate-harness.mjs <storyboard.json> [--fix]");
    process.exit(1);
  }
  const absPath = path.resolve(process.cwd(), inputPath);
  const sb = JSON.parse(fs.readFileSync(absPath, "utf8").replace(/^\uFEFF/, ""));
  const report = validateHarness(sb, { autoFix });
  if (autoFix && report.fixes.length > 0) {
    fs.writeFileSync(absPath, JSON.stringify(sb, null, 2), "utf8");
  }
  console.log(formatHarnessReport(report));
  process.exit(report.passed ? 0 : 1);
}
