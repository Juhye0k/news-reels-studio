import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { FONT_FAMILY, HEADLINE_FONT, ReelScene, ReelStoryboard } from "../types";

interface EditorialCardProps {
  scene: ReelScene;
  storyboard: ReelStoryboard;
  sceneDurationFrames: number;
  variant: "ai-tech" | "politics" | "daily-life";
  tagBg: string;
  tagLabel: string;
}

function extractDomainLabel(storyboard: ReelStoryboard): string {
  const firstUrl = storyboard.sourceUrls?.[0];
  if (firstUrl) {
    try {
      return new URL(firstUrl).hostname.replace(/^www\./, "");
    } catch {
      // ignore
    }
  }
  return storyboard.sources?.[0] || "";
}

function renderHighlighterText(
  excerpt: string,
  highlightQuote: string | undefined,
  sweepProgress: number,
  hlColor: string
) {
  if (!highlightQuote || !excerpt.includes(highlightQuote)) {
    return <span>{excerpt}</span>;
  }
  const idx = excerpt.indexOf(highlightQuote);
  const before = excerpt.slice(0, idx);
  const after = excerpt.slice(idx + highlightQuote.length);
  const pct = Math.max(0, Math.min(100, Math.round(sweepProgress * 100)));

  return (
    <>
      <span>{before}</span>
      <span
        style={{
          color: "#111111",
          fontWeight: 800,
          padding: "2px 4px",
          backgroundImage: `linear-gradient(90deg, ${hlColor} 0%, ${hlColor} ${pct}%, transparent ${pct}%)`,
          boxDecorationBreak: "clone",
          WebkitBoxDecorationBreak: "clone",
        }}
      >
        {highlightQuote}
      </span>
      <span>{after}</span>
    </>
  );
}

/**
 * Mode A: Authentic KBS/MBC-style Flat White News Article Clipping + Yellow Highlighter Sweep
 * Zero SaaS chrome, zero English boilerplate labels, zero nested cards.
 */
const ArticleHighlightCard: React.FC<EditorialCardProps> = ({
  scene,
  storyboard,
  sceneDurationFrames,
}) => {
  const frame = useCurrentFrame();
  const zoom = interpolate(frame, [0, Math.max(1, sceneDurationFrames)], [1.0, 1.038], {
    extrapolateRight: "clamp",
  });
  const sweep = interpolate(frame, [10, 40], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const sourceName =
    scene.articleSourceLabel || storyboard.sources?.[0] || "보도 원문";
  const domain = extractDomainLabel(storyboard);
  const excerpt = scene.articleExcerpt || scene.caseDetail || scene.narration;
  const highlightQuote =
    scene.highlightQuote && excerpt.includes(scene.highlightQuote)
      ? scene.highlightQuote
      : excerpt.split(/[.!?]/)[0]?.trim().slice(0, 44);

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        backgroundColor: "#141416",
        fontFamily: FONT_FAMILY,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "44px 48px",
        overflow: "hidden",
      }}
    >
      {/* Flat real newspaper / portal clipping sheet */}
      <div
        style={{
          width: "100%",
          backgroundColor: "#FAF9F5",
          borderRadius: 6,
          padding: "42px 44px 44px",
          boxShadow: "0 18px 44px rgba(0, 0, 0, 0.45)",
          transform: `scale(${zoom})`,
          transformOrigin: "center center",
          display: "flex",
          flexDirection: "column",
          gap: 24,
        }}
      >
        {/* Minimal Korean press masthead */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "baseline",
            paddingBottom: 16,
            borderBottom: "2px solid #18181B",
          }}
        >
          <div style={{ display: "flex", alignItems: "baseline", gap: 14 }}>
            <span style={{ fontSize: 26, fontWeight: 900, color: "#111111", letterSpacing: "-0.03em" }}>
              {sourceName}
            </span>
            <span style={{ fontSize: 20, fontWeight: 500, color: "#71717A" }}>
              {storyboard.date}
            </span>
          </div>
          {domain ? (
            <span style={{ fontSize: 19, fontWeight: 500, color: "#71717A" }}>
              {domain}
            </span>
          ) : null}
        </div>

        {/* Crisp article headline */}
        <div
          style={{
            fontSize: 36,
            fontWeight: 800,
            color: "#111111",
            lineHeight: 1.3,
            letterSpacing: "-0.03em",
            wordBreak: "keep-all",
          }}
        >
          {scene.visualTitle || storyboard.headline}
        </div>

        {/* Authentic body paragraph with natural yellow highlighter sweep */}
        <div
          style={{
            fontSize: 32,
            fontWeight: 500,
            color: "#27272A",
            lineHeight: 1.64,
            letterSpacing: "-0.02em",
            wordBreak: "keep-all",
          }}
        >
          {renderHighlighterText(excerpt, highlightQuote, sweep, "#FFF066")}
        </div>
      </div>
    </div>
  );
};

/**
 * Mode B: Flat Magazine / Broadcast Key-Points Board (Matte Charcoal + 1px Hairline Dividers)
 */
const SpecBoardCard: React.FC<EditorialCardProps> = ({
  scene,
  variant,
  tagLabel,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const accent =
    variant === "daily-life" ? "#FF9F1C" : variant === "politics" ? "#FACC15" : "#FFE033";
  const bullets =
    scene.visualBullets && scene.visualBullets.length > 0
      ? scene.visualBullets.slice(0, 3)
      : (scene.caseDetail || scene.narration)
          .split(/[.!?]\s+/)
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 3);

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        backgroundColor: "#141416",
        fontFamily: FONT_FAMILY,
        padding: "48px 56px",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
      }}
    >
      {/* Top editorial header & bold hero stat */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-end",
          paddingBottom: 24,
          borderBottom: "1px solid rgba(255, 255, 255, 0.16)",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <span
            style={{
              fontSize: 22,
              fontWeight: 700,
              color: "#A1A1AA",
              letterSpacing: "-0.02em",
            }}
          >
            {scene.kicker || tagLabel}
          </span>
          <div
            style={{
              fontFamily: HEADLINE_FONT,
              fontSize: 40,
              fontWeight: 700,
              color: "#FFFFFF",
              lineHeight: 1.24,
              letterSpacing: "-0.035em",
              wordBreak: "keep-all",
            }}
          >
            {scene.visualTitle}
          </div>
        </div>
        {scene.statValue ? (
          <div style={{ textAlign: "right", flexShrink: 0, marginLeft: 20 }}>
            <div
              style={{
                fontFamily: HEADLINE_FONT,
                fontSize: 46,
                fontWeight: 700,
                color: accent,
                lineHeight: 1.05,
                letterSpacing: "-0.03em",
              }}
            >
              {scene.statValue}
            </div>
            {scene.statLabel ? (
              <div style={{ fontSize: 19, fontWeight: 500, color: "#A1A1AA", marginTop: 6 }}>
                {scene.statLabel}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* Clean hairline-separated editorial rows */}
      <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "center" }}>
        {bullets.map((item, idx) => {
          const delay = 6 + idx * 14;
          const pop = spring({
            frame: Math.max(0, frame - delay),
            fps,
            config: { damping: 18, stiffness: 240, mass: 0.55 },
          });
          const opacity = interpolate(frame, [delay, delay + 8], [0, 1], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          });
          return (
            <div
              key={idx}
              style={{
                opacity,
                transform: `translateY(${(1 - pop) * 14}px)`,
                display: "flex",
                alignItems: "baseline",
                gap: 24,
                padding: "28px 0",
                borderBottom:
                  idx < bullets.length - 1 ? "1px solid rgba(255, 255, 255, 0.1)" : "none",
              }}
            >
              <span
                style={{
                  fontFamily: HEADLINE_FONT,
                  fontSize: 30,
                  fontWeight: 700,
                  color: accent,
                  flexShrink: 0,
                  width: 48,
                }}
              >
                0{idx + 1}
              </span>
              <div
                style={{
                  fontSize: 32,
                  fontWeight: 700,
                  color: "#F4F4F5",
                  lineHeight: 1.38,
                  letterSpacing: "-0.025em",
                  wordBreak: "keep-all",
                }}
              >
                {item}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

/**
 * Mode C: Flat Broadcast Before->After / Pro VS Con Comparison Slide
 * Zero SaaS glowing boxes — crisp left accent bar + editorial typography.
 */
const CompareBoardCard: React.FC<EditorialCardProps> = ({
  scene,
  variant,
  tagLabel,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const leftEnter = spring({ frame: Math.max(0, frame - 4), fps, config: { damping: 18, stiffness: 220 } });
  const rightEnter = spring({ frame: Math.max(0, frame - 18), fps, config: { damping: 18, stiffness: 220 } });

  const left = scene.compareLeft || {
    label: variant === "politics" ? "추진 · 찬성 측" : "기존 방식",
    value: scene.visualBullets?.[0] || "기존 제한된 방식",
  };
  const right = scene.compareRight || {
    label: variant === "politics" ? "우려 · 반대 측" : "달라진 점",
    value: scene.visualBullets?.[1] || scene.caseDetail || scene.visualTitle,
  };

  const accent =
    variant === "daily-life" ? "#FF9F1C" : variant === "politics" ? "#F59E0B" : "#FFE033";

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        backgroundColor: "#141416",
        fontFamily: FONT_FAMILY,
        padding: "48px 56px",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
      }}
    >
      <div style={{ paddingBottom: 22, borderBottom: "1px solid rgba(255, 255, 255, 0.16)" }}>
        <div style={{ fontSize: 22, fontWeight: 700, color: "#A1A1AA", marginBottom: 10 }}>
          {scene.kicker || tagLabel}
        </div>
        <div
          style={{
            fontFamily: HEADLINE_FONT,
            fontSize: 40,
            fontWeight: 700,
            color: "#FFFFFF",
            lineHeight: 1.24,
            letterSpacing: "-0.035em",
            wordBreak: "keep-all",
          }}
        >
          {scene.visualTitle}
        </div>
      </div>

      <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "center", gap: 26 }}>
        {/* Row 1: Before / Pro */}
        <div
          style={{
            transform: `translateY(${(1 - leftEnter) * 14}px)`,
            opacity: interpolate(frame, [2, 12], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
            padding: "26px 28px",
            backgroundColor: "#1D1D20",
            borderLeft: "5px solid #71717A",
            borderRadius: 4,
          }}
        >
          <div style={{ fontSize: 22, fontWeight: 700, color: "#A1A1AA", marginBottom: 10 }}>
            {left.label}
          </div>
          <div
            style={{
              fontSize: 32,
              fontWeight: 700,
              color: "#E4E4E7",
              lineHeight: 1.4,
              letterSpacing: "-0.025em",
              wordBreak: "keep-all",
            }}
          >
            {left.value}
          </div>
        </div>

        {/* Minimal editorial divider */}
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <div style={{ flex: 1, height: 1, backgroundColor: "rgba(255,255,255,0.14)" }} />
          <span
            style={{
              fontFamily: HEADLINE_FONT,
              fontSize: 22,
              fontWeight: 700,
              color: accent,
              letterSpacing: "0.04em",
            }}
          >
            {variant === "politics" ? "VS" : "변화"}
          </span>
          <div style={{ flex: 1, height: 1, backgroundColor: "rgba(255,255,255,0.14)" }} />
        </div>

        {/* Row 2: After / Con */}
        <div
          style={{
            transform: `translateY(${(1 - rightEnter) * 14}px)`,
            opacity: interpolate(frame, [16, 26], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
            padding: "26px 28px",
            backgroundColor: "#211F16",
            borderLeft: `5px solid ${accent}`,
            borderRadius: 4,
          }}
        >
          <div style={{ fontSize: 22, fontWeight: 800, color: accent, marginBottom: 10 }}>
            {right.label}
          </div>
          <div
            style={{
              fontSize: 33,
              fontWeight: 800,
              color: "#FFFFFF",
              lineHeight: 1.4,
              letterSpacing: "-0.025em",
              wordBreak: "keep-all",
            }}
          >
            {right.value}
          </div>
        </div>
      </div>
    </div>
  );
};

export const EditorialCard: React.FC<EditorialCardProps> = (props) => {
  const { scene } = props;
  const mode =
    scene.visualMode && scene.visualMode !== "media"
      ? scene.visualMode
      : scene.compareLeft && scene.compareRight
        ? "compare-card"
        : scene.visualBullets && scene.visualBullets.length >= 2
          ? "spec-board"
          : "article-highlight";

  if (mode === "compare-card") {
    return <CompareBoardCard {...props} />;
  }
  if (mode === "spec-board") {
    return <SpecBoardCard {...props} />;
  }
  return <ArticleHighlightCard {...props} />;
};
