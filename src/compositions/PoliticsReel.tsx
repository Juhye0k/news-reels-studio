import React from "react";
import {
  AbsoluteFill, Audio, Img, OffthreadVideo, Sequence,
  interpolate, spring, staticFile, useCurrentFrame, useVideoConfig,
} from "remotion";
import { AnchorLayer } from "../components/AnchorLayer";
import { EditorialCard } from "../components/EditorialCard";
import { SubtitleBox } from "../components/SubtitleBox";
import { color, reel } from "../design/tokens";
import {
  FONT_FAMILY, HEADLINE_FONT, ReelScene, ReelStoryboard,
  getSceneDurationFrames, getTotalDurationFrames,
} from "../types";

// 8AM 디자인 하네스 v2 (트립고잉 레퍼런스) — docs/DESIGN_HARNESS.md
const ROLE_LABELS: Record<string, string> = {
  hook: "오늘의 핵심", fact: "핵심 배경", case: "구체적 경위",
  pro: "찬성 · 추진 측", con: "반대 · 우려 측",
  outlook: "내 돈·일상 영향", cta: "내일 결정",
};

function formatDateLine(dateStr?: string): string {
  const m = String(dateStr || "").match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (!m) return "";
  const weekday = "일월화수목금토"[new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).getUTCDay()];
  return `${+m[2]}.${+m[3]} ${weekday}`;
}

function splitHeadline(sb: ReelStoryboard): [string, string] {
  if (sb.headlineTop && sb.headlineBottom) return [sb.headlineTop, sb.headlineBottom];
  const words = (sb.headline || "오늘의 핵심 뉴스").trim().split(/\s+/);
  if (words.length <= 2) return [sb.headline, "핵심만 정리"];
  const mid = Math.ceil(words.length / 2);
  return [words.slice(0, mid).join(" "), words.slice(mid).join(" ")];
}

const chipStyle: React.CSSProperties = {
  display: "inline-block", backgroundColor: color.signal, color: color.white,
  fontSize: reel.chipSize, fontWeight: 800, padding: "6px 16px",
  borderRadius: 0, letterSpacing: "-0.02em",
};

const LogoSignature: React.FC = () => (
  <span style={{ fontSize: 36, fontWeight: 800, letterSpacing: "-0.03em", color: color.white }}>
    <span style={{ backgroundColor: color.white, color: color.ink, borderRadius: 8, padding: "2px 10px", marginRight: 4 }}>8am</span>
    newsletter
  </span>
);

const FooterRow: React.FC<{ category: string }> = ({ category }) => (
  <div style={{ display: "flex", alignItems: "center", gap: 18, padding: "0 180px",
    fontSize: 26, fontWeight: 600, color: color.muted }}>
    <span>Korea</span>
    <span style={{ flex: 1, borderTop: "3px dotted rgba(255,255,255,0.55)" }} />
    <span style={{ fontWeight: 900, border: "3px solid #FFFFFF", borderRadius: "50%",
      width: 58, height: 58, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 20 }}>8AM</span>
    <span style={{ flex: 1, borderTop: "3px dotted rgba(255,255,255,0.55)" }} />
    <span>{category}</span>
  </div>
);

const SceneView: React.FC<{
  scene: ReelScene; sceneIndex: number; sceneDurationFrames: number;
  storyboard: ReelStoryboard; progressStart: number; progressEnd: number;
}> = ({ scene, sceneIndex, sceneDurationFrames, storyboard, progressStart, progressEnd }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const isAnchor = scene.layout === "anchor";
  const isCta = scene.role === "cta";
  const [headLine1, headLine2] = splitHeadline(storyboard);
  const roleLabel = ROLE_LABELS[scene.role] || "핵심 쟁점";
  const hasMedia = Boolean(scene.imagePath || scene.videoPath);
  const fade = sceneIndex === 0 ? 1
    : interpolate(frame, [0, 6], [0, 1], { extrapolateRight: "clamp" });
  const kenBurns = interpolate(frame, [0, Math.max(1, sceneDurationFrames)], [1, 1.14],
    { extrapolateRight: "clamp" });
  const progress = interpolate(frame, [0, Math.max(1, sceneDurationFrames)],
    [progressStart, progressEnd], { extrapolateRight: "clamp" });
  const ctaPop = spring({ frame, fps, config: { damping: 16, stiffness: 200 } });
  const anchorImage = storyboard.anchorImagePath || "anchor/anchor-chic-lavender.jpg";
  const anchorVideo = scene.anchorVideoPath || (isAnchor ? storyboard.anchorVideoPath : undefined);

  return (
    <AbsoluteFill style={{ fontFamily: FONT_FAMILY, backgroundColor: color.ink, overflow: "hidden" }}>
      {scene.audioPath ? <Audio src={staticFile(scene.audioPath)} /> : null}

      {isAnchor ? (
        <AnchorLayer imagePath={anchorImage} videoPath={anchorVideo} objectPosition="50% 16%" />
      ) : !isCta && scene.videoPath ? (
        <OffthreadVideo src={staticFile(scene.videoPath)} muted style={{
          position: "absolute", inset: 0, width: "100%", height: "100%",
          objectFit: "cover", opacity: fade }} />
      ) : !isCta && scene.imagePath ? (
        <Img src={staticFile(scene.imagePath)} style={{
          position: "absolute", inset: 0, width: "100%", height: "100%",
          objectFit: "cover", objectPosition: "50% 22%",
          transform: `scale(${kenBurns})`, opacity: fade }} />
      ) : null}

      {!isCta ? (
        <div style={{ position: "absolute", bottom: 620, left: reel.marginX,
          right: reel.safeRight, zIndex: 6 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 16, marginBottom: 22 }}>
            <LogoSignature />
            {sceneIndex === 0 ? <span style={chipStyle}>속보</span> : null}
          </div>
          {sceneIndex === 0 ? (
            <div style={{ fontFamily: HEADLINE_FONT, fontSize: reel.headlineSize,
              fontWeight: 700, lineHeight: reel.headlineLineHeight, letterSpacing: "-0.04em",
              color: color.white, wordBreak: "keep-all" }}>
              {headLine1}<br />{headLine2}
            </div>
          ) : (
            <div style={{ fontFamily: HEADLINE_FONT, fontSize: 64,
              fontWeight: 700, lineHeight: 1.2, letterSpacing: "-0.04em",
              color: color.white, wordBreak: "keep-all" }}>
              {scene.visualTitle || roleLabel}
            </div>
          )}
          <div style={{ marginTop: 30, marginLeft: -reel.marginX, marginRight: -(reel.safeRight - reel.marginX) }}>
            <FooterRow category={roleLabel} />
          </div>
        </div>
      ) : (
        <div style={{ position: "absolute", bottom: 620, left: reel.marginX, right: reel.marginX,
          zIndex: 6, opacity: fade, transform: `scale(${0.97 + ctaPop * 0.03})` }}>
          <div style={{ marginBottom: 22 }}><LogoSignature /></div>
          <div style={{ fontFamily: HEADLINE_FONT, fontSize: 84, fontWeight: 700,
            lineHeight: 1.2, letterSpacing: "-0.04em", color: color.white, wordBreak: "keep-all" }}>
            {storyboard.outroQuestion || scene.visualTitle || "여러분은 어느 쪽인가요?"}
          </div>
          <div style={{ marginTop: 40, backgroundColor: color.white, color: color.ink,
            padding: "32px 36px", fontSize: 40, fontWeight: 800,
            lineHeight: 1.45, letterSpacing: "-0.025em", wordBreak: "keep-all" }}>
            {storyboard.nextDecision || "내일 아침 8시, 다음 결정 결과부터 알려줄게요."}
            <div style={{ marginTop: 12 }}>놓치기 싫다면 팔로우 ☑️</div>
          </div>
        </div>
      )}

      {scene.mediaCredit && !isCta ? (
        <span style={{ position: "absolute", top: 64, right: 28, zIndex: 6,
          background: "transparent", color: "rgba(255,255,255,0.9)",
          fontSize: 20, fontWeight: 500, padding: "5px 12px", borderRadius: 6 }}>
          {scene.mediaCredit}
        </span>
      ) : null}

      <div style={{ position: "absolute", bottom: reel.safeBottom - 40, left: 0,
        right: reel.safeRight - 40, zIndex: 7, display: "flex",
        flexDirection: "column", alignItems: "flex-start", gap: 22 }}>
        <SubtitleBox chunks={scene.subtitles} sceneDurationFrames={sceneDurationFrames}
          accentColor={color.white} variant="politics" />
        <div style={{ marginLeft: reel.marginX, fontSize: 24, fontWeight: 600, color: color.muted }}>
          📸 {storyboard.sources.join(" · ")}
        </div>
      </div>
    </AbsoluteFill>
  );
};

export const PoliticsReel: React.FC<ReelStoryboard> = (storyboard) => {
  const totalFrames = Math.max(1, getTotalDurationFrames(storyboard));
  let startFrame = 0;
  return (
    <AbsoluteFill style={{ backgroundColor: color.ink }}>
      {storyboard.scenes.map((scene, index) => {
        const duration = getSceneDurationFrames(scene);
        const from = startFrame;
        startFrame += duration;
        return (
          <Sequence key={scene.id} from={from} durationInFrames={duration}>
            <SceneView scene={scene} sceneIndex={index} sceneDurationFrames={duration}
              storyboard={storyboard} progressStart={from / totalFrames}
              progressEnd={(from + duration) / totalFrames} />
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
};
