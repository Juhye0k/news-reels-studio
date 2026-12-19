#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const BANNED_PATTERNS = [
  { regex: /안녕하세(요|여)/, label: "인사말(안녕하세요)" },
  { regex: /오늘은\s+.{0,25}알아보겠/, label: "느린 서론(오늘은 ~알아보겠습니다)" },
  { regex: /구독과\s*좋아요|구독\s*부탁|구독해/, label: "구독 유도 문구" },
  { regex: /댓글로\s*(의견|생각|남겨)/, label: "댓글 유도 문구" },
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

  // 1. Deep 1-minute duration window (38s ~ 58s — neither too short nor over 60s)
  const estSec = estimateTotalSec(storyboard);
  const durOk = estSec >= 38 && estSec <= 58;
  checks.push({
    id: "duration-window",
    name: "심층 1분 분량 범위 (38~58초)",
    status: durOk ? "PASS" : "FAIL",
    detail: `예상/실측 ${estSec}초 (권장 44~56초, 허용 38~58초)`,
  });

  // 2. Scene 1 Date-News Opening (media-only, no anchor image): "[M월 D일] 오늘의 1분 뉴스, ~~입니다."
  const s1 = scenes[0];
  if (autoFix && s1 && s1.layout !== "media") {
    s1.layout = "media";
    fixes.push("s1.layout을 'media'(당일 날짜 뉴스 직행)로 보정");
  }
  const s1Text = s1?.narration || "";
  const s1Len = s1Text.replace(/\s+/g, "").length;
  const hasOpeningFormula = /오늘의\s*1분\s*뉴스/.test(s1Text);
  const hasDateMention = /\d{1,2}월\s*\d{1,2}일/.test(s1Text);
  if (autoFix && s1 && (!hasOpeningFormula || (krDate && !hasDateMention))) {
    const datePrefix = krDate ? `${krDate} ` : "";
    if (hasOpeningFormula && krDate && !hasDateMention) {
      s1.narration = `${datePrefix}${s1Text.trim()}`;
      fixes.push(`s1 오프닝 앞에 당일 날짜("${krDate}") 자동 추가`);
    } else {
      s1.narration = `${datePrefix}오늘의 1분 뉴스, ${storyboard.headline}입니다.`;
      fixes.push(`s1 오프닝을 "${datePrefix}오늘의 1분 뉴스, ~~입니다." 공식으로 자동 보정`);
    }
  }
  const finalS1Text = s1?.narration || "";
  const finalS1Len = finalS1Text.replace(/\s+/g, "").length;
  const openingOk = Boolean(
    s1 &&
      (s1.layout || "media") === "media" &&
      /오늘의\s*1분\s*뉴스/.test(finalS1Text) &&
      finalS1Len <= 62
  );
  checks.push({
    id: "opening-date-news",
    name: "1번 씬 당일 날짜 뉴스 오프닝 (아나운서 X · 자료 직행)",
    status: openingOk ? "PASS" : "FAIL",
    detail: `s1 layout=${s1?.layout || "media"}, 날짜=${/\d{1,2}월\s*\d{1,2}일/.test(finalS1Text) ? "포함" : "미포함"}, 공식=${/오늘의\s*1분\s*뉴스/.test(finalS1Text) ? "일치" : "누락"}, ${finalS1Len}자`,
  });

  // 3. All scenes media-only (no anchor) + final scene "좋아요 눌러주세요"
  if (autoFix) {
    for (const s of scenes) {
      if (s.layout !== "media") {
        s.layout = "media";
        fixes.push(`${s.id}.layout을 'media'(아나운서 미등장)로 보정`);
      }
    }
  }
  const lastScene = scenes[scenes.length - 1];
  const hasLikeEnding = Boolean(lastScene && /좋아요/.test(lastScene.narration || ""));
  if (autoFix && lastScene && !hasLikeEnding) {
    lastScene.role = "cta";
    lastScene.layout = "media";
    lastScene.narration = `${lastScene.narration || ""} 도움이 되셨다면 좋아요 눌러주세요.`.trim();
    fixes.push(`마지막 씬(${lastScene.id})에 "좋아요 눌러주세요" 마무리 보정`);
  }
  const allMediaOnly = scenes.every((s) => (s.layout || "media") === "media");
  checks.push({
    id: "media-only-and-like-ending",
    name: "전 씬 아나운서 미등장(자료 전용) & '좋아요' 마무리",
    status: allMediaOnly && /좋아요/.test(lastScene?.narration || "") ? "PASS" : "FAIL",
    detail: `전 씬 media 전용=${allMediaOnly ? "OK" : "FAIL"}, 좋아요 마무리=${/좋아요/.test(lastScene?.narration || "") ? "OK" : "누락"}`,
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
    (s) => (s.narration || "").replace(/\s+/g, "").length < 40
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
    name: "원문 구체성 · 본론 깊이(40자+) · 시각 리듬 다양성 · 컴팩트 2줄 자막",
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
  const hasStructuredList = checkboxCount >= 3 || /(?:^|\n)\s*[·•\-]/.test(cap);
  const emojiMatches = cap.match(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu) || [];
  const emojiOk = emojiMatches.length >= 1 && emojiMatches.length <= 14;
  const hasCta = /저장|공유|생각|보시나요|의견|챙기|댓글/.test(cap);
  const capDepthOk = cap.length >= 420;
  const capOk =
    capDepthOk && hasLineBreaks && hasStructuredList && emojiOk && hasCta && capCliches.length === 0;
  checks.push({
    id: "human-caption",
    name: "읽는 1분 뉴스 상세 본문 (420자+ · ☑️4단 브리핑 · 절제이모지 · CTA)",
    status: capOk ? "PASS" : "WARN",
    detail: capOk
      ? `상세 브리핑 양식 정상 (${cap.length}자, 체크박스 ${checkboxCount}개, 이모지 ${emojiMatches.length}개, AI 상투어 0건)`
      : `글자수=${cap.length}자(권장 550~900자), 체크박스=${checkboxCount}개, 줄바꿈=${hasLineBreaks ? "OK" : "부족"}, 이모지=${emojiMatches.length}개, CTA=${hasCta ? "OK" : "누락"}, AI상투어=${capCliches.join(",") || "0건"}`,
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
    `[HARNESS] '오늘의 1분 뉴스' 품질 점수: ${report.score} (PASS=${report.passCount}, WARN=${report.warnCount}, FAIL=${report.failCount})`,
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
