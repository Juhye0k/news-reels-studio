#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { loadDotEnv } from "./curate-and-script.mjs";

const TYPECAST_CANDIDATES = [
  { rank: 1, name: "Seohyeon", id: "tc_69f2e455ea79fd197aa0476f", note: "최신 20대 아나운서" },
  { rank: 2, name: "WeatherSky", id: "tc_606324cd7b4da19a1f6100be", note: "밝은 20대 기상캐스터" },
  { rank: 3, name: "Eunchae", id: "tc_663343c5b1f85ebd9f4896b9", note: "20대 숏폼 뉴스 리포터" },
  { rank: 4, name: "Heesu", id: "tc_6afe5f98176d7a1ba4cde0d0", note: "최신 산뜻한 20대 톤" },
  { rank: 5, name: "Daeun", id: "tc_692799c46508f6b9468c54c7", note: "부드러운 20대 숏폼 톤" },
];

const GEMINI_DEFAULT_CANDIDATES = [
  { rank: 1, file: "gemini-1-Aoede", voice: "Aoede", note: "맑고 산뜻한 20대 여성" },
  { rank: 2, file: "gemini-2-Leda", voice: "Leda", note: "젊고 화사한 20대 아나운서 톤" },
  { rank: 3, file: "gemini-3-Zephyr", voice: "Zephyr", note: "경쾌하고 또렷한 20대 숏폼 톤" },
  { rank: 4, file: "gemini-4-Kore", voice: "Kore", note: "차분하고 단정한 뉴스 톤" },
];

const BRIGHT_ANNOUNCER_STYLE =
  "밝고 화사하며 생기 있는 20대 초중반 한국 여자 뉴스 아나운서 목소리로, 또렷하고 경쾌하게 읽어주세요. 지시문은 절대 읽지 말고 아래 대사만 읽으세요.";
const PURE_ANNOUNCER_STYLE =
  "청순하고 맑으며 예쁜 20대 중반 한국 여자 TV 캐스터 목소리로, 자연스럽고 선명하게 읽어주세요. 지시문은 절대 읽지 말고 아래 대사만 읽으세요.";
const CRISP_ANNOUNCER_STYLE =
  "발음이 매우 또렷하고 깔끔한 20대 한국 여자 뉴스 브리핑 톤으로, 신뢰감 있고 상쾌하게 읽어주세요. 지시문은 절대 읽지 말고 아래 대사만 읽으세요.";
const FAST_SHORTS_STYLE =
  "밝고 에너지 넘치는 20대 한국 여자 쇼츠 크리에이터 뉴스 톤으로, 약간 빠르고 경쾌한 1.08배속 리듬으로 또렷하게 읽어주세요. 지시문은 절대 읽지 말고 아래 대사만 읽으세요.";

const GEMINI_LEDA_STYLE_CANDIDATES = [
  { rank: 1, file: "1-Laomedeia", voice: "Laomedeia", note: "생기·화사한 하이톤 (Leda 최근접)", style: BRIGHT_ANNOUNCER_STYLE },
  { rank: 2, file: "2-Achernar", voice: "Achernar", note: "청순·부드러운 하이톤", style: PURE_ANNOUNCER_STYLE },
  { rank: 3, file: "3-Autonoe", voice: "Autonoe", note: "밝고 쾌활한 20대 테크 캐스터", style: BRIGHT_ANNOUNCER_STYLE },
  { rank: 4, file: "4-Erinome", voice: "Erinome", note: "맑고 또렷한 발음의 뉴스 톤", style: CRISP_ANNOUNCER_STYLE },
  { rank: 5, file: "5-Despina", voice: "Despina", note: "매끄럽고 세련된 20대 톤", style: PURE_ANNOUNCER_STYLE },
  { rank: 6, file: "6-Callirrhoe", voice: "Callirrhoe", note: "친근하고 자연스러운 20대 톤", style: BRIGHT_ANNOUNCER_STYLE },
  { rank: 7, file: "7-Leda-announcer", voice: "Leda", note: "Leda + 청순·또렷 TV 아나운서 튜닝", style: PURE_ANNOUNCER_STYLE },
  { rank: 8, file: "8-Leda-shorts-fast", voice: "Leda", note: "Leda + 경쾌·빠른 1분 쇼츠 튜닝", style: FAST_SHORTS_STYLE },
];

const SAMPLE_TEXT =
  "12월 18일 오늘의 1분 뉴스, 구글 실시간 AI 듀플렉스 공개입니다. 대화 도중 맞장구를 치고 주변 상황을 파악해 먼저 말을 건넵니다. 도움이 되셨다면 좋아요 눌러주세요.";

function wrapPcmAsWav(pcmBuffer, sampleRate = 24000, channels = 1, bitsPerSample = 16) {
  const byteRate = (sampleRate * channels * bitsPerSample) / 8;
  const blockAlign = (channels * bitsPerSample) / 8;
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + pcmBuffer.length, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write("data", 36);
  header.writeUInt32LE(pcmBuffer.length, 40);
  return Buffer.concat([header, pcmBuffer]);
}

async function runGeminiAudition(outDir, preset = "default") {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey.includes("여기에_")) {
    throw new Error("GEMINI_API_KEY가 .env에 설정되어 있지 않습니다.");
  }
  const model = process.env.GEMINI_TTS_MODEL || "gemini-2.5-flash-preview-tts";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const candidates =
    preset === "leda-style" ? GEMINI_LEDA_STYLE_CANDIDATES : GEMINI_DEFAULT_CANDIDATES;
  const targetDir = preset === "leda-style" ? path.join(outDir, "leda-style") : outDir;
  fs.mkdirSync(targetDir, { recursive: true });

  console.log(`\n=== Gemini Native TTS 오디션 (${preset}, ${candidates.length}종, ${model}) ===`);
  for (let i = 0; i < candidates.length; i++) {
    const c = candidates[i];
    const filePath = path.join(targetDir, `${c.file}.wav`);
    if (fs.existsSync(filePath) && fs.statSync(filePath).size > 20000 && !process.argv.includes("--force")) {
      console.log(`  ⏭️ ${c.file}.wav (이미 존재) — ${c.note}`);
      continue;
    }
    const promptText = `${c.style || BRIGHT_ANNOUNCER_STYLE}\n#### 대사\n${SAMPLE_TEXT}`;

    let ok = false;
    for (let attempt = 1; attempt <= 3; attempt++) {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: promptText }] }],
          generationConfig: {
            responseModalities: ["AUDIO"],
            speechConfig: {
              voiceConfig: { prebuiltVoiceConfig: { voiceName: c.voice } },
              languageCode: "ko-KR",
            },
          },
        }),
      });
      if (res.status === 429 || res.status >= 500) {
        const waitMs = attempt * 4000;
        console.warn(`  [RETRY] ${c.file}: HTTP ${res.status}, waiting ${waitMs / 1000}s...`);
        await new Promise((r) => setTimeout(r, waitMs));
        continue;
      }
      if (!res.ok) {
        console.warn(`  [SKIP] ${c.file}: HTTP ${res.status}`);
        break;
      }
      const data = await res.json();
      const part = data?.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
      if (!part) break;
      const mime = (part.inlineData.mimeType || "").toLowerCase();
      const rawBuf = Buffer.from(part.inlineData.data, "base64");
      const isPcm = mime.includes("pcm") || mime.includes("l16");
      const rateMatch = mime.match(/rate=(\d+)/);
      const outBuf = isPcm ? wrapPcmAsWav(rawBuf, rateMatch ? Number(rateMatch[1]) : 24000) : rawBuf;
      const filePath = path.join(targetDir, `${c.file}.wav`);
      fs.writeFileSync(filePath, outBuf);
      console.log(`  ✅ ${c.file}.wav (${Math.round(outBuf.length / 1024)} KB) — ${c.note}`);
      ok = true;
      break;
    }
    if (!ok) {
      console.warn(`  ❌ Failed to generate ${c.file}.wav`);
    }
    if (i < candidates.length - 1) {
      await new Promise((r) => setTimeout(r, 1500));
    }
  }
  console.log(`\n오디션 폴더: ${targetDir}`);
}

async function runTypecastAudition(outDir) {
  const apiKey = process.env.TYPECAST_API_KEY;
  if (!apiKey) throw new Error("TYPECAST_API_KEY가 .env에 설정되어 있지 않습니다.");
  const model = process.env.TYPECAST_MODEL || "ssfm-v31";
  const tempo = Number(process.env.TYPECAST_TEMPO || "1.08");

  console.log(`\n=== Typecast 20대 여성 아나운서 5종 오디션 (${model}, ${tempo}x) ===`);
  for (const c of TYPECAST_CANDIDATES) {
    const res = await fetch("https://api.typecast.ai/v1/text-to-speech", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-API-KEY": apiKey },
      body: JSON.stringify({
        voice_id: c.id,
        text: SAMPLE_TEXT,
        model,
        prompt: { emotion_type: "preset", emotion_preset: "normal" },
        output: { audio_format: "mp3", audio_tempo: tempo },
      }),
    });
    if (!res.ok) {
      console.warn(`  [SKIP] ${c.name}: HTTP ${res.status}`);
      continue;
    }
    const filePath = path.join(outDir, `typecast-${c.rank}-${c.name}.mp3`);
    fs.writeFileSync(filePath, Buffer.from(await res.arrayBuffer()));
    console.log(`  ✅ typecast-${c.rank}-${c.name}.mp3 (${c.id}) — ${c.note}`);
  }
  console.log(`\n오디션 폴더: ${outDir}`);
}

async function main() {
  loadDotEnv();
  const args = process.argv.slice(2);
  const providerArg = args.find((a) => a.startsWith("--provider="));
  const presetArg = args.find((a) => a.startsWith("--preset="));
  const provider = (providerArg ? providerArg.split("=")[1] : "gemini").toLowerCase();
  const preset = (presetArg ? presetArg.split("=")[1] : "default").toLowerCase();

  const outDir = path.resolve(process.cwd(), "output", "voice-audition");
  fs.mkdirSync(outDir, { recursive: true });

  if (provider === "gemini") {
    await runGeminiAudition(outDir, preset);
  } else if (provider === "typecast") {
    await runTypecastAudition(outDir);
  } else {
    throw new Error(`Unsupported audition provider: ${provider} (use --provider=gemini or --provider=typecast)`);
  }
}

main().catch((err) => {
  console.error(`[ERROR] ${err.message}`);
  process.exit(1);
});
