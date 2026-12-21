#!/usr/bin/env node
import path from "node:path";
import { spawnSync } from "node:child_process";
import {
  curateAndGenerateStoryboard,
  getTodayStr,
  loadDotEnv,
  recordPublishedHistory,
} from "./curate-and-script.mjs";
import { uploadToYouTube } from "./upload-youtube.mjs";
import { uploadToInstagram } from "./upload-instagram.mjs";
import { hasZernioConfigForTheme, uploadCarouselViaZernio, uploadViaZernio } from "./upload-zernio.mjs";
import { buildPublishDashboard } from "./publish-assist.mjs";
import { generatePoliticsCarousel } from "./generate-carousel.mjs";

function runNodeScript(scriptRelPath, scriptArgs = []) {
  const fullPath = path.resolve(process.cwd(), scriptRelPath);
  const res = spawnSync(process.execPath, [fullPath, ...scriptArgs], {
    stdio: "inherit",
  });
  if (res.status !== 0) {
    throw new Error(`${scriptRelPath} failed with exit code ${res.status}`);
  }
}

async function main() {
  loadDotEnv();
  const args = process.argv.slice(2);
  const themeIdx = args.indexOf("--theme");
  const requestedTheme = themeIdx !== -1 ? args[themeIdx + 1] : null;
  const countIdx = args.indexOf("--count");
  const requestedCount = countIdx !== -1 ? Number(args[countIdx + 1]) : null;
  const topicIdx = args.indexOf("--topic");
  const preferredTopic = topicIdx !== -1 ? args[topicIdx + 1] : null;

  const skipFetch = args.includes("--skip-fetch");
  const skipRender = args.includes("--skip-render");
  const silent = args.includes("--silent");
  const still = args.includes("--still");
  const dryRun = args.includes("--dry-run");
  const shouldUpload = args.includes("--upload");
  const publishAt8Am = args.includes("--publish-at-8am");
  const platformsArg = args.find((a) => a.startsWith("--platforms="));
  const platforms = (platformsArg ? platformsArg.split("=")[1] : "youtube,instagram")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

  const dateStr = getTodayStr();
  const defaultThemes = (process.env.DAILY_THEMES || "politics")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const themes = requestedTheme ? [requestedTheme] : defaultThemes;
  const countPerTheme = Number.isFinite(requestedCount) && requestedCount > 0
    ? requestedCount
    : preferredTopic
      ? 1
      : Math.max(1, Number(process.env.DAILY_VIDEO_COUNT || 1));

  const scheduleSlots = (process.env.DAILY_SCHEDULE_SLOTS || "08:00")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const jobs = [];
  for (const theme of themes) {
    for (let i = 0; i < countPerTheme; i++) {
      jobs.push({
        theme,
        slotIndex: jobs.length,
        scheduleTime: publishAt8Am ? scheduleSlots[jobs.length] || scheduleSlots[scheduleSlots.length - 1] || "08:00" : null,
      });
    }
  }

  console.log(`\n================================================`);
  console.log(` News Reels Studio — Daily Auto Pipeline (${dateStr})`);
  console.log(
    ` Jobs: ${jobs.map((j, idx) => `#${idx + 1} ${j.theme}${j.scheduleTime ? `@${j.scheduleTime}` : ""}`).join(" | ")}${shouldUpload ? ` | Upload: ${platforms.join("+")}` : ""}${dryRun ? " [DRY-RUN]" : ""}`
  );
  console.log(`================================================`);

  if (!skipFetch) {
    for (const theme of Array.from(new Set(themes))) {
      runNodeScript("scripts/fetch-news.mjs", ["--theme", theme]);
    }
  }

  const results = [];
  const sessionExcludes = [];
  const sessionExcludeUrls = [];

  for (const job of jobs) {
    const { theme, slotIndex, scheduleTime } = job;
    try {
      console.log(`\n>>> [JOB ${slotIndex + 1}/${jobs.length}] theme=${theme}${scheduleTime ? ` (slot ${scheduleTime} KST)` : ""}`);
      const curated = await curateAndGenerateStoryboard({
        theme,
        dateStr,
        dryRun,
        excludeTopics: sessionExcludes,
        excludeUrls: sessionExcludeUrls,
        preferredTopic: slotIndex === 0 ? preferredTopic : null,
      });
      if (dryRun) {
        results.push({ theme, slotIndex, scheduleTime, status: "dry-run-ok" });
        continue;
      }

      sessionExcludes.push(curated.storyboard.headline);
      if (curated.selectedTopic) sessionExcludes.push(curated.selectedTopic);
      if (Array.isArray(curated.pickedUrls)) sessionExcludeUrls.push(...curated.pickedUrls);

      if (!skipRender) {
        const renderArgs = [curated.storyboardPath];
        if (silent) renderArgs.push("--silent");
        if (still) renderArgs.push("--still");
        runNodeScript("scripts/render-reel.mjs", renderArgs);
      }

      const outputDir = path.resolve(
        process.cwd(),
        "output",
        theme,
        dateStr,
        curated.storyboard.slug
      );

      const uploads = {};
      if (shouldUpload && !skipRender && !still) {
        if (hasZernioConfigForTheme(theme)) {
          try {
            uploads.zernio = await uploadViaZernio(outputDir, {
              publishAt8Am,
              scheduleTime,
              platforms,
            });
          } catch (upErr) {
            console.error(`  [WARN] Zernio upload failed for ${theme}: ${upErr.message}`);
            uploads.zernio = { error: upErr.message };
          }
        } else {
          if (platforms.includes("youtube")) {
            try {
              uploads.youtube = await uploadToYouTube(outputDir, { publishAt8Am });
            } catch (upErr) {
              console.error(`  [WARN] YouTube upload failed for ${theme}: ${upErr.message}`);
              uploads.youtube = { error: upErr.message };
            }
          }
          if (platforms.includes("instagram")) {
            try {
              uploads.instagram = await uploadToInstagram(outputDir, { publishAt8Am });
            } catch (upErr) {
              console.error(`  [WARN] Instagram upload failed for ${theme}: ${upErr.message}`);
              uploads.instagram = { error: upErr.message };
            }
          }
        }
      }

      const uploadFailed = shouldUpload && !skipRender && !still &&
        Object.values(uploads).some((u) => u && u.error);
      if (!uploadFailed) {
        recordPublishedHistory({
          theme,
          date: dateStr,
          slug: curated.storyboard.slug,
          headline: curated.storyboard.headline,
        });
      }
      results.push({
        theme,
        slotIndex,
        scheduleTime,
        status: uploadFailed ? "failed" : "ok",
        error: uploadFailed ? "upload failed (see warnings above)" : undefined,
        headline: curated.storyboard.headline,
        storyboardPath: curated.storyboardPath,
        outputDir,
        uploads,
      });
    } catch (err) {
      console.error(`\n[FAILED:${theme}#${slotIndex + 1}] ${err.message}`);
      results.push({ theme, slotIndex, scheduleTime, status: "failed", error: err.message });
    }
  }

  const skipCarousel = args.includes("--no-carousel") || String(process.env.DAILY_CAROUSEL_COUNT || "1") === "0";
  const shouldRunCarousel = !skipCarousel && !preferredTopic && !skipRender && !still && themes.includes("politics");

  if (shouldRunCarousel) {
    try {
      console.log(`\n>>> [CAROUSEL 1/1] Generating Daily Briefing multi-news 4:5 Instagram carousel (slot 18:00 KST)...`);
      const car = await generatePoliticsCarousel({
        dateStr,
        skipFetch: true,
        dryRun,
      });
      if (!dryRun && shouldUpload && car.outDir) {
        try {
          car.upload = await uploadCarouselViaZernio(car.outDir, {
            publishAt8Am,
            scheduleTime: publishAt8Am ? "18:00" : null, // carousel slot fixed 18:00 KST (workflow env ignored)
          });
        } catch (upErr) {
          console.error(`  [WARN] Carousel upload failed: ${upErr.message}`);
          car.upload = { error: upErr.message };
        }
      }
      results.push({
        theme: "politics-carousel",
        slotIndex: jobs.length,
        scheduleTime: publishAt8Am ? process.env.CAROUSEL_SCHEDULE_TIME || "08:05" : null,
        status: dryRun ? "dry-run-ok" : "ok",
        headline: car.headline || "5장 카드뉴스 캐러셀",
        outputDir: car.outDir || "",
        uploads: car.upload ? { zernio: car.upload } : {},
      });
    } catch (carErr) {
      console.error(`\n[FAILED:carousel] ${carErr.message}`);
      results.push({ theme: "politics-carousel", slotIndex: jobs.length, status: "failed", error: carErr.message });
    }
  }

  if (!dryRun && !skipRender && !still) {
    try {
      buildPublishDashboard({ dateStr, openBrowser: false });
    } catch (dashErr) {
      console.warn(`  [WARN] publish-today.html refresh skipped: ${dashErr.message}`);
    }
  }

  console.log("\n================ 일일 자동화 결과 요약 ================");
  for (const r of results) {
    if (r.status === "ok") {
      console.log(`✅ [#${r.slotIndex + 1} ${r.theme}${r.scheduleTime ? ` @${r.scheduleTime}` : ""}] ${r.headline}`);
      console.log(`   출력 폴더: ${r.outputDir}`);
      if (r.uploads?.zernio?.postId) {
        console.log(`   Zernio:    postId=${r.uploads.zernio.postId} (${r.uploads.zernio.scheduledFor})`);
      }
      if (r.uploads?.youtube?.url) console.log(`   YouTube:   ${r.uploads.youtube.url}`);
      if (r.uploads?.instagram?.mediaId) console.log(`   Instagram: mediaId=${r.uploads.instagram.mediaId}`);
    } else if (r.status === "dry-run-ok") {
      console.log(`🧪 [#${r.slotIndex + 1} ${r.theme}] DRY-RUN 검증 통과`);
    } else {
      console.log(`❌ [#${r.slotIndex + 1} ${r.theme}] 실패: ${r.error}`);
    }
  }

  if (results.some((r) => r.status === "failed")) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
