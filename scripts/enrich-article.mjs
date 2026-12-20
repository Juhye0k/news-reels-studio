#!/usr/bin/env node
import { classifyMediaTier, isCopyrightSafeMode } from "./copyright-safe-media.mjs";

const OFFICIAL_DOMAIN_LABELS = [
  [/blog\.google|deepmind\.google|ai\.google/i, "Google 공식 블로그"],
  [/openai\.com/i, "OpenAI 공식 발표"],
  [/anthropic\.com|claude\.ai/i, "Anthropic 공식 발표"],
  [/ai\.meta\.com|about\.fb\.com/i, "Meta 공식 블로그"],
  [/blogs\.microsoft\.com|news\.microsoft\.com/i, "Microsoft 공식 발표"],
  [/nvidia\.com/i, "NVIDIA 공식 발표"],
  [/apple\.com\/newsroom/i, "Apple 뉴스룸"],
  [/huggingface\.co/i, "Hugging Face 원문"],
  [/github\.com/i, "GitHub 공식 저장소"],
  [/arxiv\.org/i, "arXiv 원문 논문"],
  [/korea\.kr|msit\.go\.kr|moef\.go\.kr|assembly\.go\.kr/i, "정부·국회 공식 자료"],
];

const JUNK_IMG_REGEX =
  /logo|icon|favicon|avatar|profile|banner|ad[-_/]|ads\.|advert|sponsor|pixel|tracker|blank|spacer|placeholder|emoji|button|share|social|badge|sprite|qr[-_]?code|newsletter|subscribe|author|reporter|journalist|\.svg(\?|$)|\.gif(\?|$)|\.ico(\?|$)|1x1|doubleclick|googlesyndication/i;

const OFFICIAL_ANCHOR_REGEX =
  /공식\s*(블로그|발표|사이트|문서|페이지)|보도자료|원문(\s*보기)?|논문|official\s*(blog|post|announcement|release)|announcement|blog\s*post|technical\s*report|read\s*more\s*at/i;

const KNOWN_BODY_OPEN_PATTERNS = [
  /<(article|div)\b[^>]*\bid=["'](?:article-view-content-div|articleBody|article_body|newsct_article|dic_area|articeBody|article-body|articleBodyContents)["'][^>]*>/i,
  /<(article|div|section)\b[^>]*\bclass=["'][^"']*(?:topic_contents|article[-_ ]?view[-_ ]?content|story-news|article_txt|article-text|art_body|entry-content|post-content|article-content|duet--article--article-body)[^"']*["'][^>]*>/i,
];

function decodeEntities(str = "") {
  return String(str)
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&mdash;/gi, "—")
    .replace(/&ndash;/gi, "–")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/\s+/g, " ")
    .trim();
}

function resolveAbsoluteUrl(rawUrl, baseUrl) {
  if (!rawUrl) return "";
  const cleaned = decodeEntities(rawUrl).trim();
  if (!cleaned || cleaned.startsWith("data:") || cleaned.startsWith("javascript:")) return "";
  try {
    const u = new URL(cleaned, baseUrl);
    if (u.protocol !== "http:" && u.protocol !== "https:") return "";
    return u.href;
  } catch {
    return "";
  }
}

function labelForOfficialUrl(urlStr) {
  for (const [rx, label] of OFFICIAL_DOMAIN_LABELS) {
    if (rx.test(urlStr)) return `자료: ${label}`;
  }
  try {
    const host = new URL(urlStr).hostname.replace(/^www\./, "");
    return `자료: ${host} 원문`;
  } catch {
    return "자료: 공식 원문";
  }
}

function isOfficialDomain(urlStr) {
  return OFFICIAL_DOMAIN_LABELS.some(([rx]) => rx.test(urlStr));
}

function pickBestSrcset(srcset = "") {
  const entries = srcset
    .split(",")
    .map((part) => part.trim().split(/\s+/))
    .filter((p) => p[0]);
  if (entries.length === 0) return "";
  entries.sort((a, b) => {
    const wa = parseInt(a[1] || "0", 10) || 0;
    const wb = parseInt(b[1] || "0", 10) || 0;
    return wb - wa;
  });
  return entries[0][0];
}

/**
 * Extract balanced HTML block starting at matchIndex for tagName (handles nested tags cleanly).
 */
function extractBalancedBlock(html, startIndex, tagName) {
  const openTagEnd = html.indexOf(">", startIndex);
  if (openTagEnd === -1) return "";
  const tokenRegex = new RegExp(`<\\/?${tagName}\\b[^>]*>`, "gi");
  tokenRegex.lastIndex = openTagEnd + 1;

  let depth = 1;
  let m;
  while ((m = tokenRegex.exec(html)) !== null) {
    if (m[0].startsWith("</")) {
      depth--;
      if (depth === 0) {
        return html.slice(openTagEnd + 1, m.index);
      }
    } else if (!m[0].endsWith("/>")) {
      depth++;
    }
  }
  return html.slice(openTagEnd + 1, Math.min(html.length, openTagEnd + 24000));
}

function stripNoiseTags(html = "") {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<nav[\s\S]*?<\/nav>/gi, " ")
    .replace(/<footer[\s\S]*?<\/footer>/gi, " ")
    .replace(/<header[\s\S]*?<\/header>/gi, " ")
    .replace(/<aside[\s\S]*?<\/aside>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ");
}

function extractParagraphsFromHtml(htmlFragment = "") {
  const paragraphs = [];
  const seen = new Set();
  const pRegex = /<(?:p|blockquote)\b[^>]*>([\s\S]*?)<\/(?:p|blockquote)>/gi;
  let m;
  while ((m = pRegex.exec(htmlFragment)) !== null) {
    const text = decodeEntities(m[1].replace(/<[^>]+>/g, " "));
    if (
      text.length >= 22 &&
      !seen.has(text) &&
      !/cookie|copyright|저작권|무단\s*전재|재배포\s*금지|구독하기|로그인\s*후|기사를\s*읽어드립니다/i.test(text)
    ) {
      seen.add(text);
      paragraphs.push(text);
    }
  }

  // Fallback for Korean news pages that separate body lines with <br> instead of <p>
  if (paragraphs.join(" ").length < 220) {
    const brChunks = htmlFragment
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<[^>]+>/g, " ")
      .split(/\n+/)
      .map((line) => decodeEntities(line))
      .filter(
        (line) =>
          line.length >= 28 &&
          !/cookie|copyright|저작권|무단\s*전재|재배포\s*금지|구독|로그인|기사를\s*읽어드립니다/i.test(line)
      );
    for (const line of brChunks) {
      if (!seen.has(line)) {
        seen.add(line);
        paragraphs.push(line);
      }
    }
  }

  return paragraphs;
}

/**
 * Find the true main article HTML block (fixes header/widget <article> false positives on Korean CMS sites).
 */
function findMainArticleScope(rawHtml = "") {
  const cleaned = stripNoiseTags(rawHtml);

  // 1) Try known Korean & international publisher body containers first
  for (const pattern of KNOWN_BODY_OPEN_PATTERNS) {
    const match = pattern.exec(cleaned);
    if (match) {
      const tagName = match[1];
      const block = extractBalancedBlock(cleaned, match.index, tagName);
      const textLen = extractParagraphsFromHtml(block).join(" ").length;
      if (textLen >= 180) {
        return block;
      }
    }
  }

  // 2) Score all <article> and <main> blocks and pick the richest body container
  let bestBlock = "";
  let bestLen = 0;
  const openRegex = /<(article|main)\b[^>]*>/gi;
  let m;
  while ((m = openRegex.exec(cleaned)) !== null) {
    const block = extractBalancedBlock(cleaned, m.index, m[1]);
    const textLen = extractParagraphsFromHtml(block).join(" ").length;
    if (textLen > bestLen) {
      bestLen = textLen;
      bestBlock = block;
    }
  }

  return bestLen >= 180 ? bestBlock : cleaned;
}

function extractReadableText(rawHtml = "", mainScopeHtml = "") {
  const ogDescMatch =
    rawHtml.match(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i) ||
    rawHtml.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:description["']/i) ||
    rawHtml.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i);
  const metaDesc = ogDescMatch ? decodeEntities(ogDescMatch[1]) : "";

  const scope = mainScopeHtml || findMainArticleScope(rawHtml);
  const paragraphs = extractParagraphsFromHtml(scope);
  let body = paragraphs.join("\n").slice(0, 5500);

  if (body.length < 220) {
    const fullFallback = extractParagraphsFromHtml(stripNoiseTags(rawHtml)).join("\n").slice(0, 5500);
    if (fullFallback.length > body.length) body = fullFallback;
  }
  if (body.length < 180 && metaDesc) {
    body = `${metaDesc}\n${body}`.trim();
  }
  return body;
}

function extractMediaAndOfficialLinks(rawHtml = "", mainScopeHtml = "", pageUrl = "", credit = "자료: 기사 원문", priority = 2) {
  const media = [];
  const seenUrls = new Set();
  const scopeHtml = mainScopeHtml || findMainArticleScope(rawHtml);

  const pushMedia = (rawUrl, kind, alt = "", bonusPriority = priority) => {
    const abs = resolveAbsoluteUrl(rawUrl, pageUrl);
    if (!abs || seenUrls.has(abs)) return;
    if (kind === "image" && JUNK_IMG_REGEX.test(abs)) return;
    // Photo policy: safe + subject-capture allowed, press photos blocked.
    const tier = classifyMediaTier(abs, `${alt} ${credit}`);
    if (isCopyrightSafeMode() && kind === "image" && tier === "blocked") return;
    seenUrls.add(abs);
    media.push({
      url: abs,
      kind,
      tier,
      credit: tier === "subject-capture" && !/캡처/.test(credit) ? `${credit} 캡처` : credit,
      alt: decodeEntities(alt).slice(0, 120),
      priority: bonusPriority,
      sourcePage: pageUrl,
    });
  };

  // 1) Embedded HTML5 MP4/WebM videos inside article/official page
  const videoSrcRegex = /<(?:video|source)[^>]+src=["']([^"']+\.(?:mp4|webm)(?:\?[^"']*)?)["'][^>]*>/gi;
  let vm;
  while ((vm = videoSrcRegex.exec(scopeHtml)) !== null) {
    pushMedia(vm[1], "video", "official demo video", priority);
  }

  // 2) og:image / twitter:image (reliable hero image from <head>)
  const ogImgMatch =
    rawHtml.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i) ||
    rawHtml.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i) ||
    rawHtml.match(/<meta[^>]+name=["']twitter:image["'][^>]+content=["']([^"']+)["']/i);
  if (ogImgMatch) {
    pushMedia(ogImgMatch[1], "image", "대표 보도 사진", priority);
  }

  // 3) High-res <img> inside the TRUE article body scope
  const imgRegex = /<img\b([^>]+)>/gi;
  let im;
  while ((im = imgRegex.exec(scopeHtml)) !== null) {
    const attrs = im[1];
    const widthMatch = attrs.match(/\bwidth=["']?(\d+)/i);
    const heightMatch = attrs.match(/\bheight=["']?(\d+)/i);
    const w = widthMatch ? Number(widthMatch[1]) : 0;
    const h = heightMatch ? Number(heightMatch[1]) : 0;
    if ((w > 0 && w < 320) || (h > 0 && h < 200)) continue;

    const srcsetMatch = attrs.match(/\b(?:data-srcset|srcset)=["']([^"']+)["']/i);
    const dataSrcMatch = attrs.match(/\b(?:data-original|data-lazy-src|data-src)=["']([^"']+)["']/i);
    const srcMatch = attrs.match(/\bsrc=["']([^"']+)["']/i);
    const altMatch = attrs.match(/\balt=["']([^"']*)["']/i);

    const bestUrl =
      (srcsetMatch ? pickBestSrcset(srcsetMatch[1]) : "") ||
      (dataSrcMatch ? dataSrcMatch[1] : "") ||
      (srcMatch ? srcMatch[1] : "");

    if (bestUrl) {
      pushMedia(bestUrl, "image", altMatch ? altMatch[1] : "", priority);
    }
    if (media.length >= 10) break;
  }

  // 4) Outbound official announcement links & embedded official X/Twitter posts inside TRUE article body
  const officialLinks = [];
  const seenOfficial = new Set();
  const tweetRefs = [];
  const seenTweetIds = new Set();
  const pageHost = (() => {
    try {
      return new URL(pageUrl).hostname.replace(/^www\./, "");
    } catch {
      return "";
    }
  })();

  const linkRegex = /<a\b[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let lm;
  while ((lm = linkRegex.exec(scopeHtml)) !== null) {
    const abs = resolveAbsoluteUrl(lm[1], pageUrl);
    if (!abs) continue;

    // Detect embedded official X / Twitter status URLs (contain official product demo videos & screenshots!)
    const twMatch = abs.match(/https?:\/\/(?:www\.)?(?:x\.com|twitter\.com)\/([A-Za-z0-9_]+)\/status\/(\d+)/i);
    if (twMatch && !seenTweetIds.has(twMatch[2]) && tweetRefs.length < 3) {
      seenTweetIds.add(twMatch[2]);
      tweetRefs.push({ handle: twMatch[1], id: twMatch[2], url: abs });
      continue;
    }

    if (seenOfficial.has(abs)) continue;
    const anchorText = decodeEntities(lm[2].replace(/<[^>]+>/g, " "));
    let targetHost = "";
    try {
      targetHost = new URL(abs).hostname.replace(/^www\./, "");
    } catch {
      continue;
    }
    if (!targetHost || targetHost === pageHost) continue;
    if (/twitter\.com|x\.com|facebook\.com|instagram\.com|youtube\.com|t\.me|kakao/i.test(targetHost)) {
      continue;
    }
    if (isOfficialDomain(abs) || OFFICIAL_ANCHOR_REGEX.test(anchorText)) {
      seenOfficial.add(abs);
      officialLinks.push({ url: abs, anchorText });
    }
    if (officialLinks.length >= 3) break;
  }

  // Special GeekNews (news.hada.io) original external link extraction from topic header
  if (/news\.hada\.io/i.test(pageUrl)) {
    const hadaLinkMatch = rawHtml.match(
      /<div\b[^>]*class=["'][^"']*topictitle[^"']*["'][^>]*>[\s\S]*?<a\b[^>]*href=["'](https?:\/\/[^"']+)["']/i
    );
    if (hadaLinkMatch) {
      const abs = resolveAbsoluteUrl(hadaLinkMatch[1], pageUrl);
      if (abs && !/news\.hada\.io/i.test(abs) && !seenOfficial.has(abs)) {
        seenOfficial.add(abs);
        officialLinks.unshift({ url: abs, anchorText: "GeekNews 원문 링크" });
      }
    }
  }

  return { media, officialLinks, tweetRefs };
}

async function fetchEmbeddedTweetMedia(tweetRef) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(`https://api.fxtwitter.com/${tweetRef.handle}/status/${tweetRef.id}`, {
      signal: controller.signal,
      headers: { "User-Agent": "NewsReelsStudio/3.0" },
    });
    if (!res.ok) return [];
    const data = await res.json();
    const tweet = data?.tweet;
    const mediaItems = tweet?.media?.all || [];
    const authorHandle = tweet?.author?.screen_name || tweetRef.handle;
    const credit = `자료: @${authorHandle} 공식 X`;
    const extracted = [];

    for (const item of mediaItems.slice(0, 2)) {
      if (item.type === "video" || item.type === "gif") {
        // Prefer crisp 720p/1080p MP4 stream
        const mp4Formats = (item.formats || []).filter((f) => f.container === "mp4" && f.url);
        const bestMp4 =
          mp4Formats.find((f) => (f.bitrate || 0) >= 800000 && (f.bitrate || 0) <= 3000000)?.url ||
          item.url;
        if (bestMp4) {
          extracted.push({
            url: bestMp4,
            kind: "video",
            credit,
            alt: (tweet?.text || "official product demo video").slice(0, 120),
            priority: 1,
            sourcePage: tweetRef.url,
          });
        }
      } else if (item.type === "photo" && item.url) {
        extracted.push({
          url: item.url,
          kind: "image",
          credit,
          alt: (tweet?.text || "official product screenshot").slice(0, 120),
          priority: 1,
          sourcePage: tweetRef.url,
        });
      }
    }
    return extracted;
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchArticlePage(url, credit = "자료: 기사 원문", priority = 2) {
  if (!url || /news\.google\.com\/rss\/articles/i.test(url)) {
    return { body: "", media: [], officialLinks: [], finalUrl: url || "" };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9500);
  try {
    const res = await fetch(url, {
      redirect: "follow",
      signal: controller.signal,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
        "Accept-Language": "ko-KR,ko;q=0.9,en-US;q=0.8,en;q=0.7",
      },
    });
    if (!res.ok) return { body: "", media: [], officialLinks: [], finalUrl: url };
    const contentType = res.headers.get("content-type") || "";
    if (!contentType.includes("text/html") && !contentType.includes("application/xhtml")) {
      return { body: "", media: [], officialLinks: [], finalUrl: res.url || url };
    }
    const html = await res.text();
    const finalUrl = res.url || url;
    const mainScope = findMainArticleScope(html);
    const body = extractReadableText(html, mainScope);
    const { media, officialLinks, tweetRefs } = extractMediaAndOfficialLinks(html, mainScope, finalUrl, credit, priority);
    return { body, media, officialLinks, tweetRefs, finalUrl };
  } catch {
    return { body: "", media: [], officialLinks: [], tweetRefs: [], finalUrl: url };
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchArticleBody(url) {
  const page = await fetchArticlePage(url);
  return page.body;
}

export async function groundTopicWithGoogleSearch(topic, articles = []) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey.includes("여기에_")) return null;

  const model = process.env.LLM_MODEL || "gemini-3.5-flash-lite";
  const titles = articles.map((a) => `- [${a.source}] ${a.title}`).join("\n");
  const prompt = `다음 최신 뉴스 주제에 대해 구글 검색으로 정확한 사실관계를 조사해 정리해 주세요.
주제: ${topic}
참고 헤드라인:
${titles}

반드시 아래 4가지를 구체적인 사실(날짜, 기업/인물명, 금액/수치, 실제 발언, 실제 사례) 위주로 한국어로 정리하세요:
1. [처음 보는 사람용 배경] 이 사건/기술이 왜 나왔고 무슨 배경인지 2~3문장
2. [구체적 실제 사례 2건] 실제로 어떤 일이 있었는지(테스트 결과, 출시 서비스, 실제 피해/혜택 사례, 수치 포함)
3. [핵심 찬반 또는 쟁점] 관련 기업/기관/여야의 구체적 입장이나 발언
4. [내 일상/시장에 미치는 영향] 일반 시청자가 체감할 변화 1~2문장`;

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          tools: [{ google_search: {} }],
        }),
      });
      if (res.status === 429) return null;
      if (res.status >= 500) {
        await new Promise((r) => setTimeout(r, attempt * 3000));
        continue;
      }
      if (!res.ok) return null;
      const data = await res.json();
      const text = (data?.candidates?.[0]?.content?.parts || [])
        .map((p) => p.text || "")
        .join("\n")
        .trim();
      const chunks = data?.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
      const groundedSources = chunks.map((c) => c.web?.title).filter(Boolean).slice(0, 4);
      const groundedUrls = chunks.map((c) => c.web?.uri).filter(Boolean).slice(0, 4);
      if (text.length > 120) {
        return { dossier: text.slice(0, 3500), groundedSources, groundedUrls };
      }
      return null;
    } catch {
      return null;
    }
  }
  return null;
}

export async function enrichArticles(articles = [], topic = "") {
  const allMedia = [];
  const officialCandidates = [];
  const seenOfficialUrls = new Set();
  const tweetCandidates = [];
  const seenTweetIds = new Set();

  const results = await Promise.all(
    articles.slice(0, 3).map(async (article) => {
      const credit = article.source ? `자료: ${article.source}` : "자료: 기사 원문";
      const page = await fetchArticlePage(article.url, credit, 2);

      for (const m of page.media) allMedia.push(m);
      for (const ol of page.officialLinks) {
        if (!seenOfficialUrls.has(ol.url)) {
          seenOfficialUrls.add(ol.url);
          officialCandidates.push(ol);
        }
      }
      for (const tw of page.tweetRefs || []) {
        if (!seenTweetIds.has(tw.id)) {
          seenTweetIds.add(tw.id);
          tweetCandidates.push(tw);
        }
      }

      return {
        title: article.title,
        source: article.source,
        publishedAt: article.publishedAt,
        url: page.finalUrl || article.url,
        summary: article.summary || "",
        body: page.body || article.summary || "",
        hasFullBody: page.body.length >= 240,
        extractedMediaCount: page.media.length,
      };
    })
  );

  // 1-Hop Embedded Official X/Twitter Demo Video & Screenshot Extraction (0-won!)
  for (const tw of tweetCandidates.slice(0, 2)) {
    const twMedia = await fetchEmbeddedTweetMedia(tw);
    if (twMedia.length > 0) {
      for (const m of twMedia) allMedia.push(m);
      console.log(
        `  [OFFICIAL-X] Extracted ${twMedia.length} official demo asset(s) from @${tw.handle} (${twMedia.map((x) => x.kind).join(", ")})`
      );
    }
  }

  // 1-Hop Official Announcement Crawl
  const officialUrls = [];
  const officialBodies = [];
  for (const cand of officialCandidates.slice(0, 2)) {
    const officialCredit = labelForOfficialUrl(cand.url);
    const officialPage = await fetchArticlePage(cand.url, officialCredit, 1);
    if (officialPage.media.length > 0 || officialPage.body.length > 180) {
      officialUrls.push(officialPage.finalUrl || cand.url);
      for (const m of officialPage.media) allMedia.push(m);
      if (officialPage.body.length > 180) {
        officialBodies.push(`[공식 원문: ${officialCredit}]\n${officialPage.body.slice(0, 2200)}`);
      }
      console.log(
        `  [OFFICIAL] 1-hop fetched ${officialCredit} -> ${officialPage.media.length} media assets`
      );
    }
  }

  const dedupMedia = [];
  const seenMediaUrl = new Set();
  const sorted = allMedia.sort((a, b) => {
    if (a.priority !== b.priority) return a.priority - b.priority;
    if (a.kind !== b.kind) return a.kind === "video" ? -1 : 1;
    return 0;
  });
  for (const item of sorted) {
    if (!seenMediaUrl.has(item.url)) {
      seenMediaUrl.add(item.url);
      dedupMedia.push(item);
    }
  }

  const fullCount = results.filter((r) => r.hasFullBody).length;
  let searchGrounding = null;
  if (fullCount === 0) {
    searchGrounding = await groundTopicWithGoogleSearch(
      topic || results[0]?.title || "",
      results
    );
  }

  if (officialBodies.length > 0 && results[0]) {
    results[0].officialExcerpt = officialBodies.join("\n\n").slice(0, 2800);
  }

  return {
    articles: results,
    searchGrounding,
    sourceMedia: dedupMedia.slice(0, 14),
    officialUrls,
  };
}
