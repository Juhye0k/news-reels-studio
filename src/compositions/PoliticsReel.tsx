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

const POLITICS_LABELS: Record<string, string> = {
  hook: "오늘의 1분 뉴스",
  fact: "핵심 배경",
  case: "구체적 경위",
  pro: "찬성 · 추진 측",
  con: "반대 · 우려 측",
  outlook: "향후 파장",
  cta: "오늘의 1분 뉴스",
};

function formatMinimalDateLine(dateStr?: string): string {
  const m = String(dateStr || "").match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (!m) return "오늘의 1분 정치 뉴스";
  return `${Number(m[2])}월 ${Number(m[3])}일 · 오늘의 1분 정치 뉴스`;
}

function splitHeadline(sb: ReelStoryboard): [string, string] {
  if (sb.headlineTop && sb.headlineBottom) {
    return [sb.headlineTop, sb.headlineBottom];
  }
  const words = (sb.headline || "오늘의 1분 정치 뉴스").trim().split(/\s+/);
  if (words.length <= 2) return [sb.headline, "핵심 1분 정리"];
  const mid = Math.ceil(words.length / 2);
  return [words.slice(0, mid).join(" "), words.slice(mid).join(" ")];
}

const PoliticsSceneView: React.FC<{
  scene: ReelScene;
  sceneIndex: number;
  sceneDurationFrames: number;
  storyboard: ReelStoryboard;
}> = ({ scene, sceneIndex, sceneDurationFrames, storyboard }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const isAnchor = scene.layout === "anchor";
  const [headLine1, headLine2] = splitHeadline(storyboard);
  const dateLine = formatMinimalDateLine(storyboard.date);
  const roleLabel = POLITICS_LABELS[scene.role] || "핵심 쟁점";

  const isFirstScene = sceneIndex === 0;
  // Never start frame 0 with black fade-in (YouTube/Instagram auto-thumbnail grabs frame 0!)
  const fade = isFirstScene
    ? 1
    : interpolate(frame, [0, 6], [0, 1], { extrapolateRight: "clamp" });
  // Center-safe thumbnail cover overlay visible on frame 0~10 (0.0~0.33s), dissolves smoothly into playback
  const coverOpacity = isFirstScene
    ? interpolate(frame, [0, 10, 15], [1, 1, 0], { extrapolateRight: "clamp" })
    : 0;
  const topHeadlineOpacity = isFirstScene
    ? interpolate(frame, [10, 15], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })
    : 1;
  const kenBurns = interpolate(frame, [0, Math.max(1, sceneDurationFrames)], [1.0, 1.06], {
    extrapolateRight: "clamp",
  });
  const ctaPop = spring({ frame, fps, config: { damping: 16, stiffness: 200 } });

  const anchorImage = storyboard.anchorImagePath || "anchor/anchor-chic-lavender.jpg";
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

      {/* TOP BAND: Minimal Broadcast Date Line + Bold 2-Line Headline (inside IG 3:4 safe zone y>=240) */}
      <div
        style={{
          position: "absolute",
          top: 255,
          left: 44,
          right: 44,
          zIndex: 6,
          opacity: topHeadlineOpacity,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 14,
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
              backgroundColor: "#EF4444",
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
              color: "#FACC15",
              wordBreak: "keep-all",
            }}
          >
            {headLine2}
          </div>
        </div>
      </div>

      {/* MIDDLE BAND: 16:9-friendly Press Photo / Editorial Card (1080x640 -> left/right people NEVER cropped!) */}
      {!isAnchor && scene.role !== "cta" ? (
        <div
          style={{
            position: "absolute",
            top: 540,
            left: 0,
            right: 0,
            height: 640,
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
                  objectPosition: "50% 25%",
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
              variant="politics"
              tagBg="#18181B"
              tagLabel={roleLabel}
            />
          )}

          {/* FRAME 0 THUMBNAIL COVER OVERLAY (100% inside 1:1 & 3:4 grid safe zones, dissolves after 0.35s) */}
          {coverOpacity > 0.01 ? (
            <div
              style={{
                position: "absolute",
                inset: 0,
                zIndex: 10,
                opacity: coverOpacity,
                background:
                  scene.imagePath || scene.videoPath
                    ? "linear-gradient(180deg, rgba(0,0,0,0.18) 0%, rgba(0,0,0,0.52) 45%, rgba(0,0,0,0.88) 100%)"
                    : "linear-gradient(180deg, #12151C 0%, #0A0B0F 100%)",
                display: "flex",
                flexDirection: "column",
                justifyContent: scene.imagePath || scene.videoPath ? "flex-end" : "center",
                alignItems: "center",
                padding: "48px 52px 58px",
                textAlign: "center",
                gap: 20,
              }}
            >
              <div
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 10,
                  backgroundColor: "#DC2626",
                  color: "#FFFFFF",
                  fontSize: 26,
                  fontWeight: 800,
                  padding: "8px 20px",
                  borderRadius: 6,
                  letterSpacing: "-0.02em",
                }}
              >
                <span>{dateLine}</span>
              </div>
              <div style={{ textAlign: "center" }}>
                <div
                  style={{
                    fontFamily: HEADLINE_FONT,
                    fontSize: 70,
                    fontWeight: 700,
                    lineHeight: 1.24,
                    letterSpacing: "-0.04em",
                    color: "#FFFFFF",
                    textShadow: "0 4px 18px rgba(0,0,0,0.92)",
                    wordBreak: "keep-all",
                  }}
                >
                  {headLine1}
                </div>
                <div
                  style={{
                    fontFamily: HEADLINE_FONT,
                    fontSize: 72,
                    fontWeight: 700,
                    lineHeight: 1.24,
                    letterSpacing: "-0.04em",
                    color: "#FACC15",
                    textShadow: "0 4px 18px rgba(0,0,0,0.92)",
                    wordBreak: "keep-all",
                  }}
                >
                  {headLine2}
                </div>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* MODE 3: Minimal Matte-Black Like Closing Screen */}
      {!isAnchor && scene.role === "cta" ? (
        <div
          style={{
            position: "absolute",
            top: 505,
            left: 0,
            right: 0,
            height: 740,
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
            <span style={{ color: "#FACC15" }}>좋아요</span> 눌러주세요
          </div>
        </div>
      ) : null}

      {/* LOWER BAND: Crisp Pretendard Broadcast Subtitles + Cross-Verified Source Line */}
      <div
        style={{
          position: "absolute",
          bottom: 295,
          left: 24,
          right: 24,
          zIndex: 7,
          opacity: 1 - coverOpacity,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 20,
        }}
      >
        <SubtitleBox
          chunks={scene.subtitles}
          sceneDurationFrames={sceneDurationFrames}
          accentColor="#FACC15"
          variant="politics"
        />
        <div
          style={{
            fontSize: 22,
            fontWeight: 500,
            color: "rgba(255, 255, 255, 0.56)",
            letterSpacing: "-0.02em",
          }}
        >
          오늘의 1분 뉴스 · 교차검증 {storyboard.sources.join(" · ")}
        </div>
      </div>
    </AbsoluteFill>
  );
};

export const PoliticsReel: React.FC<ReelStoryboard> = (storyboard) => {
  let startFrame = 0;

  return (
    <AbsoluteFill style={{ backgroundColor: "#0A0A0A" }}>
      {storyboard.scenes.map((scene, index) => {
        const duration = getSceneDurationFrames(scene);
        const from = startFrame;
        startFrame += duration;
        return (
          <Sequence key={scene.id} from={from} durationInFrames={duration}>
            <PoliticsSceneView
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
