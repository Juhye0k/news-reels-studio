import React from "react";
import { interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { FONT_FAMILY, SubtitleChunk } from "../types";
import { color, reel } from "../design/tokens";

interface SubtitleBoxProps {
  chunks: SubtitleChunk[];
  sceneDurationFrames: number;
  accentColor?: string;
  variant: "ai-tech" | "politics" | "daily-life";
}

// Clean, low-profile Korean broadcast subtitle stroke (sharp at 40px without heavy bulk)
const BROADCAST_OUTLINE =
  "-1.5px -1.5px 0 rgba(0,0,0,0.95), 1.5px -1.5px 0 rgba(0,0,0,0.95), -1.5px 1.5px 0 rgba(0,0,0,0.95), 1.5px 1.5px 0 rgba(0,0,0,0.95), 0 3px 10px rgba(0,0,0,0.85)";

/**
 * Split longer clause text (>17 chars) into two balanced lines at the nearest space
 * to the midpoint so subtitles stay compact (max 2 lines) without dangling 1-word orphans.
 */
function splitBalancedTwoLines(text: string): string[] {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (clean.length <= 17) return [clean];

  const words = clean.split(" ");
  if (words.length <= 1) return [clean];

  let bestSplit = 1;
  let bestDiff = Number.POSITIVE_INFINITY;
  for (let i = 1; i < words.length; i++) {
    const line1 = words.slice(0, i).join(" ");
    const line2 = words.slice(i).join(" ");
    const diff = Math.abs(line1.length - line2.length);
    if (diff < bestDiff) {
      bestDiff = diff;
      bestSplit = i;
    }
  }
  return [words.slice(0, bestSplit).join(" "), words.slice(bestSplit).join(" ")];
}

function renderHighlightedLine(
  line: string,
  highlight: string | undefined,
  highlightColor: string
) {
  if (!highlight || !line.includes(highlight)) {
    return line;
  }
  const parts = line.split(highlight);
  return (
    <>
      {parts.map((part, idx) => (
        <React.Fragment key={idx}>
          {part}
          {idx < parts.length - 1 && (
            <span
              style={{
                backgroundColor: color.white,
                color: color.ink,
                fontWeight: 800,
                padding: "0 10px",
                borderRadius: 0,
              }}
            >
              {highlight}
            </span>
          )}
        </React.Fragment>
      ))}
    </>
  );
}

export const SubtitleBox: React.FC<SubtitleBoxProps> = ({
  chunks,
  sceneDurationFrames,
  accentColor,
  variant,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  if (!chunks || chunks.length === 0) return null;

  const hasExactTiming = chunks.every(
    (c) => typeof c.startSec === "number" && typeof c.endSec === "number"
  );

  let activeIndex = chunks.length - 1;
  let chunkStartFrame = 0;

  if (hasExactTiming) {
    const currentSec = frame / fps;
    const foundIdx = chunks.findIndex(
      (c, i) =>
        currentSec >= (c.startSec ?? 0) &&
        (currentSec < (c.endSec ?? Number.POSITIVE_INFINITY) || i === chunks.length - 1)
    );
    if (foundIdx !== -1) {
      activeIndex = foundIdx;
      chunkStartFrame = Math.max(0, Math.round((chunks[foundIdx].startSec ?? 0) * fps));
    } else if (currentSec < (chunks[0].startSec ?? 0)) {
      activeIndex = 0;
      chunkStartFrame = 0;
    }
  } else {
    const weights = chunks.map((c) => Math.max(4, c.text.replace(/\s+/g, "").length));
    const totalWeight = weights.reduce((a, b) => a + b, 0);

    let cursor = 0;
    for (let i = 0; i < chunks.length; i++) {
      const chunkFrames = Math.round((weights[i] / totalWeight) * sceneDurationFrames);
      const end = i === chunks.length - 1 ? sceneDurationFrames : cursor + chunkFrames;
      if (frame >= cursor && frame < end) {
        activeIndex = i;
        chunkStartFrame = cursor;
        break;
      }
      cursor = end;
    }
  }

  const activeChunk = chunks[activeIndex];
  const localFrame = Math.max(0, frame - chunkStartFrame);
  // Calm 4-frame settle instead of bouncy vertical jump
  const opacity = interpolate(localFrame, [0, 4], [0.85, 1], { extrapolateRight: "clamp" });
  const translateY = interpolate(localFrame, [0, 4], [2, 0], { extrapolateRight: "clamp" });

  const highlightColor = color.white;

  const lines = splitBalancedTwoLines(activeChunk.text);

  return (
    <div
      style={{
        width: "100%",
        display: "flex",
        justifyContent: "flex-start",
        alignItems: "center",
        padding: `0 ${reel.marginX}px`,
        opacity,
        transform: `translateY(${translateY}px)`,
      }}
    >
      <div
        style={{
          fontFamily: FONT_FAMILY,
          fontSize: reel.subtitleSize,
          fontWeight: 800,
          lineHeight: 1.3,
          letterSpacing: "-0.025em",
          color: color.paper,
          backgroundColor: color.subtitleBg,
          padding: "10px 18px",
          textAlign: "left",
          textShadow: "none",
          maxWidth: 952,
          wordBreak: "keep-all",
        }}
      >
        {lines.map((line, idx) => (
          <div key={idx}>{renderHighlightedLine(line, activeChunk.highlight, highlightColor)}</div>
        ))}
      </div>
    </div>
  );
};
