#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { loadDotEnv } from "./curate-and-script.mjs";

const ZERNIO_BASE_URL = (process.env.ZERNIO_BASE_URL || "https://zernio.com/api/v1").replace(/\/+$/, "");

const THEME_META = {
  "ai-tech": { prefix: "AI", label: "IT·테크 채널" },
  politics: { prefix: "POLITICS", label: "정치 채널" },
  "daily-life": { prefix: "DAILY", label: "일상·생활 채널" },
};

function getThemeMeta(theme) {
  return THEME_META[theme] || { prefix: theme.toUpperCase().replace(/[^A-Z0-9]/g, "_"), label: theme };
}

function getKstNow() {
  return new Date(Date.now() + 9 * 60 * 60 * 1000);
}

function resolveScheduleKst(targetTimeStr = "08:00") {
  const mTime = String(targetTimeStr || "08:00").match(/^(\d{1,2}):(\d{2})$/);
  if (!mTime) return null;
  const targetH = Number(mTime[1]);
  const targetM = Number(mTime[2]);
  const kst = getKstNow();
  const y = kst.getUTCFullYear();
  const m = String(kst.getUTCMonth() + 1).padStart(2, "0");
  const d = String(kst.getUTCDate()).padStart(2, "0");
  const nowMins = kst.getUTCHours() * 60 + kst.getUTCMinutes();
  const targetMins = targetH * 60 + targetM;
  // Schedule for target HH:MM KST only if strictly at least 2 minutes in the future
  if (nowMins < targetMins - 2) {
    const hh = String(targetH).padStart(2, "0");
    const mm = String(targetM).padStart(2, "0");
    return {
      scheduledFor: `${y}-${m}-${d}T${hh}:${mm}:00`,
      timezone: "Asia/Seoul",
    };
  }
  return null;
}

function resolveYoutubeVisibility(theme) {
  if (theme === "politics" && process.env.YT_POLITICS_PRIVACY) {
    return process.env.YT_POLITICS_PRIVACY.toLowerCase();
  }
  return (process.env.YOUTUBE_PRIVACY_STATUS || (theme === "politics" ? "unlisted" : "public")).toLowerCase();
}

function buildShortsTitle(headline) {
  const clean = String(headline || "오늘의 1분 뉴스").replace(/\s+/g, " ").trim();
  const withTag = /#shorts/i.test(clean) ? clean : `${clean} #Shorts`;
  return withTag.length <= 100 ? withTag : `${withTag.slice(0, 91).trim()} #Shorts`;
}

export function resolveZernioThemeConfig(theme) {
  const { prefix, label } = getThemeMeta(theme);
  const dedicatedKey = (process.env[`ZERNIO_${prefix}_API_KEY`] || "").trim();
  const sharedKey = (process.env.ZERNIO_API_KEY || "").trim();
  const apiKey = dedicatedKey || sharedKey;
  const isDedicatedKey = Boolean(dedicatedKey);

  const unifiedYt = (process.env.ZERNIO_YT_ACCOUNT_ID || "").trim();
  const unifiedIg = (process.env.ZERNIO_IG_ACCOUNT_ID || "").trim();
  const youtubeAccountId = (process.env[`ZERNIO_${prefix}_YT_ACCOUNT_ID`] || "").trim() || unifiedYt;
  const instagramAccountId = (process.env[`ZERNIO_${prefix}_IG_ACCOUNT_ID`] || "").trim() || unifiedIg;

  return {
    theme,
    prefix,
    label,
    apiKey,
    isDedicatedKey,
    isUnifiedFallback: Boolean((!process.env[`ZERNIO_${prefix}_YT_ACCOUNT_ID`] && unifiedYt) || (!process.env[`ZERNIO_${prefix}_IG_ACCOUNT_ID`] && unifiedIg)),
    youtubeAccountId,
    instagramAccountId,
  };
}

export function hasZernioConfigForTheme(theme) {
  loadDotEnv();
  const cfg = resolveZernioThemeConfig(theme);
  return Boolean(cfg.apiKey);
}

function loadPackageFromDir(outputDir) {
  const absDir = path.resolve(process.cwd(), outputDir);
  const resolvedPath = path.join(absDir, "storyboard.resolved.json");
  if (!fs.existsSync(resolvedPath)) {
    throw new Error(`storyboard.resolved.json not found in ${absDir}`);
  }
  const storyboard = JSON.parse(fs.readFileSync(resolvedPath, "utf8").replace(/^\uFEFF/, ""));
  const mp4Candidates = fs
    .readdirSync(absDir)
    .filter((f) => f.toLowerCase().endsWith(".mp4"))
    .map((f) => ({ name: f, mtime: fs.statSync(path.join(absDir, f)).mtimeMs }))
    .sort((a, b) => b.mtime - a.mtime);
  if (mp4Candidates.length === 0) {
    throw new Error(`No .mp4 found in ${absDir}`);
  }
  const mp4Path = path.join(absDir, mp4Candidates[0].name);
  const captionPath = path.join(absDir, "caption.txt");
  const caption = fs.existsSync(captionPath)
    ? fs.readFileSync(captionPath, "utf8").trim()
    : storyboard.caption || storyboard.headline;
  return { absDir, storyboard, mp4Path, caption };
}

async function fetchZernioAccounts(apiKey) {
  const res = await fetch(`${ZERNIO_BASE_URL}/accounts`, {
    headers: {
      Authorization: `Bearer ${apiKey}`,
      Accept: "application/json",
    },
  });
  const raw = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(`Zernio /accounts failed (${res.status}): ${JSON.stringify(raw).slice(0, 260)}`);
  }
  const list = Array.isArray(raw)
    ? raw
    : Array.isArray(raw.accounts)
      ? raw.accounts
      : Array.isArray(raw.data)
        ? raw.data
        : [];
  return list.map((a) => ({
    id: a._id || a.id || a.accountId || "",
    platform: String(a.platform || "").toLowerCase(),
    username: a.username || a.displayName || a.name || a.handle || "(unknown)",
  }));
}

async function uploadFileToZernio(apiKey, filePath, contentType) {
  const filename = path.basename(filePath);
  const presignRes = await fetch(`${ZERNIO_BASE_URL}/media/presign`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      filename,
      contentType,
    }),
  });
  const presignRaw = await presignRes.json().catch(() => ({}));
  if (!presignRes.ok) {
    throw new Error(`Zernio /media/presign failed (${presignRes.status}): ${JSON.stringify(presignRaw).slice(0, 260)}`);
  }
  const presign = presignRaw.data || presignRaw;
  const uploadUrl = presign.uploadUrl || presign.upload_url;
  const publicUrl = presign.publicUrl || presign.public_url || presign.url || presign.media_url;
  if (!uploadUrl || !publicUrl) {
    throw new Error(`Zernio presign missing uploadUrl/publicUrl: ${JSON.stringify(presignRaw).slice(0, 260)}`);
  }

  const fileBuffer = fs.readFileSync(filePath);
  const putRes = await fetch(uploadUrl, {
    method: "PUT",
    headers: {
      "Content-Type": contentType,
      "Content-Length": String(fileBuffer.length),
    },
    body: fileBuffer,
  });
  if (!putRes.ok) {
    const errText = await putRes.text().catch(() => "");
    throw new Error(`Zernio R2 media PUT failed (${putRes.status}): ${errText.slice(0, 240)}`);
  }
  return { publicUrl, bytes: fileBuffer.length };
}

async function uploadMediaToZernio(apiKey, mp4Path) {
  return uploadFileToZernio(apiKey, mp4Path, "video/mp4");
}

export async function uploadCarouselViaZernio(outputDir, options = {}) {
  loadDotEnv();
  const { dryRun = false, scheduleTime = null, publishAt8Am = false, force = false } = options;
  const absDir = path.resolve(process.cwd(), outputDir);
  const deckPath = path.join(absDir, "carousel.json");
  if (!fs.existsSync(deckPath)) {
    throw new Error(`carousel.json not found in ${absDir}`);
  }
  const deck = JSON.parse(fs.readFileSync(deckPath, "utf8").replace(/^\uFEFF/, ""));
  const captionPath = path.join(absDir, "caption.txt");
  const caption = fs.existsSync(captionPath)
    ? fs.readFileSync(captionPath, "utf8").trim()
    : deck.caption || "";
  const slideFiles = fs
    .readdirSync(absDir)
    .filter((f) => /^slide-\d+\.(jpe?g|png)$/i.test(f))
    .sort((a, b) => Number(a.match(/\d+/)[0]) - Number(b.match(/\d+/)[0]))
    .map((f) => path.join(absDir, f));

  if (slideFiles.length < 2) {
    throw new Error(`Need at least 2 slide images in ${absDir}`);
  }

  const receiptPath = path.join(absDir, "upload-receipt.json");
  const receipt = fs.existsSync(receiptPath)
    ? JSON.parse(fs.readFileSync(receiptPath, "utf8").replace(/^\uFEFF/, ""))
    : {};
  if (receipt.zernioCarousel?.postId && !force && !dryRun) {
    console.log(`  [Zernio:carousel] Already uploaded (postId=${receipt.zernioCarousel.postId}). Skipping.`);
    return receipt.zernioCarousel;
  }

  const cfg = resolveZernioThemeConfig("politics");
  const effectiveSlot = scheduleTime || (publishAt8Am ? "08:05" : null);
  const schedule = effectiveSlot ? resolveScheduleKst(effectiveSlot) : null;

  if (dryRun) {
    console.log(`\n  [Zernio CAROUSEL DRY-RUN] (${slideFiles.length} slides)`);
    console.log(`    Target IG: ${cfg.instagramAccountId || "<SET ZERNIO_IG_ACCOUNT_ID>"}`);
    console.log(`    Schedule:  ${schedule ? `${schedule.scheduledFor} (${schedule.timezone})` : "Immediate (publishNow: true)"}`);
    console.log(`    Slides:    ${slideFiles.map((p) => path.basename(p)).join(", ")}`);
    return { dryRun: true, slides: slideFiles.length };
  }

  if (!cfg.apiKey || !cfg.instagramAccountId) {
    console.log("  [Zernio:carousel] Skipped: ZERNIO_API_KEY or ZERNIO_IG_ACCOUNT_ID not set.");
    return { skipped: true };
  }

  console.log(`  [Zernio:carousel] Uploading ${slideFiles.length} slides to R2...`);
  const mediaItems = [];
  for (const slidePath of slideFiles) {
    const ct = slidePath.toLowerCase().endsWith(".png") ? "image/png" : "image/jpeg";
    const { publicUrl } = await uploadFileToZernio(cfg.apiKey, slidePath, ct);
    mediaItems.push({ type: "image", url: publicUrl });
  }

  const payload = {
    content: caption,
    mediaItems,
    platforms: [
      {
        platform: "instagram",
        accountId: cfg.instagramAccountId,
      },
    ],
    ...(schedule
      ? { scheduledFor: schedule.scheduledFor, timezone: schedule.timezone }
      : { publishNow: true }),
  };

  const postRes = await fetch(`${ZERNIO_BASE_URL}/posts`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${cfg.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
  const postRaw = await postRes.json().catch(() => ({}));
  if (!postRes.ok) {
    throw new Error(`Zernio carousel /posts failed (${postRes.status}): ${JSON.stringify(postRaw).slice(0, 320)}`);
  }

  const postData = postRaw.post || postRaw.data || postRaw;
  const postId = postData._id || postData.id || `zernio-carousel-${Date.now()}`;
  const result = {
    postId,
    slides: slideFiles.length,
    accountId: cfg.instagramAccountId,
    scheduledFor: schedule ? `${schedule.scheduledFor} (${schedule.timezone})` : "publishNow",
    uploadedAt: new Date().toISOString(),
  };
  receipt.zernioCarousel = result;
  fs.writeFileSync(receiptPath, JSON.stringify(receipt, null, 2), "utf8");
  console.log(`  [Zernio:carousel] ✅ Dispatched ${slideFiles.length}-slide carousel! postId=${postId} (${result.scheduledFor})`);
  return result;
}

export async function uploadViaZernio(outputDir, options = {}) {
  loadDotEnv();
  const {
    dryRun = false,
    publishAt8Am = false,
    scheduleTime = null,
    force = false,
    platforms = ["youtube", "instagram"],
  } = options;

  const { absDir, storyboard, mp4Path, caption } = loadPackageFromDir(outputDir);
  const theme = storyboard.theme || "ai-tech";
  const cfg = resolveZernioThemeConfig(theme);
  const receiptPath = path.join(absDir, "upload-receipt.json");
  const receipt = fs.existsSync(receiptPath)
    ? JSON.parse(fs.readFileSync(receiptPath, "utf8").replace(/^\uFEFF/, ""))
    : {};

  if (receipt.zernio?.postId && !force && !dryRun) {
    console.log(`  [Zernio:${theme}] Already uploaded (postId=${receipt.zernio.postId}). Skipping (use --force to re-upload).`);
    return receipt.zernio;
  }

  let ytAccountId = cfg.youtubeAccountId;
  let igAccountId = cfg.instagramAccountId;

  // Auto-discover ONLY when using a dedicated per-channel Zernio API key (1 YT + 1 IG per channel)
  if (!dryRun && cfg.apiKey && cfg.isDedicatedKey && (!ytAccountId || !igAccountId)) {
    const accounts = await fetchZernioAccounts(cfg.apiKey);
    const ytList = accounts.filter((a) => a.platform === "youtube");
    const igList = accounts.filter((a) => a.platform === "instagram");
    if (!ytAccountId && ytList.length === 1) ytAccountId = ytList[0].id;
    if (!igAccountId && igList.length === 1) igAccountId = igList[0].id;
  }

  const title = buildShortsTitle(storyboard.headline);
  const visibility = resolveYoutubeVisibility(theme);
  const effectiveSlot = scheduleTime || (publishAt8Am ? "08:00" : null);
  const schedule = effectiveSlot ? resolveScheduleKst(effectiveSlot) : null;

  const targetPlatforms = [];
  if (platforms.includes("youtube")) {
    if (ytAccountId || dryRun) {
      targetPlatforms.push({
        platform: "youtube",
        accountId: ytAccountId || `<SET ZERNIO_${cfg.prefix}_YT_ACCOUNT_ID>`,
        platformSpecificData: {
          title,
          visibility,
        },
      });
    } else {
      console.log(`  [Zernio:${theme}] Skipped YouTube: set ZERNIO_${cfg.prefix}_YT_ACCOUNT_ID (or dedicated ZERNIO_${cfg.prefix}_API_KEY).`);
    }
  }
  if (platforms.includes("instagram")) {
    if (igAccountId || dryRun) {
      targetPlatforms.push({
        platform: "instagram",
        accountId: igAccountId || `<SET ZERNIO_${cfg.prefix}_IG_ACCOUNT_ID>`,
        platformSpecificData: {
          post_type: "reel",
        },
      });
    } else {
      console.log(`  [Zernio:${theme}] Skipped Instagram: set ZERNIO_${cfg.prefix}_IG_ACCOUNT_ID (or dedicated ZERNIO_${cfg.prefix}_API_KEY).`);
    }
  }

  const payload = {
    content: caption,
    title,
    mediaItems: [
      {
        type: "video",
        url: dryRun ? `<PRESIGNED_PUBLIC_URL:${path.basename(mp4Path)}>` : "",
      },
    ],
    platforms: targetPlatforms,
    ...(schedule
      ? { scheduledFor: schedule.scheduledFor, timezone: schedule.timezone }
      : { publishNow: true }),
  };

  if (dryRun) {
    console.log(`\n  [Zernio DRY-RUN] [${theme} / ${cfg.label}]`);
    console.log(`    Key mode:    ${cfg.isDedicatedKey ? `Dedicated (ZERNIO_${cfg.prefix}_API_KEY)` : cfg.apiKey ? "Shared (ZERNIO_API_KEY)" : "Not configured yet"}`);
    console.log(`    Video file:  ${mp4Path} (${(fs.statSync(mp4Path).size / 1024 / 1024).toFixed(2)} MB)`);
    console.log(`    YT Title:    ${title} (visibility=${visibility})`);
    console.log(`    Schedule:    ${schedule ? `${schedule.scheduledFor} (${schedule.timezone})` : "Immediate (publishNow: true)"}`);
    console.log(`    Targets:     ${targetPlatforms.map((p) => `${p.platform}:${p.accountId}`).join(" | ")}`);
    return { dryRun: true, theme, payload };
  }

  if (!cfg.apiKey) {
    console.log(`  [Zernio:${theme}] Skipped: ZERNIO_${cfg.prefix}_API_KEY (or ZERNIO_API_KEY) is not set in .env.`);
    return { skipped: true, reason: "missing_zernio_api_key" };
  }

  if (targetPlatforms.length === 0) {
    console.log(`  [Zernio:${theme}] Skipped: no isolated accountId configured for ${theme}. Run 'npm run zernio:accounts' to inspect IDs.`);
    return { skipped: true, reason: "missing_channel_account_ids" };
  }

  console.log(`  [Zernio:${theme}] Uploading MP4 to temporary R2 storage (${path.basename(mp4Path)})...`);
  const { publicUrl, bytes } = await uploadMediaToZernio(cfg.apiKey, mp4Path);
  payload.mediaItems[0].url = publicUrl;
  console.log(`  [Zernio:${theme}] Media uploaded (${(bytes / 1024 / 1024).toFixed(2)} MB) -> dispatching to ${targetPlatforms.map((p) => p.platform).join("+")}...`);

  const postRes = await fetch(`${ZERNIO_BASE_URL}/posts`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${cfg.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
  const postRaw = await postRes.json().catch(() => ({}));
  if (!postRes.ok) {
    throw new Error(`Zernio /posts failed (${postRes.status}): ${JSON.stringify(postRaw).slice(0, 320)}`);
  }

  const postData = postRaw.post || postRaw.data || postRaw;
  const postId = postData._id || postData.id || `zernio-${Date.now()}`;
  const result = {
    postId,
    theme,
    platforms: targetPlatforms.map((p) => ({ platform: p.platform, accountId: p.accountId })),
    scheduledFor: schedule ? `${schedule.scheduledFor} (${schedule.timezone})` : "publishNow",
    visibility,
    uploadedAt: new Date().toISOString(),
  };

  receipt.zernio = result;
  fs.writeFileSync(receiptPath, JSON.stringify(receipt, null, 2), "utf8");
  console.log(`  [Zernio:${theme}] ✅ Dispatched! postId=${postId} (${result.scheduledFor})`);
  return result;
}

async function listAllConfiguredAccounts() {
  loadDotEnv();
  const keySlots = [
    { envName: "ZERNIO_API_KEY", label: "공통 워크스페이스 키" },
    { envName: "ZERNIO_AI_API_KEY", label: "IT·테크 전용 키" },
    { envName: "ZERNIO_POLITICS_API_KEY", label: "정치 전용 키" },
    { envName: "ZERNIO_DAILY_API_KEY", label: "일상·생활 전용 키" },
  ];

  let foundAny = false;
  for (const slot of keySlots) {
    const key = (process.env[slot.envName] || "").trim();
    if (!key) continue;
    foundAny = true;
    console.log(`\n🔑 [${slot.envName}] (${slot.label})`);
    const accounts = await fetchZernioAccounts(key);
    if (accounts.length === 0) {
      console.log("   연결된 소셜 계정이 없습니다. https://zernio.com 대시보드에서 YouTube/Instagram을 먼저 연결하세요.");
      continue;
    }
    for (const acc of accounts) {
      console.log(`   - ${acc.platform.padEnd(10)} | id=${acc.id} | @${acc.username}`);
    }
  }

  if (!foundAny) {
    console.log("\n[Zernio] .env에 설정된 ZERNIO_*API_KEY가 없습니다.");
    console.log("  1) https://zernio.com 가입 후 YouTube / Instagram 연결");
    console.log("  2) 대시보드에서 API 키 발급 -> .env의 ZERNIO_API_KEY (또는 채널별 ZERNIO_AI_API_KEY 등)에 입력");
    console.log("  3) 다시 'npm run zernio:accounts' 실행 시 3채널 accountId가 자동 표시됩니다.");
  }
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes("--list-accounts")) {
    await listAllConfiguredAccounts();
    return;
  }

  const outputDir = args.find((a) => !a.startsWith("--"));
  if (!outputDir) {
    console.error("Usage: node scripts/upload-zernio.mjs <outputDir> [--dry-run] [--publish-at-8am] [--platforms=youtube,instagram] [--force]");
    console.error("   or: node scripts/upload-zernio.mjs --list-accounts");
    process.exit(1);
  }

  const dryRun = args.includes("--dry-run");
  const publishAt8Am = args.includes("--publish-at-8am");
  const scheduleArg = args.find((a) => a.startsWith("--schedule-time="));
  const scheduleTime = scheduleArg ? scheduleArg.split("=")[1].trim() : null;
  const force = args.includes("--force");
  const platformsArg = args.find((a) => a.startsWith("--platforms="));
  const platforms = (platformsArg ? platformsArg.split("=")[1] : "youtube,instagram")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

  const absOut = path.resolve(process.cwd(), outputDir);
  if (fs.existsSync(path.join(absOut, "carousel.json"))) {
    await uploadCarouselViaZernio(outputDir, { dryRun, publishAt8Am, scheduleTime, force });
  } else {
    await uploadViaZernio(outputDir, { dryRun, publishAt8Am, scheduleTime, force, platforms });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(`[upload-zernio] ERROR: ${err.message}`);
    process.exit(1);
  });
}
