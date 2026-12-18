#!/usr/bin/env node
import path from "node:path";
import { spawnSync } from "node:child_process";

const TASK_NAME = "NewsReelsStudio-Daily8AM";
const START_TIME = process.env.SCHEDULE_START_TIME || "07:20";

function runPowerShell(script) {
  return spawnSync(
    "powershell.exe",
    ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", script],
    { encoding: "utf8" }
  );
}

function main() {
  if (process.platform !== "win32") {
    console.log("Windows 작업 스케줄러는 Windows 환경 전용입니다. 클라우드 자동화는 .github/workflows/daily-news-8am.yml을 사용하세요.");
    process.exit(0);
  }

  const action = (process.argv[2] || "status").toLowerCase();
  const projectDir = process.cwd();
  const psScript = path.resolve(projectDir, "scripts", "run-daily-8am.ps1");

  if (action === "install") {
    const escapedScript = psScript.replace(/'/g, "''");
    const escapedDir = projectDir.replace(/'/g, "''");
    const psInstall = `
$ErrorActionPreference = 'Stop'
$action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File '${escapedScript}'" -WorkingDirectory '${escapedDir}'
$trigger = New-ScheduledTaskTrigger -Daily -At '${START_TIME}'
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -WakeToRun -ExecutionTimeLimit (New-TimeSpan -Hours 2) -MultipleInstances IgnoreNew
Register-ScheduledTask -TaskName '${TASK_NAME}' -Action $action -Trigger $trigger -Settings $settings -Description 'News Reels Studio 3-Channel Daily 08:00 KST Auto-Publisher' -Force | Out-Null
$t = Get-ScheduledTask -TaskName '${TASK_NAME}'
$i = Get-ScheduledTaskInfo -TaskName '${TASK_NAME}'
Write-Output ("NextRunTime=" + $i.NextRunTime)
Write-Output ("DisallowStartIfOnBatteries=" + $t.Settings.DisallowStartIfOnBatteries)
Write-Output ("StopIfGoingOnBatteries=" + $t.Settings.StopIfGoingOnBatteries)
Write-Output ("StartWhenAvailable=" + $t.Settings.StartWhenAvailable)
Write-Output ("WakeToRun=" + $t.Settings.WakeToRun)
`;
    const res = runPowerShell(psInstall);
    if (res.status !== 0) {
      console.error(`[ERROR] 작업 스케줄러 등록 실패:\n${res.stderr || res.stdout}`);
      process.exit(1);
    }
    console.log(`✅ Windows 작업 스케줄러 보강 등록 완료!`);
    console.log(`- 작업 이름: ${TASK_NAME}`);
    console.log(`- 실행 시각: 매일 ${START_TIME} KST (3채널 제작 후 08:00 KST 정각 예약/자동 공개)`);
    console.log(`- 전원 보호: 배터리 시작 허용 / 배터리 전환 시 중단 방지 / 누락 시 자동 실행 / 절전 해제`);
    console.log(`- 실행 파일: ${psScript}`);
    console.log(`- 로그 위치: ${path.join(projectDir, "data", "logs", "daily-YYYY-MM-DD.log")}`);
    if (res.stdout.trim()) {
      console.log(res.stdout.trim().split(/\r?\n/).map((l) => `  ${l}`).join("\n"));
    }
  } else if (action === "remove") {
    const res = runPowerShell(`Unregister-ScheduledTask -TaskName '${TASK_NAME}' -Confirm:$false`);
    if (res.status !== 0) {
      console.error(`[WARN] 삭제할 작업이 없거나 실패했습니다:\n${res.stderr || res.stdout}`);
      process.exit(1);
    }
    console.log(`✅ 작업 스케줄러(${TASK_NAME}) 삭제 완료.`);
  } else {
    const psStatus = `
$t = Get-ScheduledTask -TaskName '${TASK_NAME}' -ErrorAction SilentlyContinue
if (-not $t) {
  Write-Output 'NOT_FOUND'
  exit 0
}
$i = Get-ScheduledTaskInfo -TaskName '${TASK_NAME}'
$trig = $t.Triggers | Select-Object -First 1
Write-Output ("TaskName                   : " + $t.TaskName)
Write-Output ("State                      : " + $t.State)
Write-Output ("StartBoundary              : " + $trig.StartBoundary)
Write-Output ("NextRunTime                : " + $i.NextRunTime)
Write-Output ("LastRunTime                : " + $i.LastRunTime)
Write-Output ("LastTaskResult             : " + $i.LastTaskResult)
Write-Output ("DisallowStartIfOnBatteries : " + $t.Settings.DisallowStartIfOnBatteries)
Write-Output ("StopIfGoingOnBatteries     : " + $t.Settings.StopIfGoingOnBatteries)
Write-Output ("StartWhenAvailable         : " + $t.Settings.StartWhenAvailable)
Write-Output ("WakeToRun                  : " + $t.Settings.WakeToRun)
`;
    const res = runPowerShell(psStatus);
    if (res.status !== 0 || res.stdout.trim() === "NOT_FOUND") {
      console.log(`[INFO] 등록된 스케줄러 작업(${TASK_NAME})이 없습니다. 'npm run schedule:install'로 등록하세요.`);
      process.exit(0);
    }
    console.log(res.stdout.trim());
  }
}

main();
