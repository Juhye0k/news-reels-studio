#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { loadDotEnv } from "./curate-and-script.mjs";

const GRAPH_VERSION = process.env.IG_GRAPH_VERSION || "v22.0";

function resolveIgCredentials(theme) {
  if (theme === "ai-tech" && process.env.IG_AI_USER_ID && process.env.IG_AI_ACCESS_TOKEN) {
    return { userId: process.env.IG_AI_USER_ID, accessToken: process.env.IG_AI_ACCESS_TOKEN };
  }
  if (theme === "politics" && process.env.IG_POLITICS_USER_ID && process.env.IG_POLITICS_ACCESS_TOKEN) {
    return { userId: process.env.IG_POLITICS_USER_ID, accessToken: process.env.IG_POLITICS_ACCESS_TOKEN };
  }
  if (theme === "daily-life" && process.env.IG_DAILY_USER_ID && process.env.IG_DAILY_ACCESS_TOKEN) {
    return { userId: process.env.IG_DAILY_USER_ID, accessToken: process.env.IG_DAILY_ACCESS_TOKEN };
  }
  return {
    userId: process.env.IG_USER_ID || "",
    accessToken: process.env.IG_ACCESS_TOKEN || "",
  };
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

async function waitForContainerReady(containerId, accessToken) {
  for (let i = 0; i < 40; i++) {
    const res = await fetch(
      `https://graph.facebook.com/${GRAPH_VERSION}/${containerId}?fields=status_code,status&access_token=${encodeURIComponent(accessToken)}`
    );
    const data = await res.json();
    const code = data?.status_code;
    if (code === "FINISHED") return true;
    if (code === "ERROR" || code === "EXPIRED") {
      throw new Error(`Instagram container failed (${code}): ${data?.status || JSON.stringify(data)}`);
    }
    await new Promise((r) => setTimeout(r, 4000));
  }
  throw new Error("Instagram container processing timed out");
}

async function waitUntil8AmKstIfClose() {
  const nowUtc = Date.now();
  const kst = new Date(nowUtc + 9 * 60 * 60 * 1000);
  const h = kst.getUTCHours();
  const m = kst.getUTCMinutes();
  // If running between 07:30 and 07:59 KST, hold publish until exact 08:00:00 KST
  if (h === 7 && m >= 30) {
    const targetUtc =
      Date.UTC(kst.getUTCFullYear(), kst.getUTCMonth(), kst.getUTCDate(), 8, 0, 0) - 9 * 60 * 60 * 1000;
    const waitMs = targetUtc - Date.now();
    if (waitMs > 0 && waitMs <= 31 * 60 * 1000) {
      console.log(`  [IG] Waiting ${Math.ceil(waitMs / 1000)}s to publish right at 08:00:00 KST...`);
      await new Promise((r) => setTimeout(r, waitMs));
    }
  }
}

export async function uploadToInstagram(outputDir, options = {}) {
  loadDotEnv();
  const { dryRun = false, publishAt8Am = false, force = false } = options;
  const { absDir, storyboard, mp4Path, caption } = loadPackageFromDir(outputDir);
  const receiptPath = path.join(absDir, "upload-receipt.json");
  const receipt = fs.existsSync(receiptPath)
    ? JSON.parse(fs.readFileSync(receiptPath, "utf8").replace(/^\uFEFF/, ""))
    : {};

  if (receipt.instagram?.mediaId && !force && !dryRun) {
    console.log(`  [IG] Already published (${receipt.instagram.mediaId}) -> skip (use --force to re-upload)`);
    return { skipped: true, ...receipt.instagram };
  }

  const theme = storyboard.theme || "ai-tech";
  const { userId, accessToken } = resolveIgCredentials(theme);
  const fileSize = fs.statSync(mp4Path).size;
  const publicBaseUrl = (process.env.IG_PUBLIC_BASE_URL || "").replace(/\/+$/, "");

  if (dryRun) {
    console.log(`\n[IG:DRY-RUN] Ready for Instagram Reels (${theme})`);
    console.log(`  File:        ${mp4Path} (${(fileSize / 1024 / 1024).toFixed(2)} MB)`);
    console.log(`  Mode:        ${publicBaseUrl ? `public video_url (${publicBaseUrl}/...)` : "resumable binary upload (rupload.facebook.com)"}`);
    console.log(`  Caption:     ${caption.split("\n")[0]} (${caption.length} chars)`);
    console.log(`  Credentials: ${userId && accessToken ? "CONFIGURED" : "NOT CONFIGURED (set IG_USER_ID & IG_ACCESS_TOKEN)"}`);
    return { dryRun: true, configured: Boolean(userId && accessToken) };
  }

  if (!userId || !accessToken) {
    console.log(`  [IG] Skipped (${theme}: IG_USER_ID / IG_ACCESS_TOKEN 미설정)`);
    return { skipped: true, reason: "not-configured" };
  }

  // Step 1: Create Reels media container (resumable local binary OR public URL)
  const createParams = new URLSearchParams({
    media_type: "REELS",
    caption: caption.slice(0, 2150),
    share_to_feed: "true",
    access_token: accessToken,
  });

  if (publicBaseUrl) {
    const relUrl = `${publicBaseUrl}/${theme}/${storyboard.date}/${storyboard.slug}/${path.basename(mp4Path)}`;
    createParams.set("video_url", relUrl);
  } else {
    createParams.set("upload_type", "resumable");
  }

  const initRes = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${userId}/media`, {
    method: "POST",
    body: createParams,
  });
  const initData = await initRes.json();
  if (!initRes.ok || !initData.id) {
    throw new Error(`Instagram container init HTTP ${initRes.status}: ${JSON.stringify(initData).slice(0, 300)}`);
  }
  const containerId = initData.id;

  // Step 2: Upload local binary via rupload.facebook.com if resumable
  if (!publicBaseUrl) {
    const uploadUri = initData.uri || `https://rupload.facebook.com/ig-api-upload/${GRAPH_VERSION}/${containerId}`;
    console.log(`  [IG] Streaming ${(fileSize / 1024 / 1024).toFixed(2)} MB to Instagram Reels (${theme})...`);
    const videoBuf = fs.readFileSync(mp4Path);
    const upRes = await fetch(uploadUri, {
      method: "POST",
      headers: {
        Authorization: `OAuth ${accessToken}`,
        offset: "0",
        file_size: String(fileSize),
        "Content-Type": "application/octet-stream",
      },
      body: videoBuf,
    });
    const upData = await upRes.json();
    if (!upRes.ok || !upData.success) {
      throw new Error(`Instagram binary upload HTTP ${upRes.status}: ${JSON.stringify(upData).slice(0, 300)}`);
    }
  }

  // Step 3: Poll until Meta finishes processing
  await waitForContainerReady(containerId, accessToken);

  if (publishAt8Am) {
    await waitUntil8AmKstIfClose();
  }

  // Step 4: Publish Reels container
  const pubRes = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${userId}/media_publish`, {
    method: "POST",
    body: new URLSearchParams({
      creation_id: containerId,
      access_token: accessToken,
    }),
  });
  const pubData = await pubRes.json();
  if (!pubRes.ok || !pubData.id) {
    throw new Error(`Instagram publish HTTP ${pubRes.status}: ${JSON.stringify(pubData).slice(0, 300)}`);
  }

  const result = {
    mediaId: pubData.id,
    containerId,
    publishedAt: new Date().toISOString(),
  };
  receipt.instagram = result;
  fs.writeFileSync(receiptPath, JSON.stringify(receipt, null, 2), "utf8");
  console.log(`  ✅ [IG] Published Reels -> mediaId=${result.mediaId}`);
  return result;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
  const publishAt8Am = args.includes("--publish-at-8am");
  const force = args.includes("--force");
  const dirArg = args.find((a) => !a.startsWith("--"));
  if (!dirArg) {
    console.error("Usage: node scripts/upload-instagram.mjs <output-dir> [--dry-run] [--publish-at-8am] [--force]");
    process.exit(1);
  }
  uploadToInstagram(dirArg, { dryRun, publishAt8Am, force }).catch((err) => {
    console.error(`[ERROR] ${err.message}`);
    process.exit(1);
  });
}
