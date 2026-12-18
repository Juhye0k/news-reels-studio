#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { parseFile } from "music-metadata";
import { MsEdgeTTS, OUTPUT_FORMAT } from "msedge-tts";
import { fal } from "@fal-ai/client";
import { loadDotEnv } from "./curate-and-script.mjs";

const DEFAULT_EDGE_VOICES = {
  "ai-tech": { voice: "ko-KR-SunHiNeural", rate: "+14%", padSec: 0.08 },
  politics: { voice: "ko-KR-SunHiNeural", rate: "+12%", padSec: 0.08 },
  "daily-life": { voice: "ko-KR-SunHiNeural", rate: "+13%", padSec: 0.08 },
};

function estimateDurationSec(text = "", theme = "ai-tech") {
  const clean = text.replace(/\s+/g, "");
  const charsPerSec = theme === "ai-tech" ? 6.2 : 5.6;
  return Number(Math.max(2.6, clean.length / charsPerSec + 0.55).toFixed(2));
}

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

async function listTypecastVoices() {
  loadDotEnv();
  const apiKey = process.env.TYPECAST_API_KEY;
  if (!apiKey) {
    console.error("TYPECAST_API_KEY가 .env에 설정되어 있지 않습니다.");
    process.exit(1);
  }
  const model = process.env.TYPECAST_MODEL || "ssfm-v31";
  const res = await fetch(
    `https://api.typecast.ai/v2/voices?model=${encodeURIComponent(model)}&gender=female`,
    { headers: { "X-API-KEY": apiKey } }
  );
  if (!res.ok) {
    throw new Error(`Typecast voices HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
  }
  const voices = await res.json();
  const list = Array.isArray(voices) ? voices : voices.voices || voices.data || [];
  const newsFocused = list.filter((v) =>
    (v.use_cases || []).some((u) => /Announcer|News Reporter|TikTok|Reels/i.test(u))
  );
  const display = newsFocused.length > 0 ? newsFocused : list;
  console.log(`\n=== Typecast Female Voices (${model}, ${display.length} matches) ===`);
  for (const v of display.slice(0, 40)) {
    console.log(
      `- ${v.voice_id || v.id} | ${v.voice_name || v.name} | ${v.age || ""} | ${(v.use_cases || []).join(", ")}`
    );
  }
}

async function synthesizeTypecast({ text, theme, outputBasePath }) {
  const apiKey = process.env.TYPECAST_API_KEY;
  const voiceId =
    theme === "politics" && process.env.TYPECAST_POLITICS_VOICE_ID
      ? process.env.TYPECAST_POLITICS_VOICE_ID
      : process.env.TYPECAST_VOICE_ID;
  const model = process.env.TYPECAST_MODEL || "ssfm-v31";
  if (!apiKey || !voiceId) {
    throw new Error("TYPECAST_API_KEY or TYPECAST_VOICE_ID is not configured");
  }

  const tempo = Number(process.env.TYPECAST_TEMPO || "1.08");
  const res = await fetch("https://api.typecast.ai/v1/text-to-speech", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-API-KEY": apiKey,
    },
    body: JSON.stringify({
      voice_id: voiceId,
      text,
      model,
      prompt: {
        emotion_type: "preset",
        emotion_preset: "normal",
      },
      output: {
        audio_format: "mp3",
        audio_tempo: Number.isFinite(tempo) ? tempo : 1.08,
      },
    }),
  });

  if (!res.ok) {
    throw new Error(`Typecast HTTP ${res.status}: ${(await res.text()).slice(0, 260)}`);
  }

  const outPath = `${outputBasePath}.mp3`;
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(outPath, buf);
  const meta = await parseFile(outPath);
  return { filePath: outPath, ext: "mp3", duration: meta.format.duration || 3.0 };
}

async function synthesizeGeminiTts({ text, theme, outputBasePath }) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey.includes("여기에_")) {
    throw new Error("GEMINI_API_KEY is not configured");
  }
  const model = process.env.GEMINI_TTS_MODEL || "gemini-2.5-flash-preview-tts";
  const voiceName = process.env.GEMINI_TTS_VOICE || "Kore";
  const styleLead =
    theme === "politics"
      ? "차분하고 신뢰감 있는 20대 한국 여자 뉴스 아나운서 톤으로 또렷하게 읽어주세요: "
      : "밝고 경쾌하며 또렷한 20대 한국 여자 테크 아나운서 톤으로 자연스럽게 읽어주세요: ";

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ text: `${styleLead}${text}` }] }],
      generationConfig: {
        responseModalities: ["AUDIO"],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName },
          },
          languageCode: "ko-KR",
        },
      },
    }),
  });

  if (!res.ok) {
    throw new Error(`Gemini TTS HTTP ${res.status}: ${(await res.text()).slice(0, 260)}`);
  }

  const data = await res.json();
  const part = data?.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
  if (!part) {
    throw new Error("Gemini TTS returned no inline audio data");
  }

  const mime = (part.inlineData.mimeType || "").toLowerCase();
  const rawBuf = Buffer.from(part.inlineData.data, "base64");
  const isPcm = mime.includes("pcm") || mime.includes("l16");
  const ext = mime.includes("mpeg") || mime.includes("mp3") ? "mp3" : "wav";
  const outPath = `${outputBasePath}.${ext}`;

  if (isPcm) {
    const rateMatch = mime.match(/rate=(\d+)/);
    const sampleRate = rateMatch ? Number(rateMatch[1]) : 24000;
    fs.writeFileSync(outPath, wrapPcmAsWav(rawBuf, sampleRate));
  } else {
    fs.writeFileSync(outPath, rawBuf);
  }

  const meta = await parseFile(outPath);
  return { filePath: outPath, ext, duration: meta.format.duration || 3.0 };
}

async function synthesizeElevenLabs({ text, outputBasePath }) {
  const apiKey = process.env.ELEVENLABS_API_KEY;
  const voiceId = process.env.ELEVENLABS_VOICE_ID || "21m00Tcm4TlvDq8ikWAM";
  const modelId = process.env.ELEVENLABS_MODEL || "eleven_v3";
  if (!apiKey) {
    throw new Error("ELEVENLABS_API_KEY is not configured");
  }

  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "xi-api-key": apiKey,
      Accept: "audio/mpeg",
    },
    body: JSON.stringify({
      text,
      model_id: modelId,
      voice_settings: { stability: 0.5, similarity_boost: 0.78 },
    }),
  });

  if (!res.ok) {
    throw new Error(`ElevenLabs HTTP ${res.status}: ${(await res.text()).slice(0, 260)}`);
  }

  const outPath = `${outputBasePath}.mp3`;
  fs.writeFileSync(outPath, Buffer.from(await res.arrayBuffer()));
  const meta = await parseFile(outPath);
  return { filePath: outPath, ext: "mp3", duration: meta.format.duration || 3.0 };
}

async function synthesizeMiniMaxFal({ text, outputBasePath }) {
  const falKey = process.env.FAL_KEY;
  if (!falKey) throw new Error("FAL_KEY is not configured");
  fal.config({ credentials: falKey });

  const endpoint = process.env.MINIMAX_FAL_ENDPOINT || "fal-ai/minimax/speech-02-hd";
  const voiceId = process.env.MINIMAX_VOICE_ID || "Korean_SweetGirl";
  const speed = Number(process.env.MINIMAX_SPEED || "1.08");

  const result = await fal.subscribe(endpoint, {
    input: {
      text,
      voice_setting: {
        voice_id: voiceId,
        speed: Number.isFinite(speed) ? speed : 1.08,
        vol: 1.0,
        pitch: 0,
      },
      language_boost: "Korean",
    },
  });

  const audioUrl = result?.data?.audio?.url || result?.audio?.url;
  if (!audioUrl) throw new Error("MiniMax Speech returned no audio URL");

  const res = await fetch(audioUrl);
  if (!res.ok) throw new Error(`MiniMax audio download HTTP ${res.status}`);
  const outPath = `${outputBasePath}.mp3`;
  fs.writeFileSync(outPath, Buffer.from(await res.arrayBuffer()));
  const meta = await parseFile(outPath);
  return { filePath: outPath, ext: "mp3", duration: meta.format.duration || 3.0 };
}

async function synthesizeSupertonePlay({ text, outputBasePath }) {
  const apiKey = process.env.SUPERTONE_API_KEY;
  const voiceId = process.env.SUPERTONE_VOICE_ID;
  if (!apiKey || !voiceId) {
    throw new Error("SUPERTONE_API_KEY or SUPERTONE_VOICE_ID is not configured");
  }
  const res = await fetch(`https://supertoneapi.com/v1/text-to-speech/${encodeURIComponent(voiceId)}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-sup-api-key": apiKey,
    },
    body: JSON.stringify({
      text,
      language: "ko",
      model: process.env.SUPERTONE_MODEL || "sona_speech_1",
      output_format: "mp3",
      voice_settings: {
        speed: Number(process.env.SUPERTONE_SPEED || "1.08"),
      },
    }),
  });
  if (!res.ok) {
    throw new Error(`Supertone Play HTTP ${res.status}: ${(await res.text()).slice(0, 260)}`);
  }
  const outPath = `${outputBasePath}.mp3`;
  fs.writeFileSync(outPath, Buffer.from(await res.arrayBuffer()));
  const meta = await parseFile(outPath);
  return { filePath: outPath, ext: "mp3", duration: meta.format.duration || 3.0 };
}

async function synthesizeQwen3TtsReplicate({ text, theme, outputBasePath }) {
  const token = process.env.REPLICATE_API_TOKEN;
  if (!token) {
    throw new Error("REPLICATE_API_TOKEN is not configured");
  }
  const modelSlug = process.env.QWEN_TTS_MODEL || "qwen/qwen3-tts";
  const stylePrompt =
    theme === "politics"
      ? "Calm, clear, trustworthy Korean female TV news anchor in her 20s"
      : "Bright, crisp, energetic Korean female tech news anchor in her 20s";

  const input = {
    text,
    language: "Korean",
    voice_description: process.env.QWEN_TTS_VOICE_DESC || stylePrompt,
  };
  if (process.env.QWEN_TTS_REF_AUDIO_URL) {
    input.reference_audio = process.env.QWEN_TTS_REF_AUDIO_URL;
  }

  const res = await fetch(`https://api.replicate.com/v1/models/${modelSlug}/predictions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      Prefer: "wait=60",
    },
    body: JSON.stringify({ input }),
  });
  if (!res.ok) {
    throw new Error(`Replicate Qwen3-TTS HTTP ${res.status}: ${(await res.text()).slice(0, 260)}`);
  }
  let pred = await res.json();
  while (pred.status === "starting" || pred.status === "processing") {
    await new Promise((r) => setTimeout(r, 2000));
    const poll = await fetch(pred.urls.get, { headers: { Authorization: `Bearer ${token}` } });
    pred = await poll.json();
  }
  if (pred.status !== "succeeded") {
    throw new Error(`Qwen3-TTS prediction ${pred.status}: ${pred.error || "unknown"}`);
  }
  const audioUrl = Array.isArray(pred.output) ? pred.output[0] : pred.output;
  if (!audioUrl) throw new Error("Qwen3-TTS returned no audio URL");

  const audioRes = await fetch(audioUrl);
  const ct = (audioRes.headers.get("content-type") || "").toLowerCase();
  const ext = ct.includes("mpeg") || ct.includes("mp3") ? "mp3" : "wav";
  const outPath = `${outputBasePath}.${ext}`;
  fs.writeFileSync(outPath, Buffer.from(await audioRes.arrayBuffer()));
  const meta = await parseFile(outPath);
  return { filePath: outPath, ext, duration: meta.format.duration || 3.0 };
}

async function synthesizeOssHttpTts({ text, theme, outputBasePath }) {
  const baseUrl = (process.env.OSS_TTS_BASE_URL || "").replace(/\/+$/, "");
  if (!baseUrl) {
    throw new Error("OSS_TTS_BASE_URL is not configured");
  }
  const headers = { "Content-Type": "application/json" };
  if (process.env.OSS_TTS_API_KEY) {
    headers.Authorization = `Bearer ${process.env.OSS_TTS_API_KEY}`;
  }
  const res = await fetch(`${baseUrl}/audio/speech`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      model: process.env.OSS_TTS_MODEL || "qwen3-tts",
      input: text,
      voice:
        theme === "politics"
          ? process.env.OSS_TTS_POLITICS_VOICE || process.env.OSS_TTS_VOICE || "female_anchor"
          : process.env.OSS_TTS_VOICE || "female_anchor",
      speed: Number(process.env.OSS_TTS_SPEED || "1.08"),
      response_format: "wav",
    }),
  });
  if (!res.ok) {
    throw new Error(`OSS HTTP TTS ${res.status}: ${(await res.text()).slice(0, 240)}`);
  }
  const outPath = `${outputBasePath}.wav`;
  fs.writeFileSync(outPath, Buffer.from(await res.arrayBuffer()));
  const meta = await parseFile(outPath);
  return { filePath: outPath, ext: "wav", duration: meta.format.duration || 3.0 };
}

async function synthesizeEdgeTts({ text, voice, rate, outputBasePath }) {
  const outPath = `${outputBasePath}.mp3`;
  const tts = new MsEdgeTTS();
  try {
    await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
    const { audioStream } = tts.toStream(text, { rate });
    await new Promise((resolve, reject) => {
      const chunks = [];
      audioStream.on("data", (chunk) => chunks.push(chunk));
      audioStream.on("error", reject);
      audioStream.on("end", () => {
        fs.writeFileSync(outPath, Buffer.concat(chunks));
        resolve();
      });
    });
  } finally {
    tts.close();
  }

  const meta = await parseFile(outPath);
  return { filePath: outPath, ext: "mp3", duration: meta.format.duration || 3.0 };
}

function getProviderChain() {
  const preferred = (process.env.TTS_PROVIDER || "typecast").toLowerCase();
  const ordered = [preferred, "typecast", "gemini", "edge"];
  return [...new Set(ordered)];
}

export async function generateStoryboardTts(storyboardPath, options = {}) {
  loadDotEnv();
  const { silent = false, outJsonPath = null } = options;
  const absInput = path.resolve(process.cwd(), storyboardPath);
  const storyboard = JSON.parse(fs.readFileSync(absInput, "utf8").replace(/^\uFEFF/, ""));

  const edgeDefaults = DEFAULT_EDGE_VOICES[storyboard.theme] || DEFAULT_EDGE_VOICES["ai-tech"];
  const edgeVoice = storyboard.voice || edgeDefaults.voice;
  const edgeRate = storyboard.voiceRate || edgeDefaults.rate;
  const padSec = edgeDefaults.padSec;
  const chain = getProviderChain();

  const audioDirName = `${storyboard.theme}-${storyboard.slug}`;
  const publicAudioDir = path.resolve(process.cwd(), "public", "audio", audioDirName);
  if (!silent) {
    fs.mkdirSync(publicAudioDir, { recursive: true });
  }

  let totalSec = 0;
  let activeProviderLogged = false;

  for (const scene of storyboard.scenes) {
    if (silent || !scene.narration?.trim()) {
      scene.audioPath = "";
      scene.durationSec = scene.durationSec || estimateDurationSec(scene.narration, storyboard.theme);
      totalSec += scene.durationSec;
      continue;
    }

    const outputBasePath = path.join(publicAudioDir, scene.id);
    let synthesized = null;

    for (const provider of chain) {
      try {
        if (provider === "qwen3-tts") {
          if (!process.env.REPLICATE_API_TOKEN) continue;
          synthesized = await synthesizeQwen3TtsReplicate({
            text: scene.narration,
            theme: storyboard.theme,
            outputBasePath,
          });
        } else if (provider === "oss-http") {
          if (!process.env.OSS_TTS_BASE_URL) continue;
          synthesized = await synthesizeOssHttpTts({
            text: scene.narration,
            theme: storyboard.theme,
            outputBasePath,
          });
        } else if (provider === "typecast") {
          if (!process.env.TYPECAST_API_KEY || !process.env.TYPECAST_VOICE_ID) {
            if (!activeProviderLogged) {
              console.log("  [TTS] TYPECAST_API_KEY/VOICE_ID 미설정 -> 다음 폴백 프로바이더 시도");
              activeProviderLogged = true;
            }
            continue;
          }
          synthesized = await synthesizeTypecast({
            text: scene.narration,
            theme: storyboard.theme,
            outputBasePath,
          });
        } else if (provider === "minimax") {
          if (!process.env.FAL_KEY) continue;
          synthesized = await synthesizeMiniMaxFal({ text: scene.narration, outputBasePath });
        } else if (provider === "supertone") {
          if (!process.env.SUPERTONE_API_KEY || !process.env.SUPERTONE_VOICE_ID) continue;
          synthesized = await synthesizeSupertonePlay({ text: scene.narration, outputBasePath });
        } else if (provider === "elevenlabs") {
          if (!process.env.ELEVENLABS_API_KEY) continue;
          synthesized = await synthesizeElevenLabs({ text: scene.narration, outputBasePath });
        } else if (provider === "gemini") {
          if (!process.env.GEMINI_API_KEY || process.env.GEMINI_API_KEY.includes("여기에_")) continue;
          synthesized = await synthesizeGeminiTts({
            text: scene.narration,
            theme: storyboard.theme,
            outputBasePath,
          });
        } else if (provider === "edge") {
          synthesized = await synthesizeEdgeTts({
            text: scene.narration,
            voice: edgeVoice,
            rate: edgeRate,
            outputBasePath,
          });
        }

        if (synthesized) {
          console.log(
            `  [TTS:${provider}] ${scene.id} -> ${scene.id}.${synthesized.ext} (${synthesized.duration.toFixed(2)}s)`
          );
          scene.audioPath = `audio/${audioDirName}/${scene.id}.${synthesized.ext}`;
          scene.durationSec = Number((synthesized.duration + padSec).toFixed(2));
          break;
        }
      } catch (err) {
        console.warn(`  [WARN] TTS(${provider}) failed for ${scene.id}: ${err.message}`);
      }
    }

    if (!synthesized) {
      scene.audioPath = "";
      scene.durationSec = estimateDurationSec(scene.narration, storyboard.theme);
    }

    totalSec += scene.durationSec;
  }

  storyboard.totalDurationSec = Number(totalSec.toFixed(2));

  const targetOut = outJsonPath
    ? path.resolve(process.cwd(), outJsonPath)
    : absInput.replace(/\.json$/i, ".resolved.json");
  fs.mkdirSync(path.dirname(targetOut), { recursive: true });
  fs.writeFileSync(targetOut, JSON.stringify(storyboard, null, 2), "utf8");

  console.log(
    `[TTS] Completed (${storyboard.scenes.length} scenes, total ${storyboard.totalDurationSec}s) -> ${targetOut}`
  );
  return { storyboard, resolvedPath: targetOut };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const args = process.argv.slice(2);
  if (args.includes("--list-typecast")) {
    listTypecastVoices().catch((err) => {
      console.error(err.message);
      process.exit(1);
    });
  } else {
    const silent = args.includes("--silent");
    const inputPath = args.find((a) => !a.startsWith("--"));
    if (!inputPath) {
      console.error("Usage: node scripts/generate-tts.mjs <storyboard.json> [--silent] | --list-typecast");
      process.exit(1);
    }
    generateStoryboardTts(inputPath, { silent }).catch((err) => {
      console.error(err);
      process.exit(1);
    });
  }
}
