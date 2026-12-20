#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { pathToFileURL } from "node:url";
import { loadDotEnv } from "./curate-and-script.mjs";
import { classifyMediaTier, isCopyrightSafeMode, searchCopyrightSafePhotos } from "./copyright-safe-media.mjs";

const MANUAL_EXTS = [".mp4", ".webm", ".mov", ".jpg", ".jpeg", ".png", ".webp"];

function inferExtFromContentType(contentType = "", fallbackUrl = "", kind = "image") {
  const ct = contentType.toLowerCase();
  if (ct.includes("video/mp4")) return "mp4";
  if (ct.includes("video/webm")) return "webm";
  if (ct.includes("image/png")) return "png";
  if (ct.includes("image/webp")) return "webp";
  if (ct.includes("image/jpeg") || ct.includes("image/jpg")) return "jpg";

  const extMatch = fallbackUrl.split("?")[0].match(/\.(mp4|webm|png|webp|jpe?g)$/i);
  if (extMatch) {
    const e = extMatch[1].toLowerCase();
    return e === "jpeg" ? "jpg" : e;
  }
  return kind === "video" ? "mp4" : "jpg";
}

function isValidMediaBuffer(buf, kind) {
  if (!buf || buf.length < (kind === "video" ? 30000 : 14000)) return false;
  if (kind === "image") {
    const isJpeg = buf[0] === 0xff && buf[1] === 0xd8;
    const isPng = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
    const isWebp = buf.slice(0, 4).toString("ascii") === "RIFF" && buf.slice(8, 12).toString("ascii") === "WEBP";
    return isJpeg || isPng || isWebp;
  }
  // Video: MP4 (ftyp) or WebM/MKV (0x1A 0x45 0xDF 0xA3)
  const isMp4 = buf.slice(4, 8).toString("ascii") === "ftyp";
  const isWebm = buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3;
  return isMp4 || isWebm;
}

async function downloadMediaBuffer(url, kind = "image", referer = "") {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), kind === "video" ? 30000 : 16000);
  try {
    const headers = {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
      Accept: kind === "video" ? "video/mp4,video/webm,video/*;q=0.9,*/*;q=0.5" : "image/avif,image/webp,image/png,image/jpeg,*/*;q=0.5",
    };
    if (referer) headers.Referer = referer;

    const res = await fetch(url, { redirect: "follow", signal: controller.signal, headers });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const contentType = (res.headers.get("content-type") || "").toLowerCase();
    if (contentType.includes("text/html") || contentType.includes("svg")) {
      throw new Error(`Invalid content-type: ${contentType}`);
    }
    const buf = Buffer.from(await res.arrayBuffer());
    const detectedKind = contentType.startsWith("video/") ? "video" : kind;
    if (!isValidMediaBuffer(buf, detectedKind)) {
      throw new Error(`Invalid or too-small ${detectedKind} buffer (${buf.length} bytes)`);
    }
    const ext = inferExtFromContentType(contentType, res.url || url, detectedKind);
    const hash = crypto.createHash("sha1").update(buf).digest("hex");
    return { buf, ext, kind: detectedKind, hash };
  } finally {
    clearTimeout(timer);
  }
}

function buildFallbackQueries(query) {
  const words = String(query || "")
    .replace(/[^a-zA-Z0-9가-힣\s]/g, " ")
    .trim()
    .split(/\s+/)
    .filter((w) => w.length >= 2);
  const queries = [query];
  if (words.length >= 2) queries.push(words.slice(0, 2).join(" "));
  if (words.length >= 3) queries.push(`${words[0]} ${words[words.length - 1]}`);
  if (words.length >= 1) queries.push(words[0]);
  return [...new Set(queries.filter(Boolean))];
}

// Tier 3A: Pexels HD Video (preferred video B-roll when PEXELS_API_KEY is set)
async function searchPexelsVideo(query, apiKey, destDir, sceneId, usedHashes) {
  for (const q of buildFallbackQueries(query)) {
    const vidUrl = `https://api.pexels.com/videos/search?query=${encodeURIComponent(q)}&orientation=portrait&per_page=5`;
    const vidRes = await fetch(vidUrl, { headers: { Authorization: apiKey } });
    if (!vidRes.ok) continue;
    const vidData = await vidRes.json();
    for (const video of (vidData.videos || []).slice(0, 4)) {
      const file =
        (video?.video_files || []).find(
          (f) => f.file_type === "video/mp4" && f.width >= 720 && f.width <= 1440
        ) || (video?.video_files || []).find((f) => f.file_type === "video/mp4");
      if (!file?.link) continue;
      try {
        const dl = await downloadMediaBuffer(file.link, "video");
        if (usedHashes.has(dl.hash)) continue;
        usedHashes.add(dl.hash);
        const dest = path.join(destDir, `${sceneId}.${dl.ext}`);
        fs.writeFileSync(dest, dl.buf);
        return { kind: "video", ext: dl.ext, credit: "관련 영상: Pexels" };
      } catch {
        continue;
      }
    }
  }
  return null;
}

// Tier 3B: Pixabay HD Video (optional free PIXABAY_API_KEY)
async function searchPixabayVideo(query, apiKey, destDir, sceneId, usedHashes) {
  for (const q of buildFallbackQueries(query)) {
    const url = `https://pixabay.com/api/videos/?key=${encodeURIComponent(apiKey)}&q=${encodeURIComponent(q)}&per_page=5&safesearch=true`;
    const res = await fetch(url);
    if (!res.ok) continue;
    const data = await res.json();
    for (const hit of (data.hits || []).slice(0, 4)) {
      const link = hit?.videos?.medium?.url || hit?.videos?.small?.url;
      if (!link) continue;
      try {
        const dl = await downloadMediaBuffer(link, "video");
        if (usedHashes.has(dl.hash)) continue;
        usedHashes.add(dl.hash);
        const dest = path.join(destDir, `${sceneId}.${dl.ext}`);
        fs.writeFileSync(dest, dl.buf);
        return { kind: "video", ext: dl.ext, credit: "관련 영상: Pixabay" };
      } catch {
        continue;
      }
    }
  }
  return null;
}

// Tier 3C: Zero-key Wikimedia Commons Video search (strict relevance check to avoid unrelated military/archive clips)
async function searchWikimediaVideo(query, destDir, sceneId, usedHashes) {
  const queryKeywords = String(query || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !/^(the|and|for|with|from|into|using)$/.test(w));

  for (const q of buildFallbackQueries(query).slice(0, 2)) {
    const apiUrl =
      `https://commons.wikimedia.org/w/api.php?action=query&generator=search` +
      `&gsrnamespace=6&gsrsearch=${encodeURIComponent(`${q} filetype:video`)}&gsrlimit=8` +
      `&prop=imageinfo&iiprop=url|mime|size&format=json`;
    const res = await fetch(apiUrl, {
      headers: { "User-Agent": "NewsReelsStudio/3.0 (educational-media-automation)" },
    });
    if (!res.ok) continue;
    const data = await res.json();
    const pages = Object.values(data?.query?.pages || {});
    const candidates = pages
      .map((p) => ({ title: p.title || "", info: p.imageinfo?.[0] }))
      .filter((c) => {
        if (!c.info) return false;
        if (c.info.mime !== "video/webm" && c.info.mime !== "video/mp4") return false;
        if ((c.info.size || 0) <= 40000 || (c.info.size || 0) >= 18 * 1024 * 1024) return false;
        if (/spoken|pronunciation|logo|army|military|marine|soldier|combat|radio|newsreel|dvids|pentagon|interview/i.test(c.title)) {
          return false;
        }
        const lowerTitle = c.title.toLowerCase();
        const matchCount = queryKeywords.filter((kw) => lowerTitle.includes(kw)).length;
        return matchCount >= Math.min(2, queryKeywords.length);
      });
    for (const cand of candidates.slice(0, 2)) {
      try {
        const dl = await downloadMediaBuffer(cand.info.url, "video");
        if (usedHashes.has(dl.hash)) continue;
        usedHashes.add(dl.hash);
        const dest = path.join(destDir, `${sceneId}.${dl.ext}`);
        fs.writeFileSync(dest, dl.buf);
        return { kind: "video", ext: dl.ext, credit: "관련 영상: Wikimedia" };
      } catch {
        continue;
      }
    }
  }
  return null;
}

// Tier 4A: Pexels HD Photo
async function searchPexelsPhoto(query, apiKey, destDir, sceneId, usedHashes) {
  const photoUrl = `https://api.pexels.com/v1/search?query=${encodeURIComponent(query)}&orientation=portrait&per_page=5`;
  const photoRes = await fetch(photoUrl, { headers: { Authorization: apiKey } });
  if (!photoRes.ok) return null;
  const photoData = await photoRes.json();
  for (const photo of (photoData.photos || []).slice(0, 4)) {
    const src = photo?.src?.large2x || photo?.src?.large || photo?.src?.original;
    if (!src) continue;
    try {
      const dl = await downloadMediaBuffer(src, "image");
      if (usedHashes.has(dl.hash)) continue;
      usedHashes.add(dl.hash);
      const dest = path.join(destDir, `${sceneId}.${dl.ext}`);
      fs.writeFileSync(dest, dl.buf);
      return { kind: "image", ext: dl.ext, credit: "관련 자료: Pexels" };
    } catch {
      continue;
    }
  }
  return null;
}

// Tier 4B: Zero-key Openverse CC Photo (with strict anti-meme/screenshot filter)
async function searchOpenversePhoto(query, destDir, sceneId, usedHashes) {
  for (const q of buildFallbackQueries(query)) {
    const apiUrl = `https://api.openverse.org/v1/images/?q=${encodeURIComponent(q)}&page_size=12&license_type=commercial`;
    const res = await fetch(apiUrl, {
      headers: { "User-Agent": "NewsReelsStudio/3.0 (media-automation)" },
    });
    if (!res.ok) continue;
    const data = await res.json();
    const items = (data.results || []).filter(
      (r) =>
        r.url &&
        (r.width || 0) >= 700 &&
        (r.height || 0) >= 480 &&
        !/\.svg(\?|$)|\.gif(\?|$)/i.test(r.url) &&
        !/meme|screenshot|overview|comic|cartoon|clipart|logo|icon/i.test(`${r.title || ""} ${r.url}`)
    );
    for (const item of items.slice(0, 5)) {
      try {
        const dl = await downloadMediaBuffer(item.url, "image");
        if (usedHashes.has(dl.hash)) continue;
        usedHashes.add(dl.hash);
        const dest = path.join(destDir, `${sceneId}.${dl.ext}`);
        fs.writeFileSync(dest, dl.buf);
        const providerName = item.source ? `관련 자료: Openverse (${item.source})` : "관련 자료: Openverse";
        return { kind: "image", ext: dl.ext, credit: providerName };
      } catch {
        continue;
      }
    }
  }
  return null;
}

// Tier 4C: Zero-key Wikimedia Commons High-Res Photo (strict anti-meme/screenshot/logo filter)
async function searchWikimediaPhoto(query, destDir, sceneId, usedHashes) {
  for (const q of buildFallbackQueries(query)) {
    const apiUrl =
      `https://commons.wikimedia.org/w/api.php?action=query&generator=search` +
      `&gsrnamespace=6&gsrsearch=${encodeURIComponent(q)}&gsrlimit=12` +
      `&prop=imageinfo&iiprop=url|mime|size&iiurlwidth=1280&format=json`;
    const res = await fetch(apiUrl, {
      headers: { "User-Agent": "NewsReelsStudio/3.0 (educational-media-automation)" },
    });
    if (!res.ok) continue;
    const data = await res.json();
    const pages = Object.values(data?.query?.pages || {});
    const candidates = pages
      .map((p) => ({ title: p.title || "", info: p.imageinfo?.[0] }))
      .filter(
        (c) =>
          c.info &&
          (c.info.mime === "image/jpeg" || c.info.mime === "image/png") &&
          (c.info.width || 0) >= 700 &&
          (c.info.height || 0) >= 480 &&
          !/logo|icon|map|flag|diagram|signature|meme|screenshot|overview|tomato|comic|cartoon|coat_of_arms|seal|emblem|chart|graph|pdf|page_/i.test(
            c.title
          )
      );
    for (const cand of candidates.slice(0, 4)) {
      const imgUrl = cand.info.thumburl || cand.info.url;
      if (!imgUrl) continue;
      try {
        const dl = await downloadMediaBuffer(imgUrl, "image");
        if (usedHashes.has(dl.hash)) continue;
        usedHashes.add(dl.hash);
        const dest = path.join(destDir, `${sceneId}.${dl.ext}`);
        fs.writeFileSync(dest, dl.buf);
        return { kind: "image", ext: dl.ext, credit: "관련 자료: Wikimedia" };
      } catch {
        continue;
      }
    }
  }
  return null;
}

export async function populateStoryboardMedia(storyboardPath, options = {}) {
  loadDotEnv();
  const { outJsonPath = null } = options;
  const absInput = path.resolve(process.cwd(), storyboardPath);
  const storyboard = JSON.parse(fs.readFileSync(absInput, "utf8").replace(/^\uFEFF/, ""));

  const mediaDirName = `${storyboard.theme}-${storyboard.slug}`;
  const publicMediaDir = path.resolve(process.cwd(), "public", "media", mediaDirName);
  fs.mkdirSync(publicMediaDir, { recursive: true });

  const pexelsKey = process.env.PEXELS_API_KEY || "";
  const pixabayKey = process.env.PIXABAY_API_KEY || "";

  // Authentic original source media pool (priority 1: official X/blog -> priority 2: article photos)
  const sourcePool = Array.isArray(storyboard.sourceMedia) ? [...storyboard.sourceMedia] : [];
  const usedSourceIndexes = new Set();
  const usedHashes = new Set();

  // Safety Net: if >= 3 authentic source media exist but LLM only marked < 3 scenes as "media",
  // auto-promote up to 3 content scenes (keeping at least 1 article-highlight for trust)
  const contentScenes = storyboard.scenes.filter((s) => s.layout !== "anchor" && s.role !== "cta");
  const currentMediaCount = contentScenes.filter(
    (s, idx) => (s.visualMode || (idx === 0 ? "media" : "article-highlight")) === "media"
  ).length;
  const targetMediaCount = Math.min(3, sourcePool.length);
  if (currentMediaCount < targetMediaCount) {
    let needed = targetMediaCount - currentMediaCount;
    // Prefer promoting s3, s4, s5 first (preserving s2 article-highlight!)
    const promotableOrder = [2, 3, 4, 1, 0];
    for (const idx of promotableOrder) {
      if (needed <= 0) break;
      const sc = contentScenes[idx];
      if (!sc || sc.visualMode === "media") continue;
      if (sc.visualMode === "article-highlight" && idx === 1) continue;
      sc.visualMode = "media";
      needed--;
    }
  }

  function scoreSourceMatch(scene, item) {
    const text = `${scene.visualTitle || ""} ${scene.caseDetail || ""} ${scene.narration || ""}`.toLowerCase();
    const alt = `${item.alt || ""} ${item.credit || ""}`.toLowerCase();
    if (!alt) return 0;
    const tokens = alt
      .replace(/[^a-z0-9가-힣\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 2 && !/^(사진|자료|대표|보도|갈무리|제공|이미지|홈페이지|공식|원문)$/.test(w));
    return tokens.reduce((acc, tok) => acc + (text.includes(tok) ? 2 : 0), 0);
  }

  async function pullBestOriginalSourceMedia(scene) {
    // 1) Try explicit LLM-selected sourceMediaIndex (1-based) first
    const preferredIdx =
      Number.isInteger(scene.sourceMediaIndex) && scene.sourceMediaIndex >= 1
        ? scene.sourceMediaIndex - 1
        : -1;
    const orderedIndexes = [];
    if (preferredIdx >= 0 && preferredIdx < sourcePool.length && !usedSourceIndexes.has(preferredIdx)) {
      orderedIndexes.push(preferredIdx);
    }

    // 2) Rank remaining unused assets by semantic alt match + priority
    const remaining = sourcePool
      .map((item, idx) => ({ item, idx, score: scoreSourceMatch(scene, item) }))
      .filter(({ idx }) => !usedSourceIndexes.has(idx) && idx !== preferredIdx)
      .sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        return (a.item.priority || 2) - (b.item.priority || 2);
      });
    for (const r of remaining) orderedIndexes.push(r.idx);

    for (const idx of orderedIndexes) {
      const item = sourcePool[idx];
      usedSourceIndexes.add(idx);
      if (!item?.url) continue;
      if (isCopyrightSafeMode() && (item.kind || "image") === "image" &&
          classifyMediaTier(item.url, `${item.alt || ""} ${item.credit || ""}`) === "blocked") {
        continue;
      }
      try {
        const dl = await downloadMediaBuffer(item.url, item.kind || "image", item.sourcePage || "");
        if (usedHashes.has(dl.hash)) continue;
        usedHashes.add(dl.hash);
        const dest = path.join(publicMediaDir, `${scene.id}.${dl.ext}`);
        fs.writeFileSync(dest, dl.buf);
        return {
          kind: dl.kind,
          ext: dl.ext,
          credit: item.credit || "자료: 기사 원문",
          isOriginal: true,
        };
      } catch {
        continue;
      }
    }
    return null;
  }

  for (let i = 0; i < storyboard.scenes.length; i++) {
    const scene = storyboard.scenes[i];
    if (scene.layout === "anchor" || scene.role === "cta") continue;

    // Tier 0: Local manual override dropped by user in public/media/<key>/<sceneId>.*
    let foundManual = false;
    for (const ext of MANUAL_EXTS) {
      const candidate = path.join(publicMediaDir, `${scene.id}${ext}`);
      if (fs.existsSync(candidate) && fs.statSync(candidate).size > 2048) {
        const rel = `media/${mediaDirName}/${scene.id}${ext}`;
        const buf = fs.readFileSync(candidate);
        usedHashes.add(crypto.createHash("sha1").update(buf).digest("hex"));
        if (ext === ".mp4" || ext === ".webm" || ext === ".mov") {
          scene.videoPath = rel;
        } else {
          scene.imagePath = rel;
        }
        scene.visualMode = "media";
        scene.mediaCredit = scene.mediaCredit || "자료화면";
        console.log(`  [MEDIA:LOCAL] ${scene.id} -> ${rel}`);
        foundManual = true;
        break;
      }
    }
    if (foundManual) continue;
    if (scene.videoPath || scene.imagePath) continue;

    // Respect explicit Editorial Card scenes (article-highlight / spec-board / compare-card):
    const requestedMode = scene.visualMode || (i === 0 ? "media" : "article-highlight");
    if (requestedMode !== "media") {
      console.log(`  [VISUAL:${requestedMode.toUpperCase()}] ${scene.id} -> editorial card (no forced stock photo)`);
      continue;
    }

    const query = (scene.mediaQuery || storyboard.headline || "technology news").trim();
    const isHookScene = i === 0;
    let fetched = null;

    // Tier 1 & 2: Authentic Official X Demo / Official Blog / News Article Media FIRST!
    fetched = await pullBestOriginalSourceMedia(scene);

    // Tier 3: Optional HD Stock VIDEO when PEXELS_API_KEY / PIXABAY_API_KEY is configured
    if (!fetched && pexelsKey) {
      try {
        fetched = await searchPexelsVideo(query, pexelsKey, publicMediaDir, scene.id, usedHashes);
      } catch (err) {
        console.warn(`  [WARN] Pexels video search failed for ${scene.id}: ${err.message}`);
      }
    }
    if (!fetched && pixabayKey) {
      try {
        fetched = await searchPixabayVideo(query, pixabayKey, publicMediaDir, scene.id, usedHashes);
      } catch (err) {
        console.warn(`  [WARN] Pixabay video search failed for ${scene.id}: ${err.message}`);
      }
    }

    // Tier 3.5: Copyright-Safe Open-License Landscape Photo (Wikimedia Commons CC0/CC-BY · Openverse CC)
    // Hook scene (s1) must carry a real photo: widen queries with headline entities.
    if (!fetched && isCopyrightSafeMode()) {
      try {
        const queries = isHookScene
          ? [query, storyboard.headline, `${query} South Korea`, "Seoul South Korea"]
          : [query];
        const safeHits = await searchCopyrightSafePhotos(queries, 3);
        for (const hit of safeHits) {
          try {
            const dl = await downloadMediaBuffer(hit.url, "image");
            if (usedHashes.has(dl.hash)) continue;
            usedHashes.add(dl.hash);
            const dest = path.join(publicMediaDir, `${scene.id}.${dl.ext}`);
            fs.writeFileSync(dest, dl.buf);
            fetched = { kind: "image", ext: dl.ext, credit: hit.credit || "Wikimedia Commons (CC)", isSafeOpen: true };
            break;
          } catch {
            continue;
          }
        }
      } catch (err) {
        console.warn(`  [WARN] Copyright-safe photo search failed for ${scene.id}: ${err.message}`);
      }
    }

    if (fetched) {
      const rel = `media/${mediaDirName}/${scene.id}.${fetched.ext}`;
      if (fetched.kind === "video") {
        scene.videoPath = rel;
      } else {
        scene.imagePath = rel;
      }
      scene.visualMode = "media";
      scene.mediaCredit = fetched.credit;
      const tierTag = fetched.isOriginal ? "ORIGINAL" : fetched.isSafeOpen ? "CC-SAFE" : "VIDEO";
      console.log(`  [MEDIA:${tierTag}] ${scene.id} -> ${rel} (${fetched.credit})`);
    } else {
      // No authentic original media available -> cleanly promote to Editorial Card instead of irrelevant stock photo!
      scene.visualMode =
        scene.compareLeft && scene.compareRight
          ? "compare-card"
          : scene.visualBullets && scene.visualBullets.length >= 2
            ? "spec-board"
            : "article-highlight";
      console.log(
        `  [VISUAL:${scene.visualMode.toUpperCase()}] ${scene.id} -> promoted to editorial card (no authentic source media left)`
      );
    }
  }

  const targetOut = outJsonPath ? path.resolve(process.cwd(), outJsonPath) : absInput;
  fs.writeFileSync(targetOut, JSON.stringify(storyboard, null, 2), "utf8");
  return { storyboard, resolvedPath: targetOut };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const inputPath = process.argv.slice(2).find((a) => !a.startsWith("--"));
  if (!inputPath) {
    console.error("Usage: node scripts/fetch-media.mjs <storyboard.json>");
    process.exit(1);
  }
  populateStoryboardMedia(inputPath).catch((err) => {
    console.error(`[ERROR] ${err.message}`);
    process.exit(1);
  });
}
