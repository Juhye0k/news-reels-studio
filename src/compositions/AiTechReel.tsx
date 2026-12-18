import React from "react";
import {
  AbsoluteFill,
  Audio,
  Img,
  OffthreadVideo,
  Sequence,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { AnchorLayer } from "../components/AnchorLayer";
import { EditorialCard } from "../components/EditorialCard";
import { SubtitleBox } from "../components/SubtitleBox";
import {
  FONT_FAMILY,
  HEADLINE_FONT,
  ReelScene,
  ReelStoryboard,
  getSceneDurationFrames,
} from "../types";

const ROLE_LABELS: Record<string, string> = {
  hook: "오늘의 1분 뉴스",
  case: "핵심 배경",
  feature: "주요 스펙",
  compare: "핵심 변화",
  tip: "업계 영향",
  cta: "오늘의 1분 뉴스",
};

function formatMinimalDateLine(dateStr?: string): string {
  const m = String(dateStr || "").match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (!m) return "오늘의 1분 AI 뉴스";
  return `${Number(m[2])}월 ${Number(m[3])}일 · 오늘의 1분 AI 뉴스`;
}

function splitHeadline(sb: ReelStoryboard): [string, string] {
  if (sb.headlineTop && sb.headlineBottom) {
    return [sb.headlineTop, sb.headlineBottom];
  }
  const words = (sb.headline || "오늘의 1분 AI 뉴스").trim().split(/\s+/);
  if (words.length <= 2) return [sb.headline, "핵심 1분 정리"];
  const mid = Math.ceil(words.length / 2);
  return [words.slice(0, mid).join(" "), words.slice(mid).join(" ")];
}

const AiTechSceneView: React.FC<{
  scene: ReelScene;
  sceneIndex: number;
  sceneDurationFrames: number;
  storyboard: ReelStoryboard;
}> = ({ scene, sceneDurationFrames, storyboard }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const isAnchor = scene.layout === "anchor";
  const [headLine1, headLine2] = splitHeadline(storyboard);
  const dateLine = formatMinimalDateLine(storyboard.date);
  const roleLabel = ROLE_LABELS[scene.role] || "핵심 요약";

  const fade = interpolate(frame, [0, 6], [0, 1], { extrapolateRight: "clamp" });
  const kenBurns = interpolate(frame, [0, Math.max(1, sceneDurationFrames)], [1.0, 1.06], {
    extrapolateRight: "clamp",
  });
  const ctaPop = spring({ frame, fps, config: { damping: 16, stiffness: 200 } });

  const anchorImage = storyboard.anchorImagePath || "anchor/anchor-chic-blue.jpg";
  const anchorVideo = scene.anchorVideoPath || (isAnchor ? storyboard.anchorVideoPath : undefined);

  return (
    <AbsoluteFill
      style={{
        fontFamily: FONT_FAMILY,
        backgroundColor: "#0A0A0A",
        overflow: "hidden",
      }}
    >
      {scene.audioPath ? <Audio src={staticFile(scene.audioPath)} /> : null}

      {isAnchor ? (
        <AnchorLayer imagePath={anchorImage} videoPath={anchorVideo} objectPosition="50% 16%" />
      ) : null}

      {/* TOP BAND: Minimal Broadcast Date Line + Bold 2-Line GmarketSans Headline (KBS/MBC/성장효과 style) */}
      <div
        style={{
          position: "absolute",
          top: 138,
          left: 44,
          right: 44,
          zIndex: 6,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 18,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            fontSize: 25,
            fontWeight: 700,
            color: "#A1A1AA",
            letterSpacing: "-0.02em",
          }}
        >
          <span
            style={{
              width: 9,
              height: 9,
              borderRadius: "50%",
              backgroundColor: "#FFE033",
              display: "inline-block",
            }}
          />
          <span>{dateLine}</span>
        </div>

        <div style={{ textAlign: "center" }}>
          <div
            style={{
              fontFamily: HEADLINE_FONT,
              fontSize: 66,
              fontWeight: 700,
              lineHeight: 1.24,
              letterSpacing: "-0.04em",
              color: "#FFFFFF",
              wordBreak: "keep-all",
            }}
          >
            {headLine1}
          </div>
          <div
            style={{
              fontFamily: HEADLINE_FONT,
              fontSize: 68,
              fontWeight: 700,
              lineHeight: 1.24,
              letterSpacing: "-0.04em",
              color: "#FFE033",
              wordBreak: "keep-all",
            }}
          >
            {headLine2}
          </div>
        </div>
      </div>

      {/* MIDDLE BAND: Edge-to-Edge Full-Bleed Media or Flat Editorial Card (Zero Neon Chrome!) */}
      {!isAnchor && scene.role !== "cta" ? (
        <div
          style={{
            position: "absolute",
            top: 470,
            left: 0,
            right: 0,
            height: 780,
            zIndex: 4,
            opacity: fade,
            overflow: "hidden",
            backgroundColor: "#141416",
          }}
        >
          {scene.videoPath ? (
            <>
              <OffthreadVideo
                src={staticFile(scene.videoPath)}
                muted
                style={{ width: "100%", height: "100%", objectFit: "cover" }}
              />
              {scene.mediaCredit ? (
                <span
                  style={{
                    position: "absolute",
                    top: 18,
                    right: 22,
                    background: "rgba(0, 0, 0, 0.56)",
                    color: "rgba(255, 255, 255, 0.88)",
                    fontSize: 19,
                    fontWeight: 500,
                    padding: "5px 12px",
                    borderRadius: 4,
                  }}
                >
                  {scene.mediaCredit}
                </span>
              ) : null}
            </>
          ) : scene.imagePath ? (
            <>
              <Img
                src={staticFile(scene.imagePath)}
                style={{
                  width: "100%",
                  height: "100%",
                  objectFit: "cover",
                  transform: `scale(${kenBurns})`,
                }}
              />
              {scene.mediaCredit ? (
                <span
                  style={{
                    position: "absolute",
                    top: 18,
                    right: 22,
                    background: "rgba(0, 0, 0, 0.56)",
                    color: "rgba(255, 255, 255, 0.88)",
                    fontSize: 19,
                    fontWeight: 500,
                    padding: "5px 12px",
                    borderRadius: 4,
                  }}
                >
                  {scene.mediaCredit}
                </span>
              ) : null}
            </>
          ) : (
            <EditorialCard
              scene={scene}
              storyboard={storyboard}
              sceneDurationFrames={sceneDurationFrames}
              variant="ai-tech"
              tagBg="#18181B"
              tagLabel={roleLabel}
            />
          )}
        </div>
      ) : null}

      {/* MODE 3: Minimal Matte-Black Like Closing Screen (Zero Neon Pill Card) */}
      {!isAnchor && scene.role === "cta" ? (
        <div
          style={{
            position: "absolute",
            top: 470,
            left: 0,
            right: 0,
            height: 780,
            zIndex: 5,
            opacity: fade,
            transform: `scale(${0.96 + ctaPop * 0.04})`,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: 28,
            textAlign: "center",
          }}
        >
          <div style={{ fontSize: 78, color: "#EF4444", lineHeight: 1 }}>♥</div>
          <div
            style={{
              fontFamily: HEADLINE_FONT,
              fontSize: 54,
              fontWeight: 700,
              color: "#FFFFFF",
              lineHeight: 1.32,
              letterSpacing: "-0.035em",
            }}
          >
            도움이 되셨다면
            <br />
            <span style={{ color: "#FFE033" }}>좋아요</span> 눌러주세요
          </div>
        </div>
      ) : null}

      {/* LOWER BAND: Crisp Pretendard Broadcast Subtitles + Subtle Source Signature */}
      <div
        style={{
          position: "absolute",
          bottom: 295,
          left: 24,
          right: 24,
          zIndex: 7,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 20,
        }}
      >
        <SubtitleBox
          chunks={scene.subtitles}
          sceneDurationFrames={sceneDurationFrames}
          accentColor="#FFE033"
          variant="ai-tech"
        />
        <div
          style={{
            fontSize: 22,
            fontWeight: 500,
            color: "rgba(255, 255, 255, 0.52)",
            letterSpacing: "-0.02em",
          }}
        >
          오늘의 1분 뉴스 · 출처 {storyboard.sources.join(" · ")}
        </div>
      </div>
    </AbsoluteFill>
  );
};

export const AiTechReel: React.FC<ReelStoryboard> = (storyboard) => {
  let startFrame = 0;

  return (
    <AbsoluteFill style={{ backgroundColor: "#0A0A0A" }}>
      {storyboard.scenes.map((scene, index) => {
        const duration = getSceneDurationFrames(scene);
        const from = startFrame;
        startFrame += duration;
        return (
          <Sequence key={scene.id} from={from} durationInFrames={duration}>
            <AiTechSceneView
              scene={scene}
              sceneIndex={index}
              sceneDurationFrames={duration}
              storyboard={storyboard}
            />
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
};
