import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { CarouselDeck, FONT_FAMILY, HEADLINE_FONT } from "../types";
import { BriefingArt } from "./BriefingArt";

// 8AM 디자인 하네스 v2 (트립고잉 레퍼런스) — docs/DESIGN_HARNESS.md
const ink = "#0A0A0A";
const paper = "#FFFFFF";
const red = "#E60012";
const pad = (n: number) => String(n).padStart(2, "0");
const margins: React.CSSProperties = { position: "absolute", left: 60, right: 60 };
const gradient: React.CSSProperties = {
  position: "absolute", inset: 0,
  background: "linear-gradient(180deg, rgba(0,0,0,0) 45%, rgba(0,0,0,0.55) 72%, rgba(0,0,0,0.92) 100%)",
};

function LogoSignature() {
  return (
    <span style={{ fontSize: 36, fontWeight: 800, letterSpacing: -1.2, color: paper }}>
      <span style={{ backgroundColor: paper, color: ink, borderRadius: 8, padding: "2px 10px", marginRight: 4 }}>8am</span>
      newsletter
    </span>
  );
}

function FooterRow({ category }: { category: string }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 18, padding: "0 170px",
      fontSize: 25, fontWeight: 600, color: "rgba(255,255,255,0.85)" }}>
      <span>Korea</span>
      <span style={{ flex: 1, borderTop: "3px dotted rgba(255,255,255,0.55)" }} />
      <span style={{ fontWeight: 900, border: "3px solid #FFFFFF", borderRadius: "50%",
        width: 56, height: 56, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 19 }}>8AM</span>
      <span style={{ flex: 1, borderTop: "3px dotted rgba(255,255,255,0.55)" }} />
      <span>{category}</span>
    </div>
  );
}

export const PoliticsCarousel: React.FC<CarouselDeck> = (deck) => {
  const page = useCurrentFrame();
  const { stories } = deck;
  const story = stories[page - 1];
  const base: React.CSSProperties = {
    fontFamily: FONT_FAMILY, backgroundColor: ink, color: paper,
    wordBreak: "keep-all", letterSpacing: -1, fontWeight: 700,
  };
  const credit = (value?: string) => value?.replace(/^사진[:：]\s*/, "©");

  if (!page) {
    const photo = deck.coverImagePath || stories[0]?.imagePath;
    return (
      <AbsoluteFill style={base}>
        <div style={{ position: "absolute", inset: 0 }}>
          <BriefingArt photo={photo} cover />
        </div>
        <div style={gradient} />
        {(deck.coverCredit || stories[0]?.imageCredit) ? (
          <div style={{ position: "absolute", top: 44, right: 48, fontSize: 22, fontWeight: 600,
            color: "rgba(255,255,255,0.9)" }}>
            {credit(deck.coverCredit || stories[0]?.imageCredit)}
          </div>
        ) : null}
        <div style={{ ...margins, bottom: 64 }}>
          <div style={{ marginBottom: 24 }}><LogoSignature /></div>
          <div style={{ fontFamily: HEADLINE_FONT, fontSize: 86, fontWeight: 700,
            letterSpacing: -3.5, lineHeight: 1.18, textWrap: "balance" }}>
            {deck.coverHeadline || stories[0]?.title || "오늘의 핵심 뉴스"}
          </div>
          {deck.coverSubline ? (
            <div style={{ fontSize: 36, fontWeight: 600, lineHeight: 1.4, marginTop: 22,
              color: "rgba(255,255,255,0.92)" }}>
              {deck.coverSubline}
            </div>
          ) : null}
          <div style={{ marginTop: 38, marginLeft: -60, marginRight: -60 }}>
            <FooterRow category={stories[0]?.tag || "정치·경제"} />
          </div>
        </div>
      </AbsoluteFill>
    );
  }

  if (story) {
    const points = story.points.slice(0, 2);
    return (
      <AbsoluteFill style={base}>
        <div style={{ position: "absolute", inset: 0 }}>
          <BriefingArt photo={story.imagePath} art={story.art} />
        </div>
        <div style={gradient} />
        {story.imageCredit ? (
          <div style={{ position: "absolute", top: 44, right: 48, fontSize: 22, fontWeight: 600,
            color: "rgba(255,255,255,0.9)" }}>{credit(story.imageCredit)}</div>
        ) : null}
        <div style={{ ...margins, bottom: 64 }}>
          <div style={{ fontSize: 52, fontWeight: 900, letterSpacing: -2.2, lineHeight: 1.18 }}>
            | {story.title}
          </div>
          {points.map(({ detail }, i) => (
            <div key={i} style={{ fontSize: 35, lineHeight: 1.5, fontWeight: 500,
              letterSpacing: -1.1, marginTop: 18, color: "rgba(255,255,255,0.95)" }}>
              {detail.split(/(\*\*[^*]+\*\*)/g).map((part, j) =>
                j % 2 ? <strong key={j} style={{ fontWeight: 900 }}>{part.slice(2, -2)}</strong> : part)}
            </div>
          ))}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center",
            marginTop: 34, fontSize: 23, fontWeight: 600, color: "rgba(255,255,255,0.8)" }}>
            <span>📸 {[...new Set(story.sources)].join(" · ")}</span>
            <span>{pad(page)} / {pad(stories.length)}</span>
          </div>
        </div>
      </AbsoluteFill>
    );
  }

  return (
    <AbsoluteFill style={base}>
      <div style={{ ...margins, bottom: 120 }}>
        <div style={{ marginBottom: 28 }}><LogoSignature /></div>
        <div style={{ fontFamily: HEADLINE_FONT, fontSize: 88, fontWeight: 700,
          letterSpacing: -4, lineHeight: 1.18 }}>
          내일 아침 8시,<br />다음 결정 결과부터
        </div>
        <div style={{ fontSize: 37, fontWeight: 600, lineHeight: 1.5, marginTop: 30,
          color: "rgba(255,255,255,0.92)" }}>
          내 돈·일상 바뀌는 뉴스만 30초로 정리해요.<br />
          놓치기 싫다면 팔로우 ☑️
        </div>
        <div style={{ marginTop: 44, marginLeft: -60, marginRight: -60 }}>
          <FooterRow category="정치·경제" />
        </div>
      </div>
      <span style={{ position: "absolute", top: 56, left: 60, backgroundColor: red, color: paper,
        fontSize: 26, fontWeight: 800, padding: "6px 16px" }}>8AM</span>
    </AbsoluteFill>
  );
};
