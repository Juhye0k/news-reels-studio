#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { loadDotEnv } from "./curate-and-script.mjs";
import { resolveZernioThemeConfig } from "./upload-zernio.mjs";

const THEMES = [
  { theme: "ai-tech", prefix: "AI", label: "IT · 테크" },
  { theme: "politics", prefix: "POLITICS", label: "정치" },
  { theme: "daily-life", prefix: "DAILY", label: "일상 · 생활" },
];

function checkPlatformStatus(theme, prefix, platform) {
  const z = resolveZernioThemeConfig(theme);
  if (platform === "youtube") {
    if (z.apiKey && z.youtubeAccountId) {
      return {
        ready: true,
        mode: `Zernio (${z.isUnifiedFallback ? "통합 1계정" : z.isDedicatedKey ? "전용키" : "공통키"} · ${z.youtubeAccountId})`,
      };
    }
    if (z.isDedicatedKey) {
      return { ready: true, mode: "Zernio (전용키 자동매칭)" };
    }
    const hasDirectYt =
      Boolean(process.env.YOUTUBE_CLIENT_ID && process.env.YOUTUBE_CLIENT_SECRET) &&
      Boolean(process.env[`YT_${prefix}_REFRESH_TOKEN`] || process.env.YOUTUBE_REFRESH_TOKEN);
    if (hasDirectYt) {
      return { ready: true, mode: "직접 YouTube v3 API" };
    }
    return {
      ready: false,
      mode: `미연결 (ZERNIO_YT_ACCOUNT_ID 또는 ZERNIO_${prefix}_YT_ACCOUNT_ID 필요)`,
    };
  }

  if (z.apiKey && z.instagramAccountId) {
    return {
      ready: true,
      mode: `Zernio (${z.isUnifiedFallback ? "통합 1계정" : z.isDedicatedKey ? "전용키" : "공통키"} · ${z.instagramAccountId})`,
    };
  }
  if (z.isDedicatedKey) {
    return { ready: true, mode: "Zernio (전용키 자동매칭)" };
  }
  const hasDirectIg = Boolean(
    (process.env[`IG_${prefix}_USER_ID`] && process.env[`IG_${prefix}_ACCESS_TOKEN`]) ||
      (process.env.IG_USER_ID && process.env.IG_ACCESS_TOKEN)
  );
  if (hasDirectIg) {
    return { ready: true, mode: "직접 Instagram Graph API" };
  }
  return {
    ready: false,
    mode: `미연결 (ZERNIO_IG_ACCOUNT_ID 또는 ZERNIO_${prefix}_IG_ACCOUNT_ID 필요)`,
  };
}

function checkSchedulerAndDisk() {
  if (process.platform !== "win32") return null;
  const ps = `
$t = Get-ScheduledTask -TaskName 'NewsReelsStudio-Daily8AM' -ErrorAction SilentlyContinue
$d = Get-PSDrive C
$freeGb = [math]::Round($d.Free / 1GB, 2)
if (-not $t) {
  Write-Output "SCHED=MISSING|FREE_GB=$freeGb"
  exit 0
}
$i = Get-ScheduledTaskInfo -TaskName 'NewsReelsStudio-Daily8AM'
$trig = $t.Triggers | Select-Object -First 1
Write-Output ("SCHED=" + $t.State + "|START=" + $trig.StartBoundary + "|NEXT=" + $i.NextRunTime + "|DISALLOW_BAT=" + $t.Settings.DisallowStartIfOnBatteries + "|STOP_BAT=" + $t.Settings.StopIfGoingOnBatteries + "|WAKE=" + $t.Settings.WakeToRun + "|FREE_GB=" + $freeGb)
`;
  const res = spawnSync("powershell.exe", ["-NoProfile", "-Command", ps], { encoding: "utf8" });
  if (res.status !== 0) return null;
  const out = {};
  for (const part of res.stdout.trim().split("|")) {
    const [k, ...rest] = part.split("=");
    if (k) out[k] = rest.join("=");
  }
  return out;
}

function main() {
  loadDotEnv();
  const unifiedMode = String(process.env.UNIFIED_CHANNEL_MODE || "").toLowerCase() === "true";
  const dailyThemes = (process.env.DAILY_THEMES || "politics")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const dailyCount = Number(process.env.DAILY_VIDEO_COUNT || 2);
  const dailySlots = process.env.DAILY_SCHEDULE_SLOTS || "08:00,08:02";

  console.log("\n==============================================================");
  console.log("  News Reels Studio — 자동화 준비도 진단 (doctor)");
  console.log("==============================================================");

  const hasGemini = Boolean((process.env.GEMINI_API_KEY || "").trim());
  const hasTypecast = Boolean((process.env.TYPECAST_API_KEY || "").trim());
  console.log("\n[1] 영상 제작 파이프라인 (뉴스 수집 · 대본 · 자막 · TTS)");
  console.log(`  - GEMINI_API_KEY   : ${hasGemini ? "✅ 설정됨" : "❌ 미설정"}`);
  console.log(`  - TYPECAST_API_KEY : ${hasTypecast ? "✅ 설정됨" : "⚠️ 미설정 (Gemini/Edge 폴백)"}`);
  console.log(`  - 운영 모드        : ${unifiedMode ? `통합 1계정 (${dailyThemes.join(", ")} · 하루 ${dailyCount}편 · 예약 ${dailySlots} KST)` : `멀티 채널 (${dailyThemes.join(", ")})`}`);

  const activeList = unifiedMode
    ? [THEMES.find((t) => t.theme === dailyThemes[0]) || THEMES[1]]
    : THEMES;

  console.log(`\n[2] 자동 업로드 연결 상태 (${unifiedMode ? "통합 1계정 · 영구 0원 2계정" : "3채널 6계정"})`);
  let readySlots = 0;
  const totalSlots = activeList.length * 2;
  for (const t of activeList) {
    const yt = checkPlatformStatus(t.theme, t.prefix, "youtube");
    const ig = checkPlatformStatus(t.theme, t.prefix, "instagram");
    if (yt.ready) readySlots++;
    if (ig.ready) readySlots++;
    console.log(`  ▶ ${unifiedMode ? `통합 채널 (${t.label} 전용)` : `${t.label} (${t.theme})`}`);
    console.log(`     • YouTube Shorts  : ${yt.ready ? "✅" : "❌"} ${yt.mode}`);
    console.log(`     • Instagram Reels : ${ig.ready ? "✅" : "❌"} ${ig.mode}`);
  }
  console.log(`  ------------------------------------------------------------`);
  console.log(`  총 자동 업로드 연결: ${readySlots} / ${totalSlots} 계정`);

  const sys = checkSchedulerAndDisk();
  if (sys) {
    console.log("\n[3] Windows 예약 스케줄러 & 디스크");
    if (sys.SCHED === "MISSING") {
      console.log("  - 스케줄러 : ❌ 미등록 ('npm run schedule:install' 실행 필요)");
    } else {
      const batSafe = sys.DISALLOW_BAT === "False" && sys.STOP_BAT === "False";
      console.log(`  - 스케줄러 : ✅ ${sys.SCHED} (다음 실행: ${sys.NEXT})`);
      console.log(`  - 전원보호 : ${batSafe ? "✅ 배터리 모드 허용 · 중단 방지" : "⚠️ 배터리 모드 차단 중"} | 절전해제=${sys.WAKE}`);
    }
    const freeNum = Number(sys.FREE_GB || 0);
    console.log(`  - C: 여유  : ${freeNum >= 3 ? "✅" : "⚠️"} ${sys.FREE_GB} GB`);
  }

  console.log("\n[4] 상태 요약");
  if (readySlots === totalSlots && hasGemini) {
    console.log(`  🎉 자동화 준비 100% 완료! 매일 07:20 제작 -> ${dailySlots} KST 자동 예약 공개됩니다.`);
    console.log("  💡 오늘 화제 소재 TOP 5 미리 보기: npm run topics");
  } else {
    console.log("  ⚠️ 미연결 계정이 있습니다. .env의 ZERNIO_API_KEY 및 accountId를 확인하세요.");
  }
  console.log("");
}

main();
