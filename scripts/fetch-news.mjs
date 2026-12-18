#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { XMLParser } from "fast-xml-parser";

const FEEDS = {
  "ai-tech": [
    { name: "GeekNews", url: "https://news.hada.io/rss/news", direct: true },
    { name: "AI타임스", url: "https://www.aitimes.com/rss/allArticle.xml", direct: true },
    { name: "TechCrunch AI", url: "https://techcrunch.com/category/artificial-intelligence/feed/", direct: true },
    { name: "The Verge AI", url: "https://www.theverge.com/rss/ai-artificial-intelligence/index.xml", direct: true },
    { name: "전자신문 IT/AI", url: "https://rss.etnews.com/03.xml", direct: true },
    {
      name: "Google News KR - AI",
      url: "https://news.google.com/rss/search?q=AI+OR+%EC%9D%B8%EA%B3%B5%EC%A7%80%EB%8A%A5+OR+%EC%98%A4%ED%94%88AI+OR+%EC%A0%9C%EB%AF%B8%EB%82%98%EC%9D%B4+when:2d&hl=ko&gl=KR&ceid=KR:ko",
      direct: false,
    },
  ],
  politics: [
    {
      name: "Google Trends KR",
      url: "https://trends.google.com/trending/rss?geo=KR",
      direct: true,
      isTrends: true,
    },
    { name: "연합뉴스 정치", url: "https://www.yna.co.kr/rss/politics.xml", direct: true },
    { name: "한겨레 정치", url: "https://www.hani.co.kr/rss/politics/", direct: true },
    { name: "경향신문 정치", url: "https://www.khan.co.kr/rss/rssdata/politic_news.xml", direct: true },
    { name: "한국경제 정치", url: "https://www.hankyung.com/feed/politics", direct: true },
    {
      name: "조선일보 정치",
      url: "https://www.chosun.com/arc/outboundfeeds/rss/category/politics/?outputType=xml",
      direct: true,
    },
    { name: "동아일보 정치", url: "https://rss.donga.com/politics.xml", direct: true },
    {
      name: "Google News KR - 정치/정책/쟁점",
      url: "https://news.google.com/rss/search?q=%EA%B5%AD%ED%9A%8C+OR+%EB%B2%95%EC%95%88+OR+%EB%8C%80%ED%86%B5%EB%A0%B9+OR+%ED%97%8C%EC%9E%AC+OR+%ED%8A%B9%EA%B2%80+OR+%EA%B4%80%EC%84%B8+when:2d&hl=ko&gl=KR&ceid=KR:ko",
      direct: false,
    },
  ],
  "daily-life": [
    {
      name: "Google Trends KR",
      url: "https://trends.google.com/trending/rss?geo=KR",
      direct: true,
      isTrends: true,
    },
    { name: "연합뉴스 경제", url: "https://www.yna.co.kr/rss/economy.xml", direct: true },
    { name: "연합뉴스 생활/문화", url: "https://www.yna.co.kr/rss/culture.xml", direct: true },
    { name: "한국경제 생활/경제", url: "https://www.hankyung.com/feed/economy", direct: true },
    { name: "한겨레 사회", url: "https://www.hani.co.kr/rss/society/", direct: true },
    { name: "경향신문 경제", url: "https://www.khan.co.kr/rss/rssdata/economy_news.xml", direct: true },
    {
      name: "Google News KR - 생활/물가/제도",
      url: "https://news.google.com/rss/search?q=%EB%AC%BC%EA%B0%80+OR+%EC%A7%80%EC%9B%90%EA%B8%88+OR+%EC%83%9D%ED%99%9C+%EC%A0%9C%EB%8F%84+OR+%EA%B5%90%ED%86%B5%EB%B9%84+OR+%ED%99%98%EA%B8%89+when:2d&hl=ko&gl=KR&ceid=KR:ko",
      direct: false,
    },
  ],
};

function getTodayStr() {
  const now = new Date();
  const kst = new Date(now.getTime() + 9 * 60 * 60 * 1000);
  return kst.toISOString().slice(0, 10);
}

function stripHtml(text = "") {
  return String(text)
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeTitle(title) {
  return title
    .toLowerCase()
    .replace(/\s*-\s*[^-]+$/, "")
    .replace(/[^a-z0-9가-힣]/g, "");
}

function extractKoreanTokens(text = "") {
  const stopwords = new Set([
    "오늘", "내일", "어제", "관련", "기자", "뉴스", "속보", "단독", "종합", "발표",
    "진행", "개최", "논의", "입장", "주장", "설명", "확인", "예정", "추진", "대한",
    "위해", "통해", "따라", "대해", "에서", "으로", "까지", "부터", "하며", "했다",
  ]);
  const tokens = String(text)
    .replace(/[^\uAC00-\uD7A3a-zA-Z0-9\s]/g, " ")
    .split(/\s+/)
    .map((t) => t.trim().toLowerCase())
    .filter((t) => t.length >= 2 && !stopwords.has(t));
  return Array.from(new Set(tokens));
}

function getOutletGroup(source = "") {
  const s = String(source).toLowerCase();
  if (/연합|yna/.test(s)) return "yonhap";
  if (/한겨레|hani/.test(s)) return "hani";
  if (/경향|khan/.test(s)) return "khan";
  if (/한국경제|한경|hankyung/.test(s)) return "hankyung";
  if (/조선|chosun/.test(s)) return "chosun";
  if (/동아|donga/.test(s)) return "donga";
  if (/중앙|joongang/.test(s)) return "joongang";
  if (/매일경제|매경|mk/.test(s)) return "mk";
  if (/kbs/.test(s)) return "kbs";
  if (/mbc/.test(s)) return "mbc";
  if (/sbs/.test(s)) return "sbs";
  if (/jtbc/.test(s)) return "jtbc";
  return s.replace(/[^a-z0-9가-힣]/g, "") || "other";
}

function scoreCrossOutletBuzz(items) {
  const tokenSets = items.map((it) => new Set(extractKoreanTokens(it.title)));
  const outletGroups = items.map((it) => getOutletGroup(it.source));

  return items.map((it, idx) => {
    const myTokens = tokenSets[idx];
    const matchedGroups = new Set([outletGroups[idx]]);
    if (myTokens.size >= 2) {
      for (let j = 0; j < items.length; j++) {
        if (j === idx || outletGroups[j] === outletGroups[idx]) continue;
        let overlap = 0;
        for (const tok of myTokens) {
          if (tokenSets[j].has(tok)) overlap++;
        }
        if (overlap >= 2) {
          matchedGroups.add(outletGroups[j]);
        }
      }
    }
    const multiOutletCount = matchedGroups.size;
    const trendBonus = it.isTrending ? 2 : 0;
    const directBonus = !/news\.google\.com/i.test(it.url || "") ? 0.5 : 0;
    const buzzScore = multiOutletCount * 10 + trendBonus * 10 + directBonus;
    return {
      ...it,
      multiOutletCount,
      buzzScore,
    };
  });
}

async function fetchFeed(feed) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch(feed.url, {
      signal: controller.signal,
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; NewsReelsStudio/1.0)",
      },
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const xml = await res.text();
    const parser = new XMLParser({
      ignoreAttributes: false,
      attributeNamePrefix: "@_",
      processEntities: {
        maxTotalExpansions: 15000,
      },
    });
    const parsed = parser.parse(xml);

    const rawItems = parsed?.rss?.channel?.item || parsed?.feed?.entry || [];
    const items = Array.isArray(rawItems) ? rawItems : [rawItems];

    if (feed.isTrends) {
      const out = [];
      for (const item of items.slice(0, 15)) {
        const keyword = stripHtml(item.title?.["#text"] ?? item.title ?? "");
        const traffic = stripHtml(item["ht:approx_traffic"] || "");
        const pubDate = item.pubDate || "";
        const rawNews = item["ht:news_item"];
        const newsList = Array.isArray(rawNews) ? rawNews : rawNews ? [rawNews] : [];
        for (const n of newsList.slice(0, 2)) {
          const nTitle = stripHtml(n["ht:news_item_title"] || "");
          const nUrl = stripHtml(n["ht:news_item_url"] || "");
          const nSource = stripHtml(n["ht:news_item_source"] || "Google Trends KR");
          if (!nTitle || !nUrl) continue;
          out.push({
            title: nTitle,
            source: nSource,
            feed: feed.name,
            url: nUrl,
            publishedAt: pubDate,
            timestamp: pubDate ? Date.parse(pubDate) || Date.now() : Date.now(),
            summary: `[실시간 급상승 검색어: ${keyword}${traffic ? ` (${traffic})` : ""}] ${nTitle}`,
            isTrending: true,
            trendKeyword: keyword,
            trendTraffic: traffic,
          });
        }
      }
      return out;
    }

    return items.slice(0, 20).map((item) => {
      const rawTitle = stripHtml(item.title?.["#text"] ?? item.title ?? "");
      const link =
        typeof item.link === "string"
          ? item.link
          : item.link?.["@_href"] || item.link?.[0]?.["@_href"] || "";
      const pubDate = item.pubDate || item.published || item.updated || "";
      const source = stripHtml(item.source?.["#text"] ?? item.source ?? "") || feed.name;
      const summary = stripHtml(
        item.description?.["#text"] ??
          item.description ??
          item.summary?.["#text"] ??
          item.summary ??
          item.content?.["#text"] ??
          item.content ??
          ""
      ).slice(0, 420);

      return {
        title: rawTitle,
        source,
        feed: feed.name,
        url: link,
        publishedAt: pubDate,
        timestamp: pubDate ? Date.parse(pubDate) || 0 : 0,
        summary,
        isTrending: false,
      };
    });
  } catch (err) {
    console.warn(`[WARN] Failed to fetch ${feed.name}: ${err.message}`);
    return [];
  } finally {
    clearTimeout(timer);
  }
}

async function collectTheme(theme, dateStr) {
  const feeds = FEEDS[theme];
  if (!feeds) {
    throw new Error(`Unknown theme: ${theme}`);
  }

  console.log(`\n[${theme}] Collecting news from ${feeds.length} feeds...`);
  const results = await Promise.all(feeds.map(fetchFeed));
  const merged = results.flat().filter((item) => item.title && item.url);

  const seen = new Set();
  const deduped = [];
  for (const item of merged.sort((a, b) => b.timestamp - a.timestamp)) {
    const key = normalizeTitle(item.title);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    deduped.push(item);
  }

  // Rank multi-outlet buzzing & trending articles higher so Pass 1 sees the hottest nationwide issues first
  const scored = scoreCrossOutletBuzz(deduped).sort((a, b) => {
    if (b.buzzScore !== a.buzzScore) return b.buzzScore - a.buzzScore;
    return b.timestamp - a.timestamp;
  });

  const outDir = path.resolve(process.cwd(), "data", "briefs", dateStr);
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, `raw-${theme}.json`);

  const payload = {
    theme,
    date: dateStr,
    collectedAt: new Date().toISOString(),
    count: scored.length,
    items: scored.slice(0, 45),
  };

  fs.writeFileSync(outPath, JSON.stringify(payload, null, 2), "utf8");
  const multiHits = payload.items.filter((i) => i.multiOutletCount >= 2).length;
  const trendHits = payload.items.filter((i) => i.isTrending).length;
  console.log(
    `[${theme}] Saved ${payload.items.length} unique articles (multiOutlet=${multiHits}, trending=${trendHits}) -> ${outPath}`
  );
}

async function main() {
  const args = process.argv.slice(2);
  const themeIdx = args.indexOf("--theme");
  const requestedTheme = themeIdx !== -1 ? args[themeIdx + 1] : null;
  const dateStr = getTodayStr();

  const themes = requestedTheme ? [requestedTheme] : ["politics"];
  for (const theme of themes) {
    await collectTheme(theme, dateStr);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
