#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { fal } from "@fal-ai/client";
import { loadDotEnv } from "./curate-and-script.mjs";

function getMimeForExt(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".mp4") return "video/mp4";
  if (ext === ".mp3") return "audio/mpeg";
  if (ext === ".wav") return "audio/wav";
  if (ext === ".png") return "image/png";
  return "image/jpeg";
}

function toDataUri(absPath) {
  const mime = getMimeForExt(absPath);
  const b64 = fs.readFileSync(absPath).toString("base64");
  return `data:${mime};base64,${b64}`;
}

async function uploadLocalToFal(absPath) {
  const buf = fs.readFileSync(absPath);
  const blob = new Blob([buf], { type: getMimeForExt(absPath) });
  return fal.storage.upload(blob);
}

async function downloadVideo(url, outAbsPath) {
  const res = await fetch(url, { redirect: "follow" });
  if (!res.ok) throw new Error(`Failed to download lip-sync MP4: HTTP ${res.status}`);
  fs.writeFileSync(outAbsPath, Buffer.from(await res.arrayBuffer()));
  return outAbsPath;
}

/**
 * Backend 1: Replicate Open-Source Models
 * Supports:
 *   - Image + Audio direct: InfiniteTalk, Wan2.2-S2V
 *   - Video + Audio dubbing: LatentSync 1.6 (Apache 2.0), MuseTalk 1.5 (MIT)
 */
async function runReplicateOpenSource({ anchorImageRel, anchorAbsPath, audioAbsPath, outAbsPath }) {
  const token = process.env.REPLICATE_API_TOKEN;
  if (!token) throw new Error("REPLICATE_API_TOKEN is not configured");

  const modelSpec = process.env.REPLICATE_LIPSYNC_MODEL || "bytedance/latentsync";
  const mode = (process.env.REPLICATE_LIPSYNC_MODE || "auto").toLowerCase();
  const baseName = path.basename(anchorImageRel, path.extname(anchorImageRel));
  const loopAbs = path.resolve(process.cwd(), "public", "anchor", `${baseName}-loop.mp4`);

  const useImageDirect =
    mode === "image" ||
    /infinitetalk|wan.*s2v|hallo|echomimic|sonic|sadtalker/i.test(modelSpec);

  const audioDataUri = toDataUri(audioAbsPath);
  let input;

  if (useImageDirect) {
    input = {
      image: toDataUri(anchorAbsPath),
      audio: audioDataUri,
      prompt:
        "Photorealistic Korean female TV news anchor speaking naturally in a bright broadcast studio, subtle head movement, clear lip synchronization",
    };
  } else {
    if (!fs.existsSync(loopAbs)) {
      throw new Error(
        `베이스 루프 영상(public/anchor/${baseName}-loop.mp4)이 없습니다. 'npm run anchor:loop'로 오픈소스 Wan2.2 루프를 1회 생성하거나 REPLICATE_LIPSYNC_MODE=image(InfiniteTalk/Wan2.2-S2V)를 사용하세요.`
      );
    }
    input = {
      video: toDataUri(loopAbs),
      audio: audioDataUri,
    };
  }

  let endpoint;
  let body;
  if (modelSpec.includes(":")) {
    const [, version] = modelSpec.split(":");
    endpoint = "https://api.replicate.com/v1/predictions";
    body = { version, input };
  } else {
    endpoint = `https://api.replicate.com/v1/models/${modelSpec}/predictions`;
    body = { input };
  }

  console.log(`  [LIPSYNC:replicate-oss] Calling ${modelSpec} (mode=${useImageDirect ? "image+audio" : "video+audio"})...`);
  const res = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      Prefer: "wait=60",
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    throw new Error(`Replicate HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
  }

  let pred = await res.json();
  while (pred.status === "starting" || pred.status === "processing") {
    await new Promise((r) => setTimeout(r, 3000));
    const poll = await fetch(pred.urls.get, { headers: { Authorization: `Bearer ${token}` } });
    pred = await poll.json();
  }
  if (pred.status !== "succeeded") {
    throw new Error(`Replicate prediction ${pred.status}: ${pred.error || "unknown"}`);
  }

  const outUrl = Array.isArray(pred.output)
    ? pred.output[0]
    : typeof pred.output === "string"
      ? pred.output
      : pred.output?.video || pred.output?.url;
  if (!outUrl) throw new Error("Replicate returned no output video URL");
  return downloadVideo(outUrl, outAbsPath);
}

/**
 * Backend 2: Self-hosted Open-Source GPU Server (ComfyUI / FastAPI / RunPod / Modal)
 * Runs LatentSync 1.6 / MuseTalk 1.5 / InfiniteTalk / Wan2.2-S2V on your own GPU
 */
async function runOssHttpServer({ anchorImageRel, anchorAbsPath, audioAbsPath, outAbsPath }) {
  const apiUrl = process.env.OSS_VIDEO_API_URL;
  if (!apiUrl) throw new Error("OSS_VIDEO_API_URL is not configured");

  const baseName = path.basename(anchorImageRel, path.extname(anchorImageRel));
  const loopAbs = path.resolve(process.cwd(), "public", "anchor", `${baseName}-loop.mp4`);

  const headers = { "Content-Type": "application/json" };
  if (process.env.OSS_VIDEO_API_KEY) {
    headers.Authorization = `Bearer ${process.env.OSS_VIDEO_API_KEY}`;
  }

  const payload = {
    model: process.env.LIPSYNC_MODEL || "musetalk-1.5",
    image_base64: fs.readFileSync(anchorAbsPath).toString("base64"),
    audio_base64: fs.readFileSync(audioAbsPath).toString("base64"),
    audio_mime: getMimeForExt(audioAbsPath),
    ...(fs.existsSync(loopAbs)
      ? { video_base64: fs.readFileSync(loopAbs).toString("base64") }
      : {}),
  };

  console.log(`  [LIPSYNC:oss-http] Calling self-hosted open-source server (${apiUrl})...`);
  const res = await fetch(apiUrl, {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(`OSS Video Server HTTP ${res.status}: ${(await res.text()).slice(0, 260)}`);
  }

  const ct = (res.headers.get("content-type") || "").toLowerCase();
  if (ct.includes("application/json")) {
    const data = await res.json();
    if (data.video_url) return downloadVideo(data.video_url, outAbsPath);
    if (data.video_base64) {
      fs.writeFileSync(outAbsPath, Buffer.from(data.video_base64, "base64"));
      return outAbsPath;
    }
    throw new Error("OSS Video Server JSON contained neither video_url nor video_base64");
  }
  fs.writeFileSync(outAbsPath, Buffer.from(await res.arrayBuffer()));
  return outAbsPath;
}

/**
 * Backend 3: fal.ai (supports custom open-source fal endpoints OR Kling / Fabric / OmniHuman)
 */
async function runFalBackend({ anchorImageRel, anchorAbsPath, audioAbsPath, outAbsPath }) {
  const falKey = process.env.FAL_KEY;
  if (!falKey) throw new Error("FAL_KEY is not configured");
  fal.config({ credentials: falKey });

  const model = (process.env.LIPSYNC_MODEL || "kling-lipsync").toLowerCase();
  const customEndpoint = process.env.FAL_LIPSYNC_ENDPOINT || "";

  if (customEndpoint) {
    const imageUrl = await uploadLocalToFal(anchorAbsPath);
    const audioUrl = await uploadLocalToFal(audioAbsPath);
    console.log(`  [LIPSYNC:fal] Calling ${customEndpoint}...`);
    const result = await fal.subscribe(customEndpoint, {
      input: { image_url: imageUrl, audio_url: audioUrl },
    });
    const outUrl = result?.data?.video?.url || result?.video?.url;
    if (!outUrl) throw new Error(`${customEndpoint} returned no video URL`);
    return downloadVideo(outUrl, outAbsPath);
  }

  if (model === "kling-lipsync") {
    const baseName = path.basename(anchorImageRel, path.extname(anchorImageRel));
    const loopRel = `anchor/${baseName}-loop.mp4`;
    const loopAbs = path.resolve(process.cwd(), "public", loopRel);
    const cachePath = path.resolve(process.cwd(), "public", "anchor", "loop-urls.json");
    const cache = fs.existsSync(cachePath)
      ? JSON.parse(fs.readFileSync(cachePath, "utf8").replace(/^\uFEFF/, ""))
      : {};

    let videoUrl = cache[baseName]?.remoteUrl;
    if (!videoUrl) {
      if (!fs.existsSync(loopAbs)) {
        throw new Error(`10초 베이스 루프 영상(${loopRel})이 없습니다. 먼저 'npm run anchor:loop'를 1회 실행하세요.`);
      }
      videoUrl = await uploadLocalToFal(loopAbs);
      cache[baseName] = { loopPath: `public/${loopRel}`, remoteUrl: videoUrl, cachedAt: new Date().toISOString() };
      fs.writeFileSync(cachePath, JSON.stringify(cache, null, 2), "utf8");
    }

    const audioUrl = await uploadLocalToFal(audioAbsPath);
    console.log(`  [LIPSYNC:fal] Calling fal-ai/kling-video/lipsync/audio-to-video...`);
    const result = await fal.subscribe("fal-ai/kling-video/lipsync/audio-to-video", {
      input: { video_url: videoUrl, audio_url: audioUrl },
    });
    const outUrl = result?.data?.video?.url || result?.video?.url;
    if (!outUrl) throw new Error("Kling LipSync returned no video URL");
    return downloadVideo(outUrl, outAbsPath);
  }

  const endpoint =
    model === "omnihuman" ? "fal-ai/bytedance/omnihuman" : "fal-ai/veed/fabric";
  const imageUrl = await uploadLocalToFal(anchorAbsPath);
  const audioUrl = await uploadLocalToFal(audioAbsPath);
  console.log(`  [LIPSYNC:fal] Calling ${endpoint}...`);
  const result = await fal.subscribe(endpoint, {
    input: {
      image_url: imageUrl,
      audio_url: audioUrl,
      ...(model === "veed-fabric" ? { resolution: "720p" } : {}),
    },
  });
  const outUrl = result?.data?.video?.url || result?.video?.url;
  if (!outUrl) throw new Error(`${endpoint} returned no video URL`);
  return downloadVideo(outUrl, outAbsPath);
}

function detectBackend() {
  const explicit = (process.env.LIPSYNC_BACKEND || "").toLowerCase();
  if (explicit) return explicit;
  if (process.env.OSS_VIDEO_API_URL) return "oss-http";
  if (process.env.REPLICATE_API_TOKEN) return "replicate";
  if (process.env.FAL_KEY) return "fal";
  return "none";
}

export async function generateOpeningLipSync(storyboardPath, options = {}) {
  loadDotEnv();
  const { outJsonPath = null } = options;
  const absInput = path.resolve(process.cwd(), storyboardPath);
  const storyboard = JSON.parse(fs.readFileSync(absInput, "utf8").replace(/^\uFEFF/, ""));

  const backend = detectBackend();
  const model = (process.env.LIPSYNC_MODEL || "").toLowerCase();

  if (backend === "none" || model === "none") {
    console.log(
      `[LIPSYNC] Skipped (오픈소스 백엔드 미설정: REPLICATE_API_TOKEN / OSS_VIDEO_API_URL / FAL_KEY) -> 정지 아나운서 모션 폴백 사용`
    );
    return { storyboard, skipped: true };
  }

  const defaultAnchor =
    storyboard.theme === "politics"
      ? "anchor/anchor-chic-lavender.jpg"
      : "anchor/anchor-chic-blue.jpg";
  const anchorImageRel = storyboard.anchorImagePath || defaultAnchor;
  const anchorAbsPath = path.resolve(process.cwd(), "public", anchorImageRel);

  const renderedDir = path.resolve(process.cwd(), "public", "anchor", "rendered");
  fs.mkdirSync(renderedDir, { recursive: true });

  for (let i = 0; i < storyboard.scenes.length; i++) {
    const scene = storyboard.scenes[i];
    const isAnchor = scene.layout ? scene.layout === "anchor" : i === 0;
    if (!isAnchor || scene.anchorVideoPath || !scene.audioPath) continue;

    const audioAbsPath = path.resolve(process.cwd(), "public", scene.audioPath);
    if (!fs.existsSync(audioAbsPath)) continue;

    const outFileName = `${storyboard.theme}-${storyboard.slug}-${scene.id}.mp4`;
    const outAbsPath = path.join(renderedDir, outFileName);

    try {
      if (backend === "replicate") {
        await runReplicateOpenSource({ anchorImageRel, anchorAbsPath, audioAbsPath, outAbsPath });
      } else if (backend === "oss-http") {
        await runOssHttpServer({ anchorImageRel, anchorAbsPath, audioAbsPath, outAbsPath });
      } else if (backend === "fal") {
        await runFalBackend({ anchorImageRel, anchorAbsPath, audioAbsPath, outAbsPath });
      } else {
        throw new Error(`Unknown LIPSYNC_BACKEND: ${backend}`);
      }

      scene.anchorVideoPath = `anchor/rendered/${outFileName}`;
      console.log(`  [LIPSYNC] ${scene.id} ready -> ${scene.anchorVideoPath}`);
    } catch (err) {
      console.warn(`  [WARN] Lip-sync(${backend}) failed for ${scene.id}: ${err.message} (정지 아나운서 모션 폴백)`);
    }
  }

  const targetOut = outJsonPath ? path.resolve(process.cwd(), outJsonPath) : absInput;
  fs.writeFileSync(targetOut, JSON.stringify(storyboard, null, 2), "utf8");
  return { storyboard, resolvedPath: targetOut };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const inputPath = process.argv.slice(2).find((a) => !a.startsWith("--"));
  if (!inputPath) {
    console.error("Usage: node scripts/generate-lipsync.mjs <resolved-storyboard.json>");
    process.exit(1);
  }
  generateOpeningLipSync(inputPath).catch((err) => {
    console.error(`[ERROR] ${err.message}`);
    process.exit(1);
  });
}
