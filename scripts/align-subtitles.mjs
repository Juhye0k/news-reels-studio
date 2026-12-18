#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { loadDotEnv } from "./curate-and-script.mjs";

function parseOffsetSec(val) {
  if (typeof val === "number" && Number.isFinite(val)) return val;
  const s = String(val || "0").trim();
  const m = s.match(/^([\d.]+)s?$/i);
  return m ? Number(m[1]) : 0;
}

function getAudioMime(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".mp3") return "audio/mpeg";
  if (ext === ".wav") return "audio/wav";
  if (ext === ".ogg") return "audio/ogg";
  return "audio/mpeg";
}

async function transcribeWordTimestamps(audioAbsPath, apiKey) {
  const model = process.env.GEMINI_TRANSCRIBE_MODEL || "gemini-transcribe-1";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const audioB64 = fs.readFileSync(audioAbsPath).toString("base64");
  const mimeType = getAudioMime(audioAbsPath);

  for (let attempt = 1; attempt <= 3; attempt++) {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ inlineData: { mimeType, data: audioB64 } }] }],
        generationConfig: {
          audioTranscriptionConfig: { wordTimestamp: true },
        },
      }),
    });

    if (res.status === 429 || res.status >= 500) {
      await new Promise((r) => setTimeout(r, attempt * 2500));
      continue;
    }
    if (!res.ok) {
      throw new Error(`Transcribe HTTP ${res.status}: ${(await res.text()).slice(0, 220)}`);
    }

    const data = await res.json();
    const parts = data?.candidates?.[0]?.content?.parts || [];
    const txPart = parts.find((p) => p.audioTranscription?.words?.length > 0);
    if (!txPart) return [];

    return txPart.audioTranscription.words
      .map((w) => ({
        word: String(w.word || "").trim(),
        startSec: parseOffsetSec(w.startOffset),
        endSec: parseOffsetSec(w.endOffset),
      }))
      .filter((w) => w.word.length > 0);
  }
  return [];
}

/**
 * Align exact narration words against STT word timestamps so subtitles keep
 * 100% clean Korean script spelling while inheriting exact real speech timing.
 */
function alignNarrationWords(narration, sttWords, sceneDurationSec) {
  const cleanWords = String(narration || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (cleanWords.length === 0) return [];
  if (!sttWords || sttWords.length === 0) {
    // Fallback proportional timing
    const totalChars = cleanWords.reduce((a, w) => a + w.length, 0) || 1;
    let t = 0;
    return cleanWords.map((word) => {
      const dur = (word.length / totalChars) * sceneDurationSec;
      const item = { word, startSec: Number(t.toFixed(3)), endSec: Number((t + dur).toFixed(3)) };
      t += dur;
      return item;
    });
  }

  // Exact 1-to-1 count match
  if (cleanWords.length === sttWords.length) {
    return cleanWords.map((word, idx) => ({
      word,
      startSec: sttWords[idx].startSec,
      endSec: Math.max(sttWords[idx].endSec, sttWords[idx].startSec + 0.06),
    }));
  }

  // Build cumulative character timeline over STT words and sample at narration word boundaries
  const sttNorm = sttWords.map((w) => w.word.replace(/[^\w가-힣]/g, "") || w.word);
  const sttCum = [];
  let sttTotal = 0;
  for (let i = 0; i < sttWords.length; i++) {
    const len = Math.max(1, sttNorm[i].length);
    sttCum.push({
      charStart: sttTotal,
      charEnd: sttTotal + len,
      startSec: sttWords[i].startSec,
      endSec: sttWords[i].endSec,
    });
    sttTotal += len;
  }

  const timeAtRatio = (ratio) => {
    const pos = Math.max(0, Math.min(1, ratio)) * sttTotal;
    for (const seg of sttCum) {
      if (pos <= seg.charEnd) {
        const span = Math.max(1, seg.charEnd - seg.charStart);
        const frac = Math.max(0, Math.min(1, (pos - seg.charStart) / span));
        return seg.startSec + frac * Math.max(0.02, seg.endSec - seg.startSec);
      }
    }
    return sttCum[sttCum.length - 1]?.endSec || sceneDurationSec;
  };

  const narNorm = cleanWords.map((w) => w.replace(/[^\w가-힣]/g, "") || w);
  const narTotal = narNorm.reduce((a, s) => a + Math.max(1, s.length), 0) || 1;

  let cursor = 0;
  return cleanWords.map((word, idx) => {
    const len = Math.max(1, narNorm[idx].length);
    const startSec = Number(timeAtRatio(cursor / narTotal).toFixed(3));
    cursor += len;
    const endSec = Number(Math.max(startSec + 0.05, timeAtRatio(cursor / narTotal)).toFixed(3));
    return { word, startSec, endSec };
  });
}

function pickHighlight(chunkText, preferredHighlights = []) {
  for (const h of preferredHighlights) {
    if (h && chunkText.includes(h)) return h;
  }
  const tokens = chunkText
    .split(/\s+/)
    .map((t) => t.replace(/[.,!?'"()]+$/g, "").replace(/^['"(]+/g, ""))
    .filter((t) => t.length >= 2);
  if (tokens.length === 0) return "";
  // Prefer tokens containing numbers or English brand names, else longest meaningful word
  const numOrEng = tokens.find((t) => /[0-9A-Za-z]/.test(t));
  if (numOrEng) return numOrEng;
  return tokens.sort((a, b) => b.length - a.length)[0] || "";
}

function groupAlignedWordsIntoChunks(alignedWords, preferredHighlights, sceneDurationSec) {
  if (alignedWords.length === 0) return [];

  const groups = [];
  let cur = [];

  for (let i = 0; i < alignedWords.length; i++) {
    const item = alignedWords[i];
    const nextText = [...cur.map((x) => x.word), item.word].join(" ");
    const curText = cur.map((x) => x.word).join(" ");

    // Calm broadcast clause rhythm: 24~34 chars / 5~7 words (~2.5~3.8s dwell time)
    const shouldBreakBefore =
      cur.length > 0 &&
      (nextText.length > 34 || cur.length >= 7);

    if (shouldBreakBefore) {
      groups.push(cur);
      cur = [item];
    } else {
      cur.push(item);
    }

    const updatedText = cur.map((x) => x.word).join(" ");
    // Natural break after sentence-ending punctuation once chunk is readable
    if (/[.!?]$/.test(item.word) && updatedText.length >= 10) {
      groups.push(cur);
      cur = [];
    } else if (/,$/.test(item.word) && updatedText.length >= 18) {
      // Natural pause at comma when clause already fills ~1-2 compact lines
      groups.push(cur);
      cur = [];
    }
  }
  if (cur.length > 0) {
    // Absorb tiny 1~2 word orphan tail so it doesn't flash briefly
    const prevText = groups.length > 0 ? groups[groups.length - 1].map((x) => x.word).join(" ") : "";
    const curText = cur.map((x) => x.word).join(" ");
    if (
      cur.length <= 2 &&
      groups.length > 0 &&
      `${prevText} ${curText}`.length <= 38
    ) {
      groups[groups.length - 1].push(...cur);
    } else {
      groups.push(cur);
    }
  }

  // Convert groups into seamless, zero-flicker timed SubtitleChunks
  const chunks = groups.map((g) => {
    const text = g.map((x) => x.word).join(" ");
    return {
      text,
      highlight: pickHighlight(text, preferredHighlights),
      startSec: Number(g[0].startSec.toFixed(3)),
      endSec: Number(g[g.length - 1].endSec.toFixed(3)),
    };
  });

  // Seamless boundaries: show chunk 0 cleanly near start, bridge inter-word silence to next chunk start
  for (let i = 0; i < chunks.length; i++) {
    if (i === 0 && chunks[0].startSec < 0.3) {
      chunks[0].startSec = 0;
    }
    if (i < chunks.length - 1) {
      const nextStart = Math.max(chunks[i].startSec + 0.12, chunks[i + 1].startSec);
      chunks[i].endSec = Number(nextStart.toFixed(3));
      chunks[i + 1].startSec = Number(nextStart.toFixed(3));
    } else {
      chunks[i].endSec = Number(Math.max(chunks[i].endSec, sceneDurationSec).toFixed(3));
    }
  }

  return chunks;
}

export async function alignStoryboardSubtitles(storyboardPath, options = {}) {
  loadDotEnv();
  const { outJsonPath = null } = options;
  const absInput = path.resolve(process.cwd(), storyboardPath);
  const storyboard = JSON.parse(fs.readFileSync(absInput, "utf8").replace(/^\uFEFF/, ""));

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey.includes("여기에_")) {
    console.log("  [ALIGN] GEMINI_API_KEY 미설정 -> 기본 자막 타이밍 유지");
    return { storyboard, alignedCount: 0 };
  }

  let alignedCount = 0;
  for (const scene of storyboard.scenes) {
    if (!scene.audioPath || !scene.narration?.trim()) continue;
    const audioAbs = path.resolve(process.cwd(), "public", scene.audioPath);
    if (!fs.existsSync(audioAbs)) continue;

    const preferredHighlights = (scene.subtitles || [])
      .map((c) => c.highlight)
      .filter(Boolean);
    const sceneDurationSec = Number(scene.durationSec || 4.0);

    try {
      const sttWords = await transcribeWordTimestamps(audioAbs, apiKey);
      if (sttWords.length > 0) {
        const alignedWords = alignNarrationWords(scene.narration, sttWords, sceneDurationSec);
        const timedChunks = groupAlignedWordsIntoChunks(
          alignedWords,
          preferredHighlights,
          sceneDurationSec
        );
        if (timedChunks.length > 0) {
          scene.subtitles = timedChunks;
          alignedCount++;
          console.log(
            `  [ALIGN] ${scene.id} -> ${timedChunks.length} timed chunks (${sttWords.length} STT words, 0.00s~${sceneDurationSec.toFixed(2)}s)`
          );
        }
      }
    } catch (err) {
      console.warn(`  [WARN] Subtitle align failed for ${scene.id}: ${err.message}`);
    }
  }

  const targetOut = outJsonPath ? path.resolve(process.cwd(), outJsonPath) : absInput;
  fs.writeFileSync(targetOut, JSON.stringify(storyboard, null, 2), "utf8");
  return { storyboard, resolvedPath: targetOut, alignedCount };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const inputPath = process.argv.slice(2).find((a) => !a.startsWith("--"));
  if (!inputPath) {
    console.error("Usage: node scripts/align-subtitles.mjs <resolved-storyboard.json>");
    process.exit(1);
  }
  alignStoryboardSubtitles(inputPath).catch((err) => {
    console.error(`[ERROR] ${err.message}`);
    process.exit(1);
  });
}
