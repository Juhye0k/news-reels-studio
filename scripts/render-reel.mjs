#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { parseFile } from "music-metadata";
import { generateStoryboardTts } from "./generate-tts.mjs";
import { alignStoryboardSubtitles } from "./align-subtitles.mjs";
import { populateStoryboardMedia } from "./fetch-media.mjs";
import { generateOpeningLipSync } from "./generate-lipsync.mjs";
import { validateHarness, formatHarnessReport } from "./validate-harness.mjs";
import { appendAiDisclosure } from "./copyright-safe-media.mjs";

async function rebindExistingAudio(storyboard) {
  const audioDirName = `${storyboard.theme}-${storyboard.slug}`;
  const publicAudioDir = path.resolve(process.cwd(), "public", "audio", audioDirName);
  const padSec = 0.08;
  let totalSec = 0;

  for (const scene of storyboard.scenes) {
    if (!scene.audioPath) {
      for (const ext of ["mp3", "wav"]) {
        const candidate = path.join(publicAudioDir, `${scene.id}.${ext}`);
        if (fs.existsSync(candidate) && fs.statSync(candidate).size > 1024) {
          scene.audioPath = `audio/${audioDirName}/${scene.id}.${ext}`;
          const meta = await parseFile(candidate);
          scene.durationSec = Number(((meta.format.duration || 4.0) + padSec).toFixed(2));
          break;
        }
      }
    }
    totalSec += scene.durationSec || 5.0;
  }
  storyboard.totalDurationSec = Number(totalSec.toFixed(2));
  return storyboard;
}

function validateStoryboard(sb, force = false) {
  if (!["ai-tech", "politics", "daily-life"].includes(sb.theme)) {
    throw new Error(`Invalid theme "${sb.theme}". Expected "ai-tech", "politics", or "daily-life".`);
  }
  if (!sb.slug || !sb.headline || !Array.isArray(sb.scenes) || sb.scenes.length === 0) {
    throw new Error("Storyboard must include slug, headline, and at least one scene.");
  }
  if (sb.theme === "politics" && (!Array.isArray(sb.sources) || sb.sources.length < 2) && !force) {
    throw new Error(
      "Politics reels require at least 2 cross-verified sources in `sources`. Add another source or pass --force."
    );
  }
}

function buildReviewMarkdown(sb, mediaPath, harnessReport) {
  const isPolitics = sb.theme === "politics";
  const checklist = isPolitics
    ? [
        "- [ ] 서로 다른 언론사 그룹 2곳 이상 보도와 팩트·수치 일치 확인",
        "- [ ] 1번 씬 당일 날짜 오프닝 및 원본 보도 화면 적합성 확인",
        "- [ ] 2~5번 씬 원문 형광펜·스펙·찬반 VS 카드와 출처 귀속 화법 균형 확인",
        "- [ ] 6개 씬 전 구간 음성과 밀리초 자막 싱크 일치 확인",
      ]
    : [
        "- [ ] 1번 씬 당일 날짜 오프닝 및 실제 제품/공식 발표 화면 적합성 확인",
        "- [ ] 2~5번 씬 원문 구체 팩트(요금제·메뉴명·수치·사례)가 원문과 일치하는지 확인",
        "- [ ] 실제 시연 영상·원문 형광펜·스펙 보드·VS 비교 카드의 시각 리듬 및 가독성 확인",
        "- [ ] 영문 브랜드/약어 발음 및 전 구간 밀리초 자막 싱크 확인",
      ];

  const customNotes = (sb.reviewNotes || []).map((n) => `- [ ] ${n}`);

  const sceneRows = sb.scenes
    .map((s, i) => {
      const mode = s.role === "cta" ? "cta-card" : s.videoPath || s.imagePath ? "media" : s.visualMode || "article-highlight";
      const asset =
        s.role === "cta"
          ? "like-closing-card"
          : s.videoPath || s.imagePath || `editorial:${mode}`;
      return `| ${i + 1} | \`${mode}\` / \`${s.role}\` | ${s.durationSec}s | ${asset} | ${s.caseDetail || s.visualTitle} |`;
    })
    .join("\n");

  const harnessSummary = harnessReport
    ? `\n## ‘1분만’ 하네스 자동 검증 결과 (${harnessReport.score})\n\`\`\`text\n${formatHarnessReport(harnessReport)}\n\`\`\`\n`
    : "";

  return `# 업로드 전 30초 검수 리포트 (${sb.theme})

- **제목:** ${sb.headline}
- **날짜:** ${sb.date}
- **총 길이:** ${sb.totalDurationSec}초 (${sb.scenes.length}개 씬, ‘1분만’ 교차편집)
- **출력 파일:** \`${mediaPath}\`
- **출처:** ${(sb.sources || []).join(", ") || "없음"}
${harnessSummary}
## 필수 검수 체크리스트
${[...checklist, ...customNotes].join("\n")}

## 씬별 교차편집 구성 & 자료
| # | 레이아웃 / 역할 | 길이 | 적용 미디어 | 핵심 사례 / 타이틀 |
| :---: | :---: | :---: | :--- | :--- |
${sceneRows}

## 복붙용 캡션
\`\`\`text
${sb.caption || ""}
\`\`\`
`;
}

function resolveSafeOutputPath(basePath) {
  if (!fs.existsSync(basePath)) return basePath;
  try {
    const fd = fs.openSync(basePath, "r+");
    fs.closeSync(fd);
    return basePath;
  } catch {
    const ext = path.extname(basePath);
    const stem = basePath.slice(0, -ext.length);
    const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(11, 19);
    const alt = `${stem}-${stamp}${ext}`;
    console.warn(`[WARN] ${path.basename(basePath)}가 다른 프로그램에 열려 있어 새 파일로 저장합니다 -> ${path.basename(alt)}`);
    return alt;
  }
}

async function main() {
  const args = process.argv.slice(2);
  const silent = args.includes("--silent");
  const skipTts = args.includes("--skip-tts");
  const skipAlign = args.includes("--skip-align");
  const skipMedia = args.includes("--skip-media");
  const skipLipsync = args.includes("--skip-lipsync");
  const force = args.includes("--force");
  const stillOnly = args.includes("--still");
  const frameArg = args.find((a) => a.startsWith("--frame="));
  const frameNum = frameArg ? frameArg.split("=")[1] : "30";
  const inputPath = args.find((a) => !a.startsWith("--"));

  if (!inputPath) {
    console.error(
      "Usage: node scripts/render-reel.mjs <storyboard.json> [--silent] [--skip-tts] [--skip-media] [--skip-lipsync] [--still] [--frame=N]"
    );
    process.exit(1);
  }

  const absInput = path.resolve(process.cwd(), inputPath);
  const rawStoryboard = JSON.parse(fs.readFileSync(absInput, "utf8").replace(/^\uFEFF/, ""));
  validateStoryboard(rawStoryboard, force);

  const outDir = path.resolve(
    process.cwd(),
    "output",
    rawStoryboard.theme,
    rawStoryboard.date || "undated",
    rawStoryboard.slug
  );
  fs.mkdirSync(outDir, { recursive: true });

  const resolvedPath = path.join(outDir, "storyboard.resolved.json");

  // Stage 1: TTS (Typecast -> Gemini -> Edge fallback)
  let storyboard = rawStoryboard;
  if (skipTts) {
    storyboard = await rebindExistingAudio(rawStoryboard);
    fs.writeFileSync(resolvedPath, JSON.stringify(storyboard, null, 2), "utf8");
  } else {
    const res = await generateStoryboardTts(absInput, {
      silent,
      outJsonPath: resolvedPath,
    });
    storyboard = res.storyboard;
  }

  // Stage 1.5: Exact Millisecond Subtitle Sync via gemini-transcribe-1 (0-won)
  if (!skipAlign && !silent) {
    const alignRes = await alignStoryboardSubtitles(resolvedPath, { outJsonPath: resolvedPath });
    if (alignRes.storyboard) storyboard = alignRes.storyboard;
  }

  // Stage 2: Source-First Original Photo/Video & Related Video B-Roll Fetcher (Scenes 1~4)
  if (!skipMedia) {
    const mediaRes = await populateStoryboardMedia(resolvedPath, { outJsonPath: resolvedPath });
    storyboard = mediaRes.storyboard;
  }

  // Stage 3: Opening Anchor Lip-Sync (only runs if a scene explicitly uses layout: "anchor")
  const hasAnchorScene = (storyboard.scenes || []).some((s) => s.layout === "anchor");
  if (!skipLipsync && !silent && hasAnchorScene) {
    const lipRes = await generateOpeningLipSync(resolvedPath, { outJsonPath: resolvedPath });
    if (lipRes.storyboard) storyboard = lipRes.storyboard;
  }

  // Stage 3.5: Run '1분만' Harness Validation Summary
  const harnessReport = validateHarness(storyboard, { autoFix: true });
  fs.writeFileSync(resolvedPath, JSON.stringify(storyboard, null, 2), "utf8");
  console.log(`\n${formatHarnessReport(harnessReport)}`);

  // Stage 4: Remotion 9:16 Render (Windows file-lock safe path)
  const compositionId =
    storyboard.theme === "politics"
      ? "PoliticsReel"
      : storyboard.theme === "daily-life"
        ? "DailyLifeReel"
        : "AiTechReel";
  const rawOutPath = path.join(
    outDir,
    stillOnly ? `${storyboard.slug}-preview-f${frameNum}.png` : `${storyboard.slug}.mp4`
  );
  const outMediaPath = resolveSafeOutputPath(rawOutPath);

  const remotionBin = path.resolve(
    process.cwd(),
    "node_modules",
    ".bin",
    process.platform === "win32" ? "remotion.cmd" : "remotion"
  );

  const remotionArgs = stillOnly
    ? [
        "still",
        "src/index.ts",
        compositionId,
        outMediaPath,
        `--props=${resolvedPath}`,
        `--frame=${frameNum}`,
      ]
    : [
        "render",
        "src/index.ts",
        compositionId,
        outMediaPath,
        `--props=${resolvedPath}`,
        "--codec=h264",
      ];

  console.log(`\n[RENDER] Running Remotion (${compositionId}) -> ${outMediaPath}`);
  const result = spawnSync(remotionBin, remotionArgs, {
    stdio: "inherit",
    shell: process.platform === "win32",
  });

  if (result.status !== 0) {
    throw new Error(`Remotion render failed with exit code ${result.status}`);
  }

  if (!stillOnly) {
    const captionPath = path.join(outDir, "caption.txt");
    const hashtagsLine = (storyboard.hashtags || []).slice(0, 5).join(" ");
    const cleanCaption = String(storyboard.caption || storyboard.headline).trim();
    const hasSourceLine = /출처\s*:/.test(cleanCaption);
    const sourceFooter =
      !hasSourceLine && storyboard.sources?.length
        ? `\n\n출처: ${storyboard.sources.join(" · ")}`
        : "";
    const rawFullCaption = cleanCaption.includes("#")
      ? `${cleanCaption}${sourceFooter}`.trim()
      : `${cleanCaption}${sourceFooter}\n${hashtagsLine}`.trim();
    const fullCaption = appendAiDisclosure(rawFullCaption);
    fs.writeFileSync(captionPath, fullCaption + "\n", "utf8");

    const reviewPath = path.join(outDir, "REVIEW.md");
    fs.writeFileSync(
      reviewPath,
      buildReviewMarkdown({ ...storyboard, caption: fullCaption }, outMediaPath, harnessReport),
      "utf8"
    );

    console.log("\n=== 당일 날짜 1분 뉴스 업로드 패키지 생성 완료 ===");
    console.log(`- 영상 파일:   ${outMediaPath}`);
    console.log(`- 복붙 캡션:   ${captionPath}`);
    console.log(`- 검수 체크:   ${reviewPath}`);

    // Auto-clean per-slug intermediate media/audio inside public/ so daily automation never fills disk
    if (!args.includes("--keep-temp")) {
      const slugKey = `${storyboard.theme}-${storyboard.slug}`;
      for (const sub of ["media", "audio"]) {
        const tempAssetDir = path.resolve(process.cwd(), "public", sub, slugKey);
        if (fs.existsSync(tempAssetDir)) {
          fs.rmSync(tempAssetDir, { recursive: true, force: true });
        }
      }
    }
  } else {
    console.log(`\n[STILL] Preview saved -> ${outMediaPath}`);
  }
}

main().catch((err) => {
  console.error(`[ERROR] ${err.message}`);
  process.exit(1);
});
