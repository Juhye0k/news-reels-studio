#!/usr/bin/env node
import http from "node:http";
import { loadDotEnv } from "./curate-and-script.mjs";

const PORT = 48123;
const REDIRECT_URI = `http://127.0.0.1:${PORT}/oauth2callback`;
const SCOPE = "https://www.googleapis.com/auth/youtube.upload";

const ENV_KEY_BY_CHANNEL = {
  "ai-tech": "YT_AI_REFRESH_TOKEN",
  politics: "YT_POLITICS_REFRESH_TOKEN",
  "daily-life": "YT_DAILY_REFRESH_TOKEN",
  default: "YOUTUBE_REFRESH_TOKEN",
};

async function main() {
  loadDotEnv();
  const args = process.argv.slice(2);
  const channelArg = args.find((a) => a.startsWith("--channel="));
  const channel = channelArg ? channelArg.split("=")[1] : "default";
  const envKeyName = ENV_KEY_BY_CHANNEL[channel] || "YOUTUBE_REFRESH_TOKEN";

  const clientId = process.env.YOUTUBE_CLIENT_ID;
  const clientSecret = process.env.YOUTUBE_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    console.error("먼저 .env에 YOUTUBE_CLIENT_ID 와 YOUTUBE_CLIENT_SECRET 를 설정하세요.");
    console.error("발급 경로: Google Cloud Console -> APIs & Services -> Credentials -> OAuth 2.0 Client ID (Desktop/Web)");
    console.error(`리디렉션 URI 등록 필요: ${REDIRECT_URI}`);
    process.exit(1);
  }

  const authUrl =
    "https://accounts.google.com/o/oauth2/v2/auth?" +
    new URLSearchParams({
      client_id: clientId,
      redirect_uri: REDIRECT_URI,
      response_type: "code",
      scope: SCOPE,
      access_type: "offline",
      prompt: "consent",
    }).toString();

  console.log(`\n=== YouTube Shorts OAuth 2.0 최초 1회 인증 (${channel}) ===`);
  console.log(`아래 URL을 브라우저에 열어 업로드할 유튜브 채널 계정으로 로그인하세요:\n`);
  console.log(authUrl);
  console.log(`\n로컬 콜백 대기 중 (${REDIRECT_URI})...`);

  const server = http.createServer(async (req, res) => {
    try {
      const reqUrl = new URL(req.url, `http://127.0.0.1:${PORT}`);
      if (reqUrl.pathname !== "/oauth2callback") {
        res.writeHead(404);
        res.end("Not Found");
        return;
      }
      const code = reqUrl.searchParams.get("code");
      const error = reqUrl.searchParams.get("error");
      if (error || !code) {
        res.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" });
        res.end(`인증 실패: ${error || "missing code"}`);
        server.close();
        process.exit(1);
      }

      const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          code,
          client_id: clientId,
          client_secret: clientSecret,
          redirect_uri: REDIRECT_URI,
          grant_type: "authorization_code",
        }),
      });
      const tokenData = await tokenRes.json();
      if (!tokenRes.ok || !tokenData.refresh_token) {
        throw new Error(`Token exchange failed: ${JSON.stringify(tokenData)}`);
      }

      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end("<h2>YouTube OAuth 인증 완료! 터미널 창을 확인하세요.</h2>");

      console.log("\n✅ Refresh Token 발급 완료! 아래 1줄을 .env에 추가하세요:\n");
      console.log(`${envKeyName}=${tokenData.refresh_token}\n`);
      server.close();
    } catch (err) {
      console.error(`[ERROR] ${err.message}`);
      res.writeHead(500);
      res.end("Internal Error");
      server.close();
      process.exit(1);
    }
  });

  server.listen(PORT, "127.0.0.1");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
