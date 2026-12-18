#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fal } from "@fal-ai/client";
import { loadDotEnv } from "./curate-and-script.mjs";

const ANCHORS = [
  {
    name: "anchor-chic-blue",
    imagePath: "public/anchor/anchor-chic-blue.jpg",
    loopPath: "public/anchor/anchor-chic-blue-loop.mp4",
  },
  {
    name: "anchor-chic-lavender",
    imagePath: "public/anchor/anchor-chic-lavender.jpg",
    loopPath: "public/anchor/anchor-chic-lavender-loop.mp4",
  },
];

async function generateLoop(anchor, modelId, urlCache) {
  const absImg = path.resolve(process.cwd(), anchor.imagePath);
  const absLoop = path.resolve(process.cwd(), anchor.loopPath);
  if (!fs.existsSync(absImg)) {
    throw new Error(`Anchor image not found: ${absImg}`);
  }

  console.log(`\n[ANCHOR-LOOP] Uploading ${anchor.imagePath} to fal storage...`);
  const imgBuf = fs.readFileSync(absImg);
  const imageUrl = await fal.storage.upload(new Blob([imgBuf], { type: "image/jpeg" }));

  console.log(`[ANCHOR-LOOP] Generating 10s natural breathing loop via ${modelId}...`);
  const result = await fal.subscribe(modelId, {
    input: {
      image_url: imageUrl,
      start_image_url: imageUrl,
      prompt:
        "Photorealistic Korean TV female news anchor standing calmly in a bright broadcast studio, subtle natural breathing, occasional soft eye blinks, very gentle poised head micro-movements, lips naturally closed in a warm slight smile, locked tripod broadcast camera, steady studio lighting.",
      negative_prompt:
        "talking, open mouth, exaggerated gestures, walking away, camera movement, zoom, blur, distortion, flicker",
      duration: "10",
      cfg_scale: 0.45,
    },
    logs: true,
    onQueueUpdate: (u) => {
      if (u.status === "IN_PROGRESS" && u.logs?.length) {
        const last = u.logs[u.logs.length - 1]?.message;
        if (last) console.log(`  [fal] ${last}`);
      }
    },
  });

  const videoUrl = result?.data?.video?.url || result?.video?.url;
  if (!videoUrl) {
    throw new Error(`No video URL returned from ${modelId}`);
  }

  const vidRes = await fetch(videoUrl);
  if (!vidRes.ok) throw new Error(`Failed to download loop video: HTTP ${vidRes.status}`);
  fs.writeFileSync(absLoop, Buffer.from(await vidRes.arrayBuffer()));

  urlCache[anchor.name] = {
    loopPath: anchor.loopPath,
    remoteUrl: videoUrl,
    createdAt: new Date().toISOString(),
  };

  console.log(`[ANCHOR-LOOP] Saved 10s base loop -> ${absLoop}`);
}

async function main() {
  loadDotEnv();
  const falKey = process.env.FAL_KEY;
  if (!falKey) {
    console.error(
      "FAL_KEY가 .env에 설정되어 있지 않습니다.\nhttps://fal.ai 에서 키를 발급해 .env에 FAL_KEY=... 를 입력한 뒤 다시 실행하세요."
    );
    process.exit(1);
  }

  fal.config({ credentials: falKey });
  // Default to open-source Wan2.2 I2V (Apache 2.0); configurable via ANCHOR_I2V_MODEL
  const modelId =
    process.env.ANCHOR_I2V_MODEL ||
    process.env.KLING_I2V_MODEL ||
    "fal-ai/wan/v2.2-a14b/image-to-video";
  const force = process.argv.includes("--force");

  const cachePath = path.resolve(process.cwd(), "public", "anchor", "loop-urls.json");
  const urlCache = fs.existsSync(cachePath)
    ? JSON.parse(fs.readFileSync(cachePath, "utf8").replace(/^\uFEFF/, ""))
    : {};

  for (const anchor of ANCHORS) {
    const absLoop = path.resolve(process.cwd(), anchor.loopPath);
    if (fs.existsSync(absLoop) && !force) {
      console.log(`[ANCHOR-LOOP] Already exists (skip): ${anchor.loopPath} (use --force to regenerate)`);
      continue;
    }
    await generateLoop(anchor, modelId, urlCache);
  }

  fs.writeFileSync(cachePath, JSON.stringify(urlCache, null, 2), "utf8");
  console.log(`\n[ANCHOR-LOOP] 완료! 이제 매일 실행 시 Kling LipSync가 편당 ~20원으로 자동 적용됩니다.`);
}

main().catch((err) => {
  console.error(`[ERROR] ${err.message}`);
  process.exit(1);
});
