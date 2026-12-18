#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { loadDotEnv } from "./curate-and-script.mjs";

const CATEGORY_BY_THEME = {
  "ai-tech": "28", // Science & Technology
  politics: "25", // News & Politics
  "daily-life": "25", // News & Politics / Lifestyle
};

function getKstNow() {
  return new Date(Date.now() + 9 * 60 * 60 * 1000);
}

function resolve8AmPublishAtKst() {
  const kst = getKstNow();
  const y = kst.getUTCFullYear();
  const m = String(kst.getUTCMonth() + 1).padStart(2, "0");
  const d = String(kst.getUTCDate()).padStart(2, "0");
  const hour = kst.getUTCHours();
  const min = kst.getUTCMinutes();
  // Only schedule for today 08:00 KST if current KST time is strictly before 07:58 AM
  if (hour < 7 || (hour === 7 && min < 58)) {
    return `${y}-${m}-${d}T08:00:00+09:00`;
  }
  return null;
}

function resolveYoutubeRefreshToken(theme) {
  if (theme === "ai-tech" && process.env.YT_AI_REFRESH_TOKEN) {
    return process.env.YT_AI_REFRESH_TOKEN;
  }
  if (theme === "politics" && process.env.YT_POLITICS_REFRESH_TOKEN) {
    return process.env.YT_POLITICS_REFRESH_TOKEN;
  }
  if (theme === "daily-life" && process.env.YT_DAILY_REFRESH_TOKEN) {
    return process.env.YT_DAILY_REFRESH_TOKEN;
  }
  return process.env.YOUTUBE_REFRESH_TOKEN || "";
}

function resolvePrivacyStatus(theme) {
  if (theme === "politics" && process.env.YT_POLITICS_PRIVACY) {
    return process.env.YT_POLITICS_PRIVACY.toLowerCase();
  }
  return (process.env.YOUTUBE_PRIVACY_STATUS || (theme === "politics" ? "unlisted" : "public")).toLowerCase();
}

async function getAccessToken({ clientId, clientSecret, refreshToken }) {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
  });
  const data = await res.json();
  if (!res.ok || !data.access_token) {
    throw new Error(`YouTube OAuth token refresh failed: ${JSON.stringify(data).slice(0, 260)}`);
  }
  return data.access_token;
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

export async function uploadToYouTube(outputDir, options = {}) {
  loadDotEnv();
  const { dryRun = false, publishAt8Am = false, force = false } = options;
  const { absDir, storyboard, mp4Path, caption } = loadPackageFromDir(outputDir);
  const receiptPath = path.join(absDir, "upload-receipt.json");
  const receipt = fs.existsSync(receiptPath)
    ? JSON.parse(fs.readFileSync(receiptPath, "utf8").replace(/^\uFEFF/, ""))
    : {};

  if (receipt.youtube?.videoId && !force && !dryRun) {
    console.log(`  [YT] Already uploaded (${receipt.youtube.url}) -> skip (use --force to re-upload)`);
    return { skipped: true, ...receipt.youtube };
  }

  const theme = storyboard.theme || "ai-tech";
  const baseTitle = storyboard.headline || "오늘의 1분 뉴스";
  const title = (baseTitle.includes("#Shorts") ? baseTitle : `${baseTitle} #Shorts`).slice(0, 98);
  const description = caption.includes("#Shorts") ? caption : `${caption}\n#Shorts`;
  const tags = (storyboard.hashtags || [])
    .map((t) => String(t).replace(/^#/, "").trim())
    .filter(Boolean)
    .slice(0, 12);

  const desiredPrivacy = resolvePrivacyStatus(theme);
  const publishAt =
    publishAt8Am && desiredPrivacy === "public" ? resolve8AmPublishAtKst() : null;

  const metadata = {
    snippet: {
      title,
      description,
      tags,
      categoryId: CATEGORY_BY_THEME[theme] || "25",
      defaultLanguage: "ko",
      defaultAudioLanguage: "ko",
    },
    status: {
      privacyStatus: publishAt ? "private" : desiredPrivacy,
      ...(publishAt ? { publishAt } : {}),
      selfDeclaredMadeForKids: false,
    },
  };

  const clientId = process.env.YOUTUBE_CLIENT_ID || "";
  const clientSecret = process.env.YOUTUBE_CLIENT_SECRET || "";
  const refreshToken = resolveYoutubeRefreshToken(theme);
  const fileSize = fs.statSync(mp4Path).size;

  if (dryRun) {
    console.log(`\n[YT:DRY-RUN] Ready for YouTube Shorts (${theme})`);
    console.log(`  File:        ${mp4Path} (${(fileSize / 1024 / 1024).toFixed(2)} MB)`);
    console.log(`  Title:       ${metadata.snippet.title}`);
    console.log(`  Privacy:     ${metadata.status.privacyStatus}${publishAt ? ` (scheduled ${publishAt})` : ""}`);
    console.log(`  Credentials: ${clientId && clientSecret && refreshToken ? "CONFIGURED" : "NOT CONFIGURED (set YOUTUBE_CLIENT_ID/SECRET/REFRESH_TOKEN)"}`);
    return { dryRun: true, metadata, configured: Boolean(clientId && clientSecret && refreshToken) };
  }

  if (!clientId || !clientSecret || !refreshToken) {
    console.log(`  [YT] Skipped (${theme}: YOUTUBE_CLIENT_ID/SECRET/REFRESH_TOKEN 미설정)`);
    return { skipped: true, reason: "not-configured" };
  }

  const accessToken = await getAccessToken({ clientId, clientSecret, refreshToken });

  // Step 1: Initialize Resumable Upload Session
  const initRes = await fetch(
    "https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json; charset=UTF-8",
        "X-Upload-Content-Length": String(fileSize),
        "X-Upload-Content-Type": "video/mp4",
      },
      body: JSON.stringify(metadata),
    }
  );
  if (!initRes.ok) {
    throw new Error(`YouTube resumable init HTTP ${initRes.status}: ${(await initRes.text()).slice(0, 300)}`);
  }
  const uploadUrl = initRes.headers.get("location");
  if (!uploadUrl) {
    throw new Error("YouTube resumable init returned no Location header");
  }

  // Step 2: Upload MP4 binary
  console.log(`  [YT] Uploading ${(fileSize / 1024 / 1024).toFixed(2)} MB to YouTube Shorts (${theme})...`);
  const videoBuf = fs.readFileSync(mp4Path);
  const putRes = await fetch(uploadUrl, {
    method: "PUT",
    headers: {
      "Content-Length": String(fileSize),
      "Content-Type": "video/mp4",
    },
    body: videoBuf,
  });
  const putData = await putRes.json();
  if (!putRes.ok || !putData.id) {
    throw new Error(`YouTube upload HTTP ${putRes.status}: ${JSON.stringify(putData).slice(0, 300)}`);
  }

  const result = {
    videoId: putData.id,
    url: `https://youtube.com/shorts/${putData.id}`,
    privacyStatus: metadata.status.privacyStatus,
    publishAt: publishAt || null,
    uploadedAt: new Date().toISOString(),
  };
  receipt.youtube = result;
  fs.writeFileSync(receiptPath, JSON.stringify(receipt, null, 2), "utf8");
  console.log(`  ✅ [YT] Uploaded -> ${result.url}${publishAt ? ` (예약 공개: ${publishAt})` : ""}`);
  return result;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
  const publishAt8Am = args.includes("--publish-at-8am");
  const force = args.includes("--force");
  const dirArg = args.find((a) => !a.startsWith("--"));
  if (!dirArg) {
    console.error("Usage: node scripts/upload-youtube.mjs <output-dir> [--dry-run] [--publish-at-8am] [--force]");
    process.exit(1);
  }
  uploadToYouTube(dirArg, { dryRun, publishAt8Am, force }).catch((err) => {
    console.error(`[ERROR] ${err.message}`);
    process.exit(1);
  });
}
