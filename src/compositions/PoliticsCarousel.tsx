import React from "react";
import { AbsoluteFill, Img, staticFile, useCurrentFrame } from "remotion";
import {
  CarouselDeck,
  CarouselNumberedItem,
  FONT_FAMILY,
  HEADLINE_FONT,
} from "../types";

const YELLOW = "#FACC15";
const AMBER = "#F59E0B";
const CORAL = "#FB7185";
const SKY = "#38BDF8";

function formatKrDate(dateStr?: string): string {
  const m = String(dateStr || "").match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (!m) return "오늘의 브리핑";
  return `${Number(m[2])}월 ${Number(m[3])}일 브리핑`;
}

function renderAccentHeadline(text: string, accentWord?: string, accentColor = CORAL) {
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

/** Renders Tripgoing/Dossive-style readable prose with **bold highlighted** segments */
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

/** Atmospheric softly-blurred related press photo backdrop so text pops with 100% clarity */
const AtmosphericPhotoBackdrop: React.FC<{ imagePath?: string; blurPx?: number; brightness?: number }> = ({
  imagePath,
  blurPx = 10,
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
          "linear-gradient(180deg, rgba(8,10,15,0.62) 0%, rgba(10,12,18,0.45) 45%, rgba(8,10,15,0.88) 100%)",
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
        color: "rgba(255,255,255,0.68)",
        letterSpacing: "-0.02em",
      }}
    >
      {rightLabel}
    </div>
  </div>
);

const NumberedList: React.FC<{ items: CarouselNumberedItem[]; compact?: boolean }> = ({
  items,
  compact = false,
}) => (
  <div style={{ display: "flex", flexDirection: "column", gap: compact ? 16 : 22, width: "100%" }}>
    {(items || []).slice(0, 3).map((item, idx) => (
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
            width: compact ? 38 : 42,
            height: compact ? 38 : 42,
            borderRadius: "50%",
            backgroundColor: YELLOW,
            color: "#0A0A0A",
            fontFamily: HEADLINE_FONT,
            fontSize: compact ? 21 : 23,
            fontWeight: 700,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
            marginTop: 4,
          }}
        >
          {idx + 1}
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 3, flex: 1 }}>
          <div
            style={{
              fontFamily: FONT_FAMILY,
              fontSize: compact ? 22 : 24,
              fontWeight: 500,
              color: "rgba(255,255,255,0.76)",
              lineHeight: 1.35,
              letterSpacing: "-0.02em",
              wordBreak: "keep-all",
            }}
          >
            {item.context}
          </div>
          <div
            style={{
              fontFamily: FONT_FAMILY,
              fontSize: compact ? 28 : 31,
              fontWeight: 800,
              color: "#FFFFFF",
              lineHeight: 1.3,
              letterSpacing: "-0.03em",
              wordBreak: "keep-all",
            }}
          >
            {renderAccentHeadline(item.headline, item.accentWord, idx === 2 ? CORAL : YELLOW)}
          </div>
        </div>
      </div>
    ))}
  </div>
);

const BottomBridgeFooter: React.FC<{ bridgeText: string; brandName: string }> = ({
  bridgeText,
  brandName,
}) => (
  <div
    style={{
      width: "100%",
      padding: "0 58px",
      display: "flex",
      flexDirection: "column",
      gap: 16,
    }}
  >
    <div
      style={{
        textAlign: "center",
        fontFamily: FONT_FAMILY,
        fontSize: 28,
        fontWeight: 800,
        color: AMBER,
        letterSpacing: "-0.025em",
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
        paddingTop: 14,
      }}
    >
      <span style={{ fontSize: 20, fontWeight: 700, color: "rgba(255,255,255,0.52)", letterSpacing: "0.06em" }}>
        {brandName}
      </span>
      <span style={{ fontSize: 22, fontWeight: 700, color: "rgba(255,255,255,0.82)" }}>
        이어서 보기 ›
      </span>
    </div>
  </div>
);

/**
 * Original 5-Slide 4:5 (1080x1350) Political Magazine Carousel for "8AM 데일리뉴스".
 * Combines uncropped 16:9 landscape press photo frames (zero left/right face cropping!),
 * softly blurred contextual photo backdrops, ho.ongs_-style numbered circles & bridge lines,
 * and dossive_mag-style 01/02/03 editorial typography & Q. prompts.
 */
export const PoliticsCarousel: React.FC<CarouselDeck> = (deck) => {
  const frame = useCurrentFrame();
  const slideIdx = Math.max(0, Math.min(4, frame));
  const brandName = deck.brandName || "8AM 데일리뉴스";
  const brandSubtitle = deck.brandSubtitle || "매일 아침 8시 · 정치·시사 핵심 정리";
  const krDate = formatKrDate(deck.date);

  // SLIDE 1 (frame 0): Cover with UNCROPPED 16:9 Hero Photo Card + Blurred Atmospheric Backdrop
  if (slideIdx === 0) {
    return (
      <AbsoluteFill style={{ fontFamily: FONT_FAMILY, overflow: "hidden" }}>
        <AtmosphericPhotoBackdrop imagePath={deck.coverImagePath} blurPx={14} brightness={0.22} />
        <AbsoluteFill
          style={{
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            padding: "52px 0 54px",
          }}
        >
          <TopBrandHeader brandName={brandName} rightLabel={krDate} />

          {/* Uncropped 16:9 Press Photo Frame (964x486 -> left/right people NEVER cut off!) */}
          <div style={{ padding: "0 58px", display: "flex", flexDirection: "column", gap: 24 }}>
            {deck.coverImagePath ? (
              <div
                style={{
                  position: "relative",
                  width: 964,
                  height: 486,
                  borderRadius: 18,
                  overflow: "hidden",
                  border: "1.5px solid rgba(255,255,255,0.22)",
                  boxShadow: "0 20px 48px rgba(0,0,0,0.65)",
                  backgroundColor: "#14171F",
                }}
              >
                <Img
                  src={staticFile(deck.coverImagePath)}
                  style={{
                    width: "100%",
                    height: "100%",
                    objectFit: "cover",
                    objectPosition: "50% 30%",
                  }}
                />
                {deck.coverCredit ? (
                  <div
                    style={{
                      position: "absolute",
                      bottom: 14,
                      right: 16,
                      backgroundColor: "rgba(0,0,0,0.68)",
                      color: "rgba(255,255,255,0.88)",
                      fontSize: 18,
                      fontWeight: 500,
                      padding: "5px 12px",
                      borderRadius: 6,
                    }}
                  >
                    {deck.coverCredit}
                  </div>
                ) : null}
              </div>
            ) : null}

            {/* Punchy Cover Typography + Tripgoing-style Explanatory Lead Paragraph */}
            <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 14 }}>
              <div
                style={{
                  backgroundColor: YELLOW,
                  color: "#0A0A0A",
                  fontSize: 24,
                  fontWeight: 800,
                  padding: "6px 16px",
                  borderRadius: 6,
                  letterSpacing: "-0.02em",
                }}
              >
                {deck.coverTag}
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                <div
                  style={{
                    fontFamily: HEADLINE_FONT,
                    fontSize: 60,
                    fontWeight: 700,
                    color: "#FFFFFF",
                    lineHeight: 1.18,
                    letterSpacing: "-0.04em",
                    wordBreak: "keep-all",
                  }}
                >
                  {deck.coverLine1}
                </div>
                <div
                  style={{
                    fontFamily: HEADLINE_FONT,
                    fontSize: 62,
                    fontWeight: 700,
                    color: YELLOW,
                    lineHeight: 1.18,
                    letterSpacing: "-0.04em",
                    wordBreak: "keep-all",
                  }}
                >
                  {deck.coverLine2Yellow}
                </div>
              </div>
              {deck.coverLead ? (
                <div
                  style={{
                    marginTop: 6,
                    fontFamily: FONT_FAMILY,
                    fontSize: 26,
                    fontWeight: 400,
                    color: "rgba(255,255,255,0.88)",
                    lineHeight: 1.56,
                    letterSpacing: "-0.02em",
                    wordBreak: "keep-all",
                  }}
                >
                  {renderRichProse(deck.coverLead, "#FFFFFF")}
                </div>
              ) : null}
            </div>
          </div>

          <BottomBridgeFooter
            bridgeText={deck.coverTeaser || "무슨 일인지 30초 만에 핵심만 정리했어요"}
            brandName={brandName}
          />
        </AbsoluteFill>
      </AbsoluteFill>
    );
  }

  // SLIDE 2 (frame 1): "01" Background + Uncropped Photo + Yellow Circle 1-2-3 (ho.ongs_ x dossive_mag)
  if (slideIdx === 1) {
    const photo = deck.storyImagePath || deck.coverImagePath;
    return (
      <AbsoluteFill style={{ fontFamily: FONT_FAMILY, overflow: "hidden" }}>
        <AtmosphericPhotoBackdrop imagePath={deck.coverImagePath} blurPx={8} brightness={0.18} />
        <AbsoluteFill
          style={{
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            padding: "52px 0 50px",
          }}
        >
          <TopBrandHeader brandName={brandName} rightLabel="01 / 핵심 경위" />

          <div style={{ padding: "0 58px", display: "flex", flexDirection: "column", gap: 20 }}>
            <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 10 }}>
              <div
                style={{
                  backgroundColor: YELLOW,
                  color: "#0A0A0A",
                  fontSize: 22,
                  fontWeight: 800,
                  padding: "5px 15px",
                  borderRadius: 6,
                }}
              >
                {deck.slide2Badge || "처음 보는 사람용 쉽게 정리"}
              </div>
              <div style={{ display: "flex", alignItems: "baseline", gap: 16 }}>
                <span
                  style={{
                    fontFamily: HEADLINE_FONT,
                    fontSize: 58,
                    fontWeight: 700,
                    color: YELLOW,
                    lineHeight: 1,
                  }}
                >
                  01
                </span>
                <span
                  style={{
                    fontFamily: HEADLINE_FONT,
                    fontSize: 44,
                    fontWeight: 700,
                    color: "#FFFFFF",
                    letterSpacing: "-0.035em",
                    wordBreak: "keep-all",
                  }}
                >
                  {deck.slide2Title}
                </span>
              </div>
            </div>

            {deck.slide2Summary ? (
              <div
                style={{
                  fontFamily: FONT_FAMILY,
                  fontSize: 26,
                  fontWeight: 400,
                  color: "rgba(255,255,255,0.92)",
                  lineHeight: 1.58,
                  letterSpacing: "-0.02em",
                  wordBreak: "keep-all",
                }}
              >
                {renderRichProse(deck.slide2Summary, YELLOW)}
              </div>
            ) : null}

            {photo ? (
              <div
                style={{
                  position: "relative",
                  width: 964,
                  height: deck.slide2Summary ? 290 : 360,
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
                    objectPosition: "50% 28%",
                  }}
                />
                {deck.storyCredit ? (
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
                    {deck.storyCredit}
                  </div>
                ) : null}
              </div>
            ) : null}

            <NumberedList items={deck.slide2Items || []} compact />
          </div>

          <BottomBridgeFooter
            bridgeText={deck.slide2Bridge || "근데 양쪽 입장이 완전히 갈리는데.."}
            brandName={brandName}
          />
        </AbsoluteFill>
      </AbsoluteFill>
    );
  }

  // SLIDE 3 (frame 2): "02" Debate & Q. Question + Pro/Con Glass Cards (dossive_mag style!)
  if (slideIdx === 2) {
    return (
      <AbsoluteFill style={{ fontFamily: FONT_FAMILY, overflow: "hidden" }}>
        <AtmosphericPhotoBackdrop
          imagePath={deck.storyImagePath || deck.coverImagePath}
          blurPx={10}
          brightness={0.18}
        />
        <AbsoluteFill
          style={{
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            padding: "52px 0 50px",
          }}
        >
          <TopBrandHeader brandName={brandName} rightLabel="02 / 핵심 쟁점" />

          <div style={{ padding: "0 58px", display: "flex", flexDirection: "column", gap: 22 }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div style={{ display: "flex", alignItems: "baseline", gap: 16 }}>
                <span
                  style={{
                    fontFamily: HEADLINE_FONT,
                    fontSize: 58,
                    fontWeight: 700,
                    color: YELLOW,
                    lineHeight: 1,
                  }}
                >
                  02
                </span>
                <span
                  style={{
                    fontFamily: HEADLINE_FONT,
                    fontSize: 44,
                    fontWeight: 700,
                    color: "#FFFFFF",
                    letterSpacing: "-0.035em",
                    wordBreak: "keep-all",
                  }}
                >
                  {deck.slide3Title}
                </span>
              </div>
              <div
                style={{
                  fontFamily: FONT_FAMILY,
                  fontSize: 27,
                  fontWeight: 700,
                  color: YELLOW,
                  letterSpacing: "-0.02em",
                  wordBreak: "keep-all",
                }}
              >
                Q. {deck.slide3Question}
              </div>
            </div>

            {deck.slide3Summary ? (
              <div
                style={{
                  fontFamily: FONT_FAMILY,
                  fontSize: 25,
                  fontWeight: 400,
                  color: "rgba(255,255,255,0.92)",
                  lineHeight: 1.56,
                  letterSpacing: "-0.02em",
                  wordBreak: "keep-all",
                }}
              >
                {renderRichProse(deck.slide3Summary, "#FFFFFF")}
              </div>
            ) : null}

            {/* Pro / Push Card */}
            <div
              style={{
                backgroundColor: "rgba(15, 23, 42, 0.8)",
                border: "1px solid rgba(56, 189, 248, 0.35)",
                borderLeft: `7px solid ${SKY}`,
                borderRadius: 14,
                padding: "22px 28px",
                display: "flex",
                flexDirection: "column",
                gap: 12,
              }}
            >
              <div style={{ fontSize: 27, fontWeight: 800, color: SKY, letterSpacing: "-0.02em" }}>
                {deck.slide3Pro?.title || "찬성 · 추진 측 입장"}
              </div>
              {(deck.slide3Pro?.bullets || []).slice(0, 2).map((b, i) => (
                <div
                  key={i}
                  style={{
                    fontSize: 25,
                    fontWeight: 400,
                    color: "rgba(255,255,255,0.94)",
                    lineHeight: 1.5,
                    letterSpacing: "-0.02em",
                    wordBreak: "keep-all",
                  }}
                >
                  • {renderRichProse(b, "#FFFFFF")}
                </div>
              ))}
            </div>

            {/* Con / Concern Card */}
            <div
              style={{
                backgroundColor: "rgba(15, 23, 42, 0.8)",
                border: "1px solid rgba(251, 113, 133, 0.35)",
                borderLeft: `7px solid ${CORAL}`,
                borderRadius: 14,
                padding: "22px 28px",
                display: "flex",
                flexDirection: "column",
                gap: 12,
              }}
            >
              <div style={{ fontSize: 27, fontWeight: 800, color: CORAL, letterSpacing: "-0.02em" }}>
                {deck.slide3Con?.title || "반대 · 우려 측 입장"}
              </div>
              {(deck.slide3Con?.bullets || []).slice(0, 2).map((b, i) => (
                <div
                  key={i}
                  style={{
                    fontSize: 25,
                    fontWeight: 400,
                    color: "rgba(255,255,255,0.94)",
                    lineHeight: 1.5,
                    letterSpacing: "-0.02em",
                    wordBreak: "keep-all",
                  }}
                >
                  • {renderRichProse(b, "#FFFFFF")}
                </div>
              ))}
            </div>
          </div>

          <BottomBridgeFooter
            bridgeText={deck.slide3Bridge || "그래서 앞으로 우리 생활엔 어떤 영향이 있냐면.."}
            brandName={brandName}
          />
        </AbsoluteFill>
      </AbsoluteFill>
    );
  }

  // SLIDE 4 (frame 3): "03" Impact & What's Next + Dual Photo Strip + Numbered 1-2-3
  if (slideIdx === 3) {
    const hasTwoPhotos = Boolean(deck.coverImagePath && deck.storyImagePath && deck.coverImagePath !== deck.storyImagePath);
    return (
      <AbsoluteFill style={{ fontFamily: FONT_FAMILY, overflow: "hidden" }}>
        <AtmosphericPhotoBackdrop imagePath={deck.coverImagePath} blurPx={9} brightness={0.18} />
        <AbsoluteFill
          style={{
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            padding: "52px 0 50px",
          }}
        >
          <TopBrandHeader brandName={brandName} rightLabel="03 / 향후 파장" />

          <div style={{ padding: "0 58px", display: "flex", flexDirection: "column", gap: 20 }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div style={{ display: "flex", alignItems: "baseline", gap: 16 }}>
                <span
                  style={{
                    fontFamily: HEADLINE_FONT,
                    fontSize: 58,
                    fontWeight: 700,
                    color: YELLOW,
                    lineHeight: 1,
                  }}
                >
                  03
                </span>
                <span
                  style={{
                    fontFamily: HEADLINE_FONT,
                    fontSize: 44,
                    fontWeight: 700,
                    color: "#FFFFFF",
                    letterSpacing: "-0.035em",
                    wordBreak: "keep-all",
                  }}
                >
                  {deck.slide4Title}
                </span>
              </div>
              <div
                style={{
                  fontFamily: FONT_FAMILY,
                  fontSize: 27,
                  fontWeight: 700,
                  color: YELLOW,
                  letterSpacing: "-0.02em",
                  wordBreak: "keep-all",
                }}
              >
                Q. {deck.slide4Question}
              </div>
            </div>

            {deck.slide4Summary ? (
              <div
                style={{
                  fontFamily: FONT_FAMILY,
                  fontSize: 25,
                  fontWeight: 400,
                  color: "rgba(255,255,255,0.92)",
                  lineHeight: 1.56,
                  letterSpacing: "-0.02em",
                  wordBreak: "keep-all",
                }}
              >
                {renderRichProse(deck.slide4Summary, YELLOW)}
              </div>
            ) : null}

            {hasTwoPhotos ? (
              <div style={{ display: "flex", gap: 16, width: 964, height: deck.slide4Summary ? 215 : 270 }}>
                <div style={{ flex: 1, borderRadius: 12, overflow: "hidden", border: "1px solid rgba(255,255,255,0.2)" }}>
                  <Img
                    src={staticFile(deck.coverImagePath!)}
                    style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "50% 30%" }}
                  />
                </div>
                <div style={{ flex: 1, borderRadius: 12, overflow: "hidden", border: "1px solid rgba(255,255,255,0.2)" }}>
                  <Img
                    src={staticFile(deck.storyImagePath!)}
                    style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "50% 25%" }}
                  />
                </div>
              </div>
            ) : null}

            <NumberedList items={deck.slide4Items || []} compact />

            <div
              style={{
                fontSize: 21,
                fontWeight: 500,
                color: "rgba(255,255,255,0.56)",
                marginTop: 2,
              }}
            >
              교차 검증 출처 · {(deck.sources || []).join(" · ")}
            </div>
          </div>

          <BottomBridgeFooter
            bridgeText="여러분은 이번 사안 어떻게 보시나요? 댓글로 의견 남겨주세요"
            brandName={brandName}
          />
        </AbsoluteFill>
      </AbsoluteFill>
    );
  }

  // SLIDE 5 (frame 4): Brand Closing Card ("8AM 데일리뉴스")
  return (
    <AbsoluteFill style={{ fontFamily: FONT_FAMILY, overflow: "hidden" }}>
      <AtmosphericPhotoBackdrop imagePath={deck.coverImagePath} blurPx={14} brightness={0.2} />
      <AbsoluteFill
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 32,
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
              fontSize: 30,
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
            width: 560,
            height: 90,
            borderRadius: 16,
            backgroundColor: YELLOW,
            color: "#0A0A0A",
            fontFamily: FONT_FAMILY,
            fontSize: 34,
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
            color: "rgba(255,255,255,0.74)",
            letterSpacing: "-0.02em",
          }}
        >
          📌 저장해 두면 대화·토론할 때 바로 꺼내볼 수 있어요
        </div>
        <div style={{ fontSize: 21, fontWeight: 500, color: "rgba(255,255,255,0.48)" }}>
          교차검증 · {(deck.sources || []).join(" · ")}
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
