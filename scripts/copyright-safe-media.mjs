#!/usr/bin/env node
/**
 * Copyright-safe media filtering & open-license (Wikimedia Commons CC0/CC-BY,
 * Korean Gov .go.kr KOGL, Openverse CC, Pexels) fetcher + AI disclosure helper.
 */

export const AI_DISCLOSURE_LINE =
  "ℹ️ 본 콘텐츠는 복수 언론 보도를 바탕으로 AI가 중립적으로 요약·제작했으며(AI 음성·편집 활용), 특정 정당·인물에 대한 지지나 반대를 의도하지 않습니다.";

const SAFE_DOMAIN_PATTERNS = [
  /(^|\.)go\.kr$/i,
  /(^|\.)korea\.kr$/i,
  /(^|\.)wikimedia\.org$/i,
  /(^|\.)pexels\.com$/i,
  /(^|\.)pixabay\.com$/i,
  /(^|\.)openverse\.org$/i,
];

const OPEN_LICENSE_REGEX = /cc0|public\s*domain|cc[\s-]*by|kogl|공공누리/i;

export function isCopyrightSafeMode() {
  const raw = String(process.env.COPYRIGHT_SAFE_MODE ?? "true").trim().toLowerCase();
  return raw !== "false" && raw !== "0" && raw !== "off";
}

// Photo policy tiers (2026-12-20 decision):
//  - "safe": gov/public, CC, stock — always allowed
//  - "subject-capture": the image IS the news subject (YouTube/SNS/official
//    screen capture). Allowed with explicit credit, minimal use only.
//  - "press-credit": press-agency / outlet photos, allowed with explicit
//    credit line (bosuinsight-style, user decision 2026-12-21).
const SUBJECT_CAPTURE_DOMAINS = [
  /(^|\.)ytimg\.com$/i,        // YouTube thumbnails
  /(^|\.)twimg\.com$/i,        // X/Twitter media
  /(^|\.)cdninstagram\.com$/i, // Instagram media
  /(^|\.)fbcdn\.net$/i,        // Facebook media
];
const SUBJECT_CAPTURE_HINT = /캡처|캡쳐|유튜브|youtube|인스타그램|instagram|페이스북|facebook|SNS|공식\s*(영상|채널|계정|홈페이지|발표)|보도자료|자료\s*제공/i;
const PRESS_PHOTO_HINT = /연합뉴스|뉴스1|뉴시스|게티|getty|AP통신|로이터|reuters|AFP|사진\s*기자|촬영/i;

export function classifyMediaTier(rawUrl = "", hintText = "") {
  if (isSafeMediaUrl(rawUrl)) return "safe";
  const hint = String(hintText || "");
  if (PRESS_PHOTO_HINT.test(hint) && !SUBJECT_CAPTURE_HINT.test(hint)) return "press-credit";
  let host = "";
  try { host = new URL(rawUrl).hostname; } catch { return "blocked"; }
  if (SUBJECT_CAPTURE_DOMAINS.some((re) => re.test(host))) return "subject-capture";
  if (SUBJECT_CAPTURE_HINT.test(hint)) return "subject-capture";
  // Article photos from news pages: allowed with credit (press-credit).
  return "press-credit";
}

export function isAllowedMediaUrl(rawUrl = "", hintText = "") {
  return classifyMediaTier(rawUrl, hintText) !== "blocked";
}

export function isSafeMediaUrl(rawUrl = "") {
  try {
    const u = new URL(rawUrl);
    return SAFE_DOMAIN_PATTERNS.some((re) => re.test(u.hostname));
  } catch {
    return false;
  }
}

export function appendAiDisclosure(captionText = "") {
  const clean = String(captionText || "").trim();
  if (!clean) return AI_DISCLOSURE_LINE;
  if (/AI가\s*중립적으로\s*요약|AI\s*음성·편집\s*활용/.test(clean)) return clean;

  // Insert cleanly right before trailing hashtag line if present
  const lines = clean.split(/\r?\n/);
  const lastNonEmptyIdx = (() => {
    for (let i = lines.length - 1; i >= 0; i--) {
      if (lines[i].trim()) return i;
    }
    return -1;
  })();

  if (lastNonEmptyIdx >= 0 && /^#\S+/.test(lines[lastNonEmptyIdx].trim())) {
    lines.splice(lastNonEmptyIdx, 0, "", AI_DISCLOSURE_LINE);
    return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
  }
  return `${clean}\n\n${AI_DISCLOSURE_LINE}`;
}

async function queryWikimediaCommons(query, limit = 4) {
  const endpoint =
    "https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*" +
    "&generator=search&gsrnamespace=6&gsrlimit=12" +
    `&gsrsearch=${encodeURIComponent(`${query} filetype:bitmap`)}` +
    "&prop=imageinfo&iiprop=url|mime|size|extmetadata&iiurlwidth=1280";

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const res = await fetch(endpoint, {
      signal: controller.signal,
      headers: { "User-Agent": "NewsReelsStudio/1.0 (https://github.com/Juhye0k/news-reels-studio)" },
    });
    if (!res.ok) return [];
    const data = await res.json();
    const pages = Object.values(data?.query?.pages || {});
    const results = [];

    for (const p of pages) {
      const info = p?.imageinfo?.[0];
      if (!info) continue;
      const mime = String(info.mime || "").toLowerCase();
      if (!mime.includes("jpeg")) continue; // Prefer real JPEG photographs over PNG diagrams/charts
      const w = Number(info.width || 0);
      const h = Number(info.height || 0);
      if (w < 700 || h < 420) continue;
      const ratio = w / h;
      if (ratio < 1.15 || ratio > 2.4) continue; // Keep landscape 16:9-friendly photos

      const meta = info.extmetadata || {};
      const license = String(meta.LicenseShortName?.value || "").replace(/<[^>]+>/g, "").trim();
      if (!OPEN_LICENSE_REGEX.test(license)) continue;

      const url = info.thumburl || info.url;
      if (!url) continue;
      const titleClean = String(p.title || "").replace(/^File:/i, "").replace(/\.[^.]+$/, "");
      if (
        /logo|icon|map|flag_of|coat_of_arms|seal|diagram|chart|svg|seating|election|constituenc|district|floorplan|timeline|infographic|poster|flyer|screenshot|signature/i.test(
          titleClean
        )
      ) {
        continue;
      }

      results.push({
        url,
        kind: "image",
        credit: `Wikimedia Commons (${license})`,
        alt: titleClean.slice(0, 100),
        license,
        priority: 1,
      });
      if (results.length >= limit) break;
    }
    return results;
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

async function queryOpenverse(query, limit = 4) {
  const endpoint =
    `https://api.openverse.org/v1/images/?q=${encodeURIComponent(query)}` +
    "&license_type=commercial,modification&aspect_ratio=wide&page_size=8";
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const res = await fetch(endpoint, {
      signal: controller.signal,
      headers: { "User-Agent": "NewsReelsStudio/1.0" },
    });
    if (!res.ok) return [];
    const data = await res.json();
    const out = [];
    for (const item of data?.results || []) {
      if (!item.url || (item.width || 0) < 700) continue;
      const lic = String(item.license || "CC").toUpperCase();
      out.push({
        url: item.url,
        kind: "image",
        credit: `Openverse (${lic})`,
        alt: String(item.title || query).slice(0, 100),
        license: lic,
        priority: 2,
      });
      if (out.length >= limit) break;
    }
    return out;
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

export async function searchCopyrightSafePhotos(queries = [], limit = 4) {
  const queryList = (Array.isArray(queries) ? queries : [queries])
    .map((q) => String(q || "").trim())
    .filter(Boolean);
  // Safe fallback civic/Korea queries if LLM query returns few hits
  queryList.push("National Assembly of South Korea Seoul", "Seoul South Korea government building");

  const collected = [];
  const seen = new Set();

  for (const q of queryList) {
    if (collected.length >= limit) break;
    const wikiHits = await queryWikimediaCommons(q, limit - collected.length);
    for (const h of wikiHits) {
      if (seen.has(h.url)) continue;
      seen.add(h.url);
      collected.push(h);
      if (collected.length >= limit) break;
    }
    if (collected.length < limit) {
      const ovHits = await queryOpenverse(q, limit - collected.length);
      for (const h of ovHits) {
        if (seen.has(h.url)) continue;
        seen.add(h.url);
        collected.push(h);
        if (collected.length >= limit) break;
      }
    }
  }
  return collected;
}
