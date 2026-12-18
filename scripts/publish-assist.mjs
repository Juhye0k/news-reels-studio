#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { pathToFileURL } from "node:url";
import { getTodayStr, loadDotEnv } from "./curate-and-script.mjs";

const CHANNELS = [
  {
    theme: "ai-tech",
    prefix: "AI",
    defaultLabel: "IT · 테크 채널",
    badge: "AI / TECH",
    accent: "#2563EB",
    softBg: "#EFF6FF",
    border: "#BFDBFE",
    defaultPrivacyNote: "공개(Public) 권장",
  },
  {
    theme: "politics",
    prefix: "POLITICS",
    defaultLabel: "정치 채널",
    badge: "POLITICS",
    accent: "#DC2626",
    softBg: "#FEF2F2",
    border: "#FECACA",
    defaultPrivacyNote: "정치 채널: 팩트체크 후 공개(기본 일부공개)",
  },
  {
    theme: "daily-life",
    prefix: "DAILY",
    defaultLabel: "일상 · 생활 채널",
    badge: "DAILY LIFE",
    accent: "#059669",
    softBg: "#ECFDF5",
    border: "#A7F3D0",
    defaultPrivacyNote: "공개(Public) 권장",
  },
];

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function buildShortsTitle(headline) {
  const clean = String(headline || "오늘의 1분 뉴스").replace(/\s+/g, " ").trim();
  const withTag = /#shorts/i.test(clean) ? clean : `${clean} #Shorts`;
  return withTag.length <= 100 ? withTag : `${withTag.slice(0, 91).trim()} #Shorts`;
}

function findLatestPackageForTheme(outputRoot, theme, preferredDate) {
  const themeDir = path.join(outputRoot, theme);
  if (!fs.existsSync(themeDir)) return null;

  const dateDirs = fs
    .readdirSync(themeDir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && /^\d{4}-\d{2}-\d{2}$/.test(d.name))
    .map((d) => d.name)
    .sort((a, b) => b.localeCompare(a));

  if (preferredDate && dateDirs.includes(preferredDate)) {
    dateDirs.splice(dateDirs.indexOf(preferredDate), 1);
    dateDirs.unshift(preferredDate);
  }

  for (const dateDir of dateDirs) {
    const fullDateDir = path.join(themeDir, dateDir);
    const slugDirs = fs
      .readdirSync(fullDateDir, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => ({
        name: d.name,
        fullPath: path.join(fullDateDir, d.name),
        mtime: fs.statSync(path.join(fullDateDir, d.name)).mtimeMs,
      }))
      .sort((a, b) => b.mtime - a.mtime);

    for (const slug of slugDirs) {
      const mp4Files = fs
        .readdirSync(slug.fullPath)
        .filter((f) => f.toLowerCase().endsWith(".mp4"))
        .map((f) => ({
          name: f,
          fullPath: path.join(slug.fullPath, f),
          mtime: fs.statSync(path.join(slug.fullPath, f)).mtimeMs,
        }))
        .sort((a, b) => b.mtime - a.mtime);

      if (mp4Files.length === 0) continue;

      const resolvedPath = path.join(slug.fullPath, "storyboard.resolved.json");
      const storyboard = fs.existsSync(resolvedPath)
        ? JSON.parse(fs.readFileSync(resolvedPath, "utf8").replace(/^\uFEFF/, ""))
        : { headline: slug.name, theme, date: dateDir };
      const captionPath = path.join(slug.fullPath, "caption.txt");
      const caption = fs.existsSync(captionPath)
        ? fs.readFileSync(captionPath, "utf8").trim()
        : storyboard.caption || storyboard.headline || "";
      const receiptPath = path.join(slug.fullPath, "upload-receipt.json");
      const receipt = fs.existsSync(receiptPath)
        ? JSON.parse(fs.readFileSync(receiptPath, "utf8").replace(/^\uFEFF/, ""))
        : {};

      const mp4 = mp4Files[0];
      const relVideoUrl = "./" + path.relative(outputRoot, mp4.fullPath).replace(/\\/g, "/");
      const sizeMb = (fs.statSync(mp4.fullPath).size / 1024 / 1024).toFixed(2);

      return {
        theme,
        date: dateDir,
        slug: slug.name,
        dir: slug.fullPath,
        mp4Path: mp4.fullPath,
        mp4Filename: mp4.name,
        relVideoUrl,
        sizeMb,
        headline: storyboard.headline || slug.name,
        ytTitle: buildShortsTitle(storyboard.headline || slug.name),
        durationSec: storyboard.totalDurationSec || null,
        caption,
        receipt,
      };
    }
  }
  return null;
}

function openWithSystem(target) {
  if (process.platform === "win32") {
    spawn("cmd", ["/c", "start", "", target], { detached: true, stdio: "ignore" }).unref();
  } else if (process.platform === "darwin") {
    spawn("open", [target], { detached: true, stdio: "ignore" }).unref();
  } else {
    spawn("xdg-open", [target], { detached: true, stdio: "ignore" }).unref();
  }
}

export function buildPublishDashboard(options = {}) {
  loadDotEnv();
  const {
    dateStr = getTodayStr(),
    openBrowser = true,
    openFolders = false,
  } = options;

  const outputRoot = path.resolve(process.cwd(), "output");
  if (!fs.existsSync(outputRoot)) {
    fs.mkdirSync(outputRoot, { recursive: true });
  }

  const items = CHANNELS.map((ch) => {
    const pkg = findLatestPackageForTheme(outputRoot, ch.theme, dateStr);
    const channelLabel = (process.env[`CHANNEL_${ch.prefix}_LABEL`] || "").trim() || ch.defaultLabel;
    const ytStudioUrl = (process.env[`YT_${ch.prefix}_STUDIO_URL`] || "").trim() || "https://studio.youtube.com";
    const igUrl = (process.env[`IG_${ch.prefix}_URL`] || "").trim() || "https://www.instagram.com/";
    return { ch, pkg, channelLabel, ytStudioUrl, igUrl };
  });

  const payloadForClient = items.map(({ ch, pkg }) => ({
    theme: ch.theme,
    date: pkg?.date || dateStr,
    ytTitle: pkg?.ytTitle || "",
    caption: pkg?.caption || "",
    mp4Path: pkg?.mp4Path || "",
  }));

  const cardsHtml = items
    .map(({ ch, pkg, channelLabel, ytStudioUrl, igUrl }, idx) => {
      if (!pkg) {
        return `
          <section class="card empty" style="--accent:${ch.accent};--soft:${ch.softBg};--border:${ch.border}">
            <div class="card-head">
              <span class="badge">${escapeHtml(ch.badge)}</span>
              <h2>${escapeHtml(channelLabel)}</h2>
            </div>
            <p class="empty-msg">아직 생성된 영상이 없습니다.<br/><code>npm run daily:${ch.theme === "ai-tech" ? "ai" : ch.theme === "daily-life" ? "life" : "politics"}</code> 실행 후 새로고침하세요.</p>
          </section>`;
      }

      const apiDoneYt = Boolean(pkg.receipt?.youtube?.url || pkg.receipt?.zernio?.platforms?.some((p) => p.platform === "youtube"));
      const apiDoneIg = Boolean(pkg.receipt?.instagram?.mediaId || pkg.receipt?.zernio?.platforms?.some((p) => p.platform === "instagram"));

      return `
        <section class="card" data-theme="${escapeHtml(ch.theme)}" data-date="${escapeHtml(pkg.date)}" style="--accent:${ch.accent};--soft:${ch.softBg};--border:${ch.border}">
          <div class="card-head">
            <div class="head-top">
              <span class="badge">${escapeHtml(ch.badge)}</span>
              <span class="meta">${escapeHtml(pkg.date)} · ${escapeHtml(pkg.sizeMb)} MB${pkg.durationSec ? ` · ${Number(pkg.durationSec).toFixed(1)}초` : ""}</span>
            </div>
            <h2>${escapeHtml(channelLabel)}</h2>
            <p class="note">${escapeHtml(ch.defaultPrivacyNote)}</p>
          </div>

          <div class="video-wrap">
            <video controls preload="metadata" playsinline src="${escapeHtml(pkg.relVideoUrl)}"></video>
          </div>

          <div class="block">
            <div class="block-head">
              <label>1. YouTube Shorts 제목</label>
              <button class="btn copy" data-idx="${idx}" data-field="ytTitle">제목 복사</button>
            </div>
            <div class="mono-box">${escapeHtml(pkg.ytTitle)}</div>
          </div>

          <div class="block">
            <div class="block-head">
              <label>2. 인스타 릴스 · 유튜브 설명 본문 (caption.txt)</label>
              <button class="btn copy" data-idx="${idx}" data-field="caption">본문 복사</button>
            </div>
            <textarea class="caption-box" readonly rows="8">${escapeHtml(pkg.caption)}</textarea>
          </div>

          <div class="block">
            <div class="block-head">
              <label>3. MP4 파일 경로 (파일 선택 창에서 Ctrl+V → Enter)</label>
              <button class="btn copy accent" data-idx="${idx}" data-field="mp4Path">파일 경로 복사</button>
            </div>
            <div class="path-box">${escapeHtml(pkg.mp4Path)}</div>
          </div>

          <div class="actions">
            <a class="btn link yt" href="${escapeHtml(ytStudioUrl)}" target="_blank" rel="noopener">YouTube Studio 열기 ↗</a>
            <a class="btn link ig" href="${escapeHtml(igUrl)}" target="_blank" rel="noopener">Instagram 열기 ↗</a>
          </div>

          <div class="checks">
            <label class="check-item">
              <input type="checkbox" class="done-check" data-key="${escapeHtml(pkg.date)}:${escapeHtml(ch.theme)}:yt" ${apiDoneYt ? "data-api-done=\"1\"" : ""} />
              <span>YouTube Shorts 업로드 완료${apiDoneYt ? " (API 완료)" : ""}</span>
            </label>
            <label class="check-item">
              <input type="checkbox" class="done-check" data-key="${escapeHtml(pkg.date)}:${escapeHtml(ch.theme)}:ig" ${apiDoneIg ? "data-api-done=\"1\"" : ""} />
              <span>Instagram Reels 업로드 완료${apiDoneIg ? " (API 완료)" : ""}</span>
            </label>
          </div>
        </section>`;
    })
    .join("\n");

  const html = `<!doctype html>
<html lang="ko">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>News Reels Studio — 3채널 1클릭 업로드 대시보드 (${escapeHtml(dateStr)})</title>
  <style>
    :root { --bg: #0f172a; --card: #111827; --panel: #1f2937; --text: #f8fafc; --muted: #94a3b8; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: "Pretendard", "Malgun Gothic", system-ui, sans-serif; background: #0b1120; color: var(--text); line-height: 1.5; }
    header { position: sticky; top: 0; z-index: 10; background: rgba(11,17,32,.92); backdrop-filter: blur(8px); border-bottom: 1px solid #1e293b; padding: 16px 24px; display: flex; flex-wrap: wrap; gap: 12px; align-items: center; justify-content: space-between; }
    header h1 { margin: 0; font-size: 20px; letter-spacing: -0.02em; }
    .sub { color: var(--muted); font-size: 13px; margin-top: 2px; }
    .progress-pill { background: #1e293b; border: 1px solid #334155; padding: 8px 14px; border-radius: 999px; font-weight: 700; font-size: 14px; }
    .tip { max-width: 1440px; margin: 16px auto 0; padding: 12px 18px; background: #172554; border: 1px solid #1d4ed8; border-radius: 10px; font-size: 13px; color: #dbeafe; }
    .grid { max-width: 1440px; margin: 18px auto 40px; padding: 0 20px; display: grid; grid-template-columns: repeat(auto-fit, minmax(380px, 1fr)); gap: 20px; }
    .card { background: var(--card); border: 1px solid #1f2937; border-top: 5px solid var(--accent); border-radius: 14px; padding: 18px; display: flex; flex-direction: column; gap: 14px; }
    .head-top { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
    .badge { background: var(--accent); color: #fff; font-size: 11px; font-weight: 800; padding: 3px 9px; border-radius: 999px; letter-spacing: .04em; }
    .meta { color: var(--muted); font-size: 12px; }
    .card h2 { margin: 6px 0 2px; font-size: 19px; }
    .note { margin: 0; font-size: 12px; color: #cbd5e1; }
    .video-wrap { background: #000; border-radius: 10px; overflow: hidden; display: flex; justify-content: center; height: 340px; }
    video { height: 100%; width: auto; max-width: 100%; }
    .block { display: flex; flex-direction: column; gap: 6px; }
    .block-head { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
    .block label { font-size: 12px; font-weight: 700; color: #cbd5e1; }
    .mono-box, .path-box { background: var(--panel); border: 1px solid #374151; border-radius: 8px; padding: 9px 11px; font-size: 13px; word-break: break-all; }
    .path-box { font-family: Consolas, monospace; font-size: 12px; color: #93c5fd; }
    .caption-box { width: 100%; background: var(--panel); border: 1px solid #374151; border-radius: 8px; padding: 10px; color: var(--text); font-family: inherit; font-size: 13px; resize: vertical; }
    .btn { cursor: pointer; border: 1px solid #475569; background: #1e293b; color: #f8fafc; padding: 6px 12px; border-radius: 8px; font-size: 12px; font-weight: 700; text-decoration: none; transition: .15s; }
    .btn:hover { background: #334155; }
    .btn.accent { background: var(--accent); border-color: var(--accent); }
    .btn.copied { background: #16a34a !important; border-color: #16a34a !important; }
    .actions { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    .btn.link { text-align: center; padding: 10px 12px; font-size: 13px; }
    .btn.yt { background: #991b1b; border-color: #dc2626; }
    .btn.yt:hover { background: #b91c1c; }
    .btn.ig { background: #831843; border-color: #db2777; }
    .btn.ig:hover { background: #9d174d; }
    .checks { display: flex; flex-direction: column; gap: 8px; padding-top: 8px; border-top: 1px solid #1f2937; }
    .check-item { display: flex; align-items: center; gap: 8px; font-size: 13px; cursor: pointer; }
    .check-item input { width: 17px; height: 17px; accent-color: var(--accent); }
    .empty-msg { color: var(--muted); font-size: 14px; }
  </style>
</head>
<body>
  <header>
    <div>
      <h1>News Reels Studio — 3채널 완전 분리 업로드 대시보드</h1>
      <div class="sub">기준일: ${escapeHtml(dateStr)} · IT / 정치 / 일상 각각 전용 채널로 혼선 없이 업로드</div>
    </div>
    <div class="progress-pill" id="progressPill">오늘 6개 채널 진행률: 0 / 6 완료</div>
  </header>

  <div class="tip">
    <strong>30초 업로드 팁:</strong> 각 카드에서 <strong>[파일 경로 복사]</strong> → YouTube Studio / Instagram에서 <strong>[파일 선택]</strong> 클릭 → 열기 창에 <strong>Ctrl+V 후 Enter</strong> → <strong>[제목 복사]</strong>·<strong>[본문 복사]</strong> 붙여넣기하면 폴더 찾을 필요 없이 바로 올라갑니다. (채널 전환 확인 필수!)
  </div>

  <main class="grid">
    ${cardsHtml}
  </main>

  <script>
    const ITEMS = ${JSON.stringify(payloadForClient)};
    async function copyText(text, btn) {
      try {
        await navigator.clipboard.writeText(text);
      } catch {
        const ta = document.createElement("textarea");
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
      }
      const orig = btn.textContent;
      btn.textContent = "복사됨 ✓";
      btn.classList.add("copied");
      setTimeout(() => { btn.textContent = orig; btn.classList.remove("copied"); }, 1400);
    }

    document.querySelectorAll("button.copy").forEach((btn) => {
      btn.addEventListener("click", () => {
        const item = ITEMS[Number(btn.dataset.idx)];
        const val = item ? item[btn.dataset.field] : "";
        copyText(val, btn);
      });
    });

    const checks = Array.from(document.querySelectorAll(".done-check"));
    function updateProgress() {
      const done = checks.filter((c) => c.checked).length;
      document.getElementById("progressPill").textContent = "오늘 6개 채널 진행률: " + done + " / " + checks.length + " 완료";
    }
    checks.forEach((chk) => {
      const saved = localStorage.getItem("nrs_pub_" + chk.dataset.key);
      if (saved === "1" || chk.dataset.apiDone === "1") chk.checked = true;
      chk.addEventListener("change", () => {
        localStorage.setItem("nrs_pub_" + chk.dataset.key, chk.checked ? "1" : "0");
        updateProgress();
      });
    });
    updateProgress();
  </script>
</body>
</html>`;

  const htmlPath = path.join(outputRoot, "publish-today.html");
  fs.writeFileSync(htmlPath, html, "utf8");

  const foundCount = items.filter((i) => i.pkg).length;
  console.log(`\n[publish-assist] 3채널 업로드 대시보드 생성 완료 (${foundCount}/3 채널 영상 매칭)`);
  console.log(`  Dashboard: ${htmlPath}`);
  for (const { ch, pkg, channelLabel } of items) {
    if (pkg) {
      console.log(`  - [${ch.theme}] ${channelLabel} -> ${pkg.mp4Path}`);
    } else {
      console.log(`  - [${ch.theme}] ${channelLabel} -> (영상 없음)`);
    }
  }

  if (openBrowser) {
    openWithSystem(htmlPath);
  }
  if (openFolders) {
    for (const { pkg } of items) {
      if (pkg?.dir) openWithSystem(pkg.dir);
    }
  }

  return { htmlPath, foundCount, items };
}

function main() {
  const args = process.argv.slice(2);
  const dateIdx = args.indexOf("--date");
  const dateStr = dateIdx !== -1 && args[dateIdx + 1] ? args[dateIdx + 1] : getTodayStr();
  const openBrowser = !args.includes("--no-open");
  const openFolders = args.includes("--open-folders");
  buildPublishDashboard({ dateStr, openBrowser, openFolders });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
