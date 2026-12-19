import React from "react";
import { AbsoluteFill, Img, staticFile, useCurrentFrame } from "remotion";
import {
  CarouselDeck,
  CarouselStoryPoint,
  CarouselStorySlide,
  FONT_FAMILY,
  HEADLINE_FONT,
} from "../types";

const YELLOW = "#FACC15";
const AMBER = "#F59E0B";
const CORAL = "#FB7185";
const SKY = "#38BDF8";

const KR_WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

function formatFullKrDate(dateStr?: string): string {
  const m = String(dateStr || "").match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (!m) return "오늘의 데일리 브리핑";
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo - 1, d));
  const wd = KR_WEEKDAYS[dt.getUTCDay()];
  return `${y}년 ${mo}월 ${d}일 (${wd})`;
}

function formatShortKrDate(dateStr?: string): string {
  const m = String(dateStr || "").match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (!m) return "오늘";
  return `${Number(m[2])}월 ${Number(m[3])}일`;
}

function renderAccentHeadline(text: string, accentWord?: string, accentColor = YELLOW) {
  if (!accentWord || !text.includes(accentWord)) return text;
  const parts = text.split(accentWord);
  return (
    <>
      {parts.map((part, i) => (
        <React.Fragment key={i}>
          {part}
          {i < parts.length - 1 && <span style={{ color: accentColor }}>{accentWord}</span>}
        </React.Fragment>
      ))}
    </>
  );
}

function renderRichProse(text?: string, accentColor = "#FFFFFF") {
  if (!text) return null;
  const segments = String(text).split(/(\*\*[^*]+\*\*)/g);
  return (
    <>
      {segments.map((seg, i) => {
        if (seg.startsWith("**") && seg.endsWith("**") && seg.length > 4) {
          return (
            <strong key={i} style={{ color: accentColor, fontWeight: 800 }}>
              {seg.slice(2, -2)}
            </strong>
          );
        }
        return <React.Fragment key={i}>{seg}</React.Fragment>;
      })}
    </>
  );
}

const AtmosphericPhotoBackdrop: React.FC<{ imagePath?: string; blurPx?: number; brightness?: number }> = ({
  imagePath,
  blurPx = 12,
  brightness = 0.2,
}) => (
  <AbsoluteFill style={{ backgroundColor: "#0B0D12", overflow: "hidden" }}>
    {imagePath ? (
      <Img
        src={staticFile(imagePath)}
        style={{
          width: "100%",
          height: "100%",
          objectFit: "cover",
          transform: "scale(1.12)",
          filter: `blur(${blurPx}px) brightness(${brightness}) saturate(0.85)`,
        }}
      />
    ) : null}
    <AbsoluteFill
      style={{
        background:
          "linear-gradient(180deg, rgba(8,10,15,0.68) 0%, rgba(10,12,18,0.52) 45%, rgba(8,10,15,0.9) 100%)",
      }}
    />
  </AbsoluteFill>
);

const TopBrandHeader: React.FC<{ brandName: string; rightLabel: string }> = ({
  brandName,
  rightLabel,
}) => (
  <div
    style={{
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      width: "100%",
      padding: "0 58px",
    }}
  >
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 10,
        fontFamily: HEADLINE_FONT,
        fontSize: 28,
        fontWeight: 700,
        color: "#FFFFFF",
        letterSpacing: "-0.03em",
      }}
    >
      <span
        style={{
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: YELLOW,
          color: "#0A0A0A",
          fontSize: 22,
          fontWeight: 800,
          padding: "4px 10px",
          borderRadius: 6,
        }}
      >
        8AM
      </span>
      <span>{brandName.replace(/^8AM\s*/i, "")}</span>
    </div>
    <div
      style={{
        fontFamily: FONT_FAMILY,
        fontSize: 22,
        fontWeight: 600,
        color: "rgba(255,255,255,0.72)",
        letterSpacing: "-0.02em",
      }}
    >
      {rightLabel}
    </div>
  </div>
);

const StoryPointList: React.FC<{ points: CarouselStoryPoint[] }> = ({ points }) => (
  <div style={{ display: "flex", flexDirection: "column", gap: 18, width: "100%" }}>
    {(points || []).slice(0, 3).map((item, idx) => (
      <div
        key={idx}
        style={{
          display: "flex",
          alignItems: "flex-start",
          gap: 16,
        }}
      >
        <div
          style={{
            width: 38,
            height: 38,
            borderRadius: "50%",
            backgroundColor: YELLOW,
            color: "#0A0A0A",
            fontFamily: HEADLINE_FONT,
            fontSize: 21,
            fontWeight: 700,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
            marginTop: 2,
          }}
        >
          {idx + 1}
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 4, flex: 1 }}>
          <div
            style={{
              fontFamily: FONT_FAMILY,
              fontSize: 29,
              fontWeight: 800,
              color: "#FFFFFF",
              lineHeight: 1.26,
              letterSpacing: "-0.03em",
              wordBreak: "keep-all",
            }}
          >
            {renderAccentHeadline(item.headline, item.accentWord, idx === 2 ? CORAL : YELLOW)}
          </div>
          <div
            style={{
              fontFamily: FONT_FAMILY,
              fontSize: 23,
              fontWeight: 400,
              color: "rgba(255,255,255,0.86)",
              lineHeight: 1.5,
              letterSpacing: "-0.02em",
              wordBreak: "keep-all",
            }}
          >
            {renderRichProse(item.detail, "#FFFFFF")}
          </div>
        </div>
      </div>
    ))}
  </div>
);

const BottomBridgeFooter: React.FC<{ bridgeText: string; brandName: string; rightCta?: string }> = ({
  bridgeText,
  brandName,
  rightCta = "이어서 보기 ›",
}) => (
  <div
    style={{
      width: "100%",
      padding: "0 58px",
      display: "flex",
      flexDirection: "column",
      gap: 14,
    }}
  >
    <div
      style={{
        textAlign: "center",
        fontFamily: FONT_FAMILY,
        fontSize: 25,
        fontWeight: 800,
        color: AMBER,
        letterSpacing: "-0.025em",
        wordBreak: "keep-all",
      }}
    >
      {bridgeText}
    </div>
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        borderTop: "1px solid rgba(255,255,255,0.16)",
        paddingTop: 12,
      }}
    >
      <span style={{ fontSize: 19, fontWeight: 700, color: "rgba(255,255,255,0.52)", letterSpacing: "0.06em" }}>
        {brandName}
      </span>
      <span style={{ fontSize: 21, fontWeight: 700, color: "rgba(255,255,255,0.84)" }}>
        {rightCta}
      </span>
    </div>
  </div>
);

/**
 * 8AM 데일리뉴스 — 4:5 (1080x1350) Daily Multi-News Digest Carousel.
 * - Slide 1: Date Briefing Cover + Today's Top N Headlines TOC
 * - Slides 2 ~ N+1: 1 Slide = 1 Distinct Key News Story of the Day (Uncropped 16:9 CC Photo + 3 Expanded Points)
 * - Final Slide: Brand Follow/Save Outro
 */
export const PoliticsCarousel: React.FC<CarouselDeck> = (deck) => {
  const frame = useCurrentFrame();
  const stories: CarouselStorySlide[] = Array.isArray(deck.stories) ? deck.stories : [];
  const totalStories = stories.length || 4;
  const maxSlideIdx = totalStories + 1;
  const slideIdx = Math.max(0, Math.min(maxSlideIdx, frame));

  const brandName = deck.brandName || "8AM 데일리뉴스";
  const brandSubtitle = deck.brandSubtitle || "매일 아침 8시 · 오늘 꼭 알아야 할 핵심 뉴스";
  const fullKrDate = formatFullKrDate(deck.date);
  const shortKrDate = formatShortKrDate(deck.date);
  const coverPhoto = deck.coverImagePath || stories[0]?.imagePath;

  // SLIDE 1 (frame 0): Daily Briefing Date Cover + 4-Story Headline TOC
  if (slideIdx === 0) {
    return (
      <AbsoluteFill style={{ fontFamily: FONT_FAMILY, overflow: "hidden" }}>
        <AtmosphericPhotoBackdrop imagePath={coverPhoto} blurPx={14} brightness={0.22} />
        <AbsoluteFill
          style={{
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            padding: "46px 0 44px",
          }}
        >
          <TopBrandHeader brandName={brandName} rightLabel="DAILY BRIEFING" />

          <div style={{ padding: "0 58px", display: "flex", flexDirection: "column", gap: 22 }}>
            {/* Date Masthead */}
            <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 12 }}>
              <div
                style={{
                  backgroundColor: YELLOW,
                  color: "#0A0A0A",
                  fontSize: 25,
                  fontWeight: 800,
                  padding: "7px 18px",
                  borderRadius: 7,
                  letterSpacing: "-0.02em",
                }}
              >
                {fullKrDate}
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                <div
                  style={{
                    fontFamily: HEADLINE_FONT,
                    fontSize: 64,
                    fontWeight: 700,
                    color: "#FFFFFF",
                    lineHeight: 1.16,
                    letterSpacing: "-0.04em",
                    wordBreak: "keep-all",
                  }}
                >
                  {deck.coverHeadline || "오늘의 핵심 뉴스"}
                </div>
                <div
                  style={{
                    fontFamily: HEADLINE_FONT,
                    fontSize: 64,
                    fontWeight: 700,
                    color: YELLOW,
                    lineHeight: 1.16,
                    letterSpacing: "-0.04em",
                    wordBreak: "keep-all",
                  }}
                >
                  {deck.coverSubline || `${totalStories}가지 한눈에 정리`}
                </div>
              </div>
            </div>

            {/* Featured Photo (Top-weighted framing so faces/buildings are never clipped) */}
            {coverPhoto ? (
              <div
                style={{
                  position: "relative",
                  width: 964,
                  height: 340,
                  borderRadius: 16,
                  overflow: "hidden",
                  border: "1.5px solid rgba(255,255,255,0.2)",
                  boxShadow: "0 18px 42px rgba(0,0,0,0.6)",
                  backgroundColor: "#14171F",
                }}
              >
                <Img
                  src={staticFile(coverPhoto)}
                  style={{
                    width: "100%",
                    height: "100%",
                    objectFit: "cover",
                    objectPosition: "50% 16%",
                  }}
                />
                {deck.coverCredit || stories[0]?.imageCredit ? (
                  <div
                    style={{
                      position: "absolute",
                      bottom: 10,
                      right: 12,
                      backgroundColor: "rgba(0,0,0,0.68)",
                      color: "rgba(255,255,255,0.85)",
                      fontSize: 17,
                      padding: "4px 10px",
                      borderRadius: 5,
                    }}
                  >
                    {deck.coverCredit || stories[0]?.imageCredit}
                  </div>
                ) : null}
              </div>
            ) : null}

            {/* Today's Top Stories TOC Preview Card */}
            <div
              style={{
                backgroundColor: "rgba(15, 20, 32, 0.82)",
                border: "1px solid rgba(255,255,255,0.16)",
                borderRadius: 16,
                padding: "22px 26px",
                display: "flex",
                flexDirection: "column",
                gap: 15,
              }}
            >
              {stories.map((st, idx) => (
                <div
                  key={idx}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 14,
                    borderBottom:
                      idx < stories.length - 1 ? "1px solid rgba(255,255,255,0.1)" : "none",
                    paddingBottom: idx < stories.length - 1 ? 13 : 0,
                  }}
                >
                  <span
                    style={{
                      fontFamily: HEADLINE_FONT,
                      fontSize: 28,
                      fontWeight: 700,
                      color: YELLOW,
                      width: 44,
                      flexShrink: 0,
                    }}
                  >
                    {String(idx + 1).padStart(2, "0")}
                  </span>
                  <span
                    style={{
                      fontSize: 19,
                      fontWeight: 700,
                      color: SKY,
                      backgroundColor: "rgba(56, 189, 248, 0.14)",
                      border: "1px solid rgba(56, 189, 248, 0.3)",
                      padding: "3px 10px",
                      borderRadius: 5,
                      flexShrink: 0,
                    }}
                  >
                    {st.tag}
                  </span>
                  <span
                    style={{
                      fontSize: 26,
                      fontWeight: 700,
                      color: "#FFFFFF",
                      letterSpacing: "-0.025em",
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      flex: 1,
                    }}
                  >
                    {st.title}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <BottomBridgeFooter
            bridgeText={`넘겨서 ${shortKrDate} 핵심 뉴스 ${totalStories}가지를 바로 확인해 보세요`}
            brandName={brandName}
          />
        </AbsoluteFill>
      </AbsoluteFill>
    );
  }

  // SLIDES 2 ~ N+1: 1 Slide = 1 Key News Story of the Day
  if (slideIdx >= 1 && slideIdx <= totalStories) {
    const storyIdx = slideIdx - 1;
    const story = stories[storyIdx] || stories[0];
    const nextStory = stories[storyIdx + 1];
    const storyNum = String(storyIdx + 1).padStart(2, "0");
    const totalNum = String(totalStories).padStart(2, "0");
    const photo = story?.imagePath || coverPhoto;

    return (
      <AbsoluteFill style={{ fontFamily: FONT_FAMILY, overflow: "hidden" }}>
        <AtmosphericPhotoBackdrop imagePath={photo} blurPx={10} brightness={0.18} />
        <AbsoluteFill
          style={{
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            padding: "46px 0 42px",
          }}
        >
          <TopBrandHeader brandName={brandName} rightLabel={`${shortKrDate} · ${storyNum} / ${totalNum}`} />

          <div style={{ padding: "0 58px", display: "flex", flexDirection: "column", gap: 18 }}>
            {/* Story Header */}
            <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 8 }}>
              <div
                style={{
                  backgroundColor: YELLOW,
                  color: "#0A0A0A",
                  fontSize: 21,
                  fontWeight: 800,
                  padding: "5px 14px",
                  borderRadius: 6,
                }}
              >
                {story.tag}
              </div>
              <div style={{ display: "flex", alignItems: "baseline", gap: 14 }}>
                <span
                  style={{
                    fontFamily: HEADLINE_FONT,
                    fontSize: 56,
                    fontWeight: 700,
                    color: YELLOW,
                    lineHeight: 1,
                  }}
                >
                  {storyNum}
                </span>
                <span
                  style={{
                    fontFamily: HEADLINE_FONT,
                    fontSize: 42,
                    fontWeight: 700,
                    color: "#FFFFFF",
                    letterSpacing: "-0.035em",
                    wordBreak: "keep-all",
                    lineHeight: 1.18,
                  }}
                >
                  {story.title}
                </span>
              </div>
              {story.subtitle ? (
                <div
                  style={{
                    fontFamily: FONT_FAMILY,
                    fontSize: 24,
                    fontWeight: 600,
                    color: "rgba(250, 204, 21, 0.92)",
                    letterSpacing: "-0.02em",
                    wordBreak: "keep-all",
                  }}
                >
                  {story.subtitle}
                </div>
              ) : null}
            </div>

            {/* Story Photo (Top-weighted framing so heads/landmarks are never clipped) */}
            {photo ? (
              <div
                style={{
                  position: "relative",
                  width: 964,
                  height: story.note ? 285 : 315,
                  borderRadius: 14,
                  overflow: "hidden",
                  border: "1px solid rgba(255,255,255,0.2)",
                  backgroundColor: "#14171F",
                }}
              >
                <Img
                  src={staticFile(photo)}
                  style={{
                    width: "100%",
                    height: "100%",
                    objectFit: "cover",
                    objectPosition: "50% 16%",
                  }}
                />
                {story.imageCredit ? (
                  <div
                    style={{
                      position: "absolute",
                      bottom: 10,
                      right: 12,
                      backgroundColor: "rgba(0,0,0,0.68)",
                      color: "rgba(255,255,255,0.85)",
                      fontSize: 17,
                      padding: "4px 10px",
                      borderRadius: 5,
                    }}
                  >
                    {story.imageCredit}
                  </div>
                ) : null}
              </div>
            ) : null}

            {/* 3 Expanded Points (Zero Redundancy, Human Korean) */}
            <StoryPointList points={story.points || []} />

            {/* Optional 1-line background note + Sources */}
            <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 2 }}>
              {story.note ? (
                <div
                  style={{
                    borderTop: "1px solid rgba(255,255,255,0.14)",
                    paddingTop: 10,
                    fontSize: 20,
                    fontWeight: 500,
                    color: "rgba(255,255,255,0.74)",
                    lineHeight: 1.42,
                    wordBreak: "keep-all",
                  }}
                >
                  {story.note.startsWith("※") ? story.note : `※ ${story.note}`}
                </div>
              ) : null}
              <div style={{ fontSize: 19, fontWeight: 500, color: "rgba(255,255,255,0.52)" }}>
                출처 · {Array.from(new Set((story.sources || []).map((s) => s.trim()).filter(Boolean))).join(" · ")}
              </div>
            </div>
          </div>

          <BottomBridgeFooter
            bridgeText={
              nextStory
                ? `다음 뉴스 👉 ${String(storyIdx + 2).padStart(2, "0")}. ${nextStory.title}`
                : `${shortKrDate} 핵심 뉴스 ${totalStories}가지 정리 끝! 저장해 두고 꺼내보세요`
            }
            brandName={brandName}
            rightCta={nextStory ? "다음 뉴스 ›" : "마무리 ›"}
          />
        </AbsoluteFill>
      </AbsoluteFill>
    );
  }

  // FINAL SLIDE: Brand Closing Card ("8AM 데일리뉴스")
  const allSources = Array.from(new Set(stories.flatMap((s) => s.sources || []))).slice(0, 4);

  return (
    <AbsoluteFill style={{ fontFamily: FONT_FAMILY, overflow: "hidden" }}>
      <AtmosphericPhotoBackdrop imagePath={coverPhoto} blurPx={14} brightness={0.2} />
      <AbsoluteFill
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 30,
          padding: "0 72px",
          textAlign: "center",
        }}
      >
        <div
          style={{
            width: 214,
            height: 214,
            borderRadius: "50%",
            backgroundColor: "#0D0D0D",
            border: "5px solid #FFFFFF",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            boxShadow: "0 16px 40px rgba(0,0,0,0.6)",
          }}
        >
          <div
            style={{
              fontFamily: HEADLINE_FONT,
              fontSize: 64,
              fontWeight: 700,
              color: "#FFFFFF",
              letterSpacing: "-0.04em",
              lineHeight: 1,
              display: "flex",
              alignItems: "baseline",
            }}
          >
            <span>8AM</span>
            <span style={{ color: YELLOW }}>.</span>
          </div>
          <div
            style={{
              fontFamily: FONT_FAMILY,
              fontSize: 18,
              fontWeight: 700,
              color: "rgba(255,255,255,0.78)",
              letterSpacing: "0.18em",
              marginTop: 8,
            }}
          >
            DAILY NEWS
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div
            style={{
              fontFamily: HEADLINE_FONT,
              fontSize: 66,
              fontWeight: 700,
              color: "#FFFFFF",
              letterSpacing: "-0.03em",
            }}
          >
            {brandName}
          </div>
          <div
            style={{
              fontSize: 29,
              fontWeight: 500,
              color: "rgba(255,255,255,0.82)",
              letterSpacing: "-0.02em",
            }}
          >
            {brandSubtitle}
          </div>
        </div>

        <div
          style={{
            marginTop: 8,
            width: 580,
            height: 90,
            borderRadius: 16,
            backgroundColor: YELLOW,
            color: "#0A0A0A",
            fontFamily: FONT_FAMILY,
            fontSize: 33,
            fontWeight: 800,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            letterSpacing: "-0.02em",
            boxShadow: "0 10px 28px rgba(250, 204, 21, 0.28)",
          }}
        >
          팔로우하고 매일 아침 8시 받아보기
        </div>

        <div
          style={{
            fontSize: 25,
            fontWeight: 500,
            color: "rgba(255,255,255,0.76)",
            letterSpacing: "-0.02em",
          }}
        >
          📌 저장해 두면 출근길에 오늘 뉴스 한 번에 복습할 수 있어요
        </div>
        {allSources.length > 0 ? (
          <div style={{ fontSize: 21, fontWeight: 500, color: "rgba(255,255,255,0.48)" }}>
            교차검증 · {allSources.join(" · ")}
          </div>
        ) : null}
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
