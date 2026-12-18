import React from "react";
import { spring, useCurrentFrame, useVideoConfig } from "remotion";
import { FONT_FAMILY, SubtitleChunk } from "../types";

interface SubtitleBoxProps {
  chunks: SubtitleChunk[];
  sceneDurationFrames: number;
  accentColor?: string;
  variant: "ai-tech" | "politics" | "daily-life";
}

// Crisp Korean broadcast subtitle stroke (KBS/MBC/성장효과 style — clean, never cartoonish)
const BROADCAST_OUTLINE =
  "-2px -2px 0 rgba(0,0,0,0.95), 2px -2px 0 rgba(0,0,0,0.95), -2px 2px 0 rgba(0,0,0,0.95), 2px 2px 0 rgba(0,0,0,0.95), 0 4px 12px rgba(0,0,0,0.85)";

function renderHighlightedText(
  text: string,
  highlight: string | undefined,
  highlightColor: string
) {
  if (!highlight || !text.includes(highlight)) {
    return text;
  }
  const parts = text.split(highlight);
  return (
    <>
      {parts.map((part, idx) => (
        <React.Fragment key={idx}>
          {part}
          {idx < parts.length - 1 && (
            <span
              style={{
                color: highlightColor,
                fontWeight: 900,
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
  const pop = spring({
    frame: localFrame,
    fps,
    config: { damping: 18, stiffness: 320, mass: 0.4 },
  });

  const translateY = (1 - pop) * 7;
  const highlightColor =
    accentColor ||
    (variant === "daily-life" ? "#FFB703" : variant === "politics" ? "#FACC15" : "#FFE033");

  return (
    <div
      style={{
        width: "100%",
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
        padding: "0 44px",
        transform: `translateY(${translateY}px)`,
      }}
    >
      <div
        style={{
          fontFamily: FONT_FAMILY,
          fontSize: 58,
          fontWeight: 800,
          lineHeight: 1.32,
          letterSpacing: "-0.03em",
          color: "#FFFFFF",
          textAlign: "center",
          textShadow: BROADCAST_OUTLINE,
          maxWidth: 960,
          wordBreak: "keep-all",
        }}
      >
        {renderHighlightedText(activeChunk.text, activeChunk.highlight, highlightColor)}
      </div>
    </div>
  );
};
