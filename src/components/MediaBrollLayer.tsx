import React from "react";
import {
  AbsoluteFill,
  Img,
  OffthreadVideo,
  interpolate,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { FONT_FAMILY } from "../types";

interface MediaBrollLayerProps {
  imagePath?: string;
  videoPath?: string;
  mediaCredit?: string;
  accentColor: string;
  sceneIndex: number;
}

export const MediaBrollLayer: React.FC<MediaBrollLayerProps> = ({
  imagePath,
  videoPath,
  mediaCredit,
  accentColor,
  sceneIndex,
}) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();

  const kenBurnsScale = interpolate(
    frame,
    [0, Math.max(1, durationInFrames)],
    [1.02, 1.11],
    { extrapolateRight: "clamp" }
  );
  const panDir = sceneIndex % 2 === 0 ? 1 : -1;
  const panX = interpolate(
    frame,
    [0, Math.max(1, durationInFrames)],
    [0, 18 * panDir],
    { extrapolateRight: "clamp" }
  );

  const hasMedia = Boolean(videoPath || imagePath);

  return (
    <AbsoluteFill
      style={{
        overflow: "hidden",
        backgroundColor: "#09101f",
        fontFamily: FONT_FAMILY,
      }}
    >
      {videoPath ? (
        <OffthreadVideo
          src={staticFile(videoPath)}
          muted
          style={{
            width: "100%",
            height: "100%",
            objectFit: "cover",
          }}
        />
      ) : imagePath ? (
        <Img
          src={staticFile(imagePath)}
          style={{
            width: "100%",
            height: "100%",
            objectFit: "cover",
            transform: `scale(${kenBurnsScale}) translateX(${panX}px)`,
          }}
        />
      ) : (
        /* Clean broadcast fallback graphic when no B-roll photo/video exists */
        <>
          <div
            style={{
              position: "absolute",
              inset: -120,
              background: `radial-gradient(circle at 50% 35%, ${accentColor}33 0%, #0d162a 55%, #070b14 100%)`,
              transform: `scale(${kenBurnsScale})`,
            }}
          />
          <div
            style={{
              position: "absolute",
              inset: 0,
              backgroundImage:
                "linear-gradient(rgba(148,163,184,0.08) 1px, transparent 1px), linear-gradient(90deg, rgba(148,163,184,0.08) 1px, transparent 1px)",
              backgroundSize: "64px 64px",
            }}
          />
        </>
      )}

      {/* Top gradient scrim for broadcast header */}
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          height: 360,
          background:
            "linear-gradient(180deg, rgba(8, 13, 25, 0.82) 0%, rgba(8, 13, 25, 0.35) 58%, rgba(8, 13, 25, 0) 100%)",
          pointerEvents: "none",
        }}
      />

      {/* Bottom gradient scrim for lower-third case card & subtitles */}
      <div
        style={{
          position: "absolute",
          bottom: 0,
          left: 0,
          right: 0,
          height: 1020,
          background:
            "linear-gradient(0deg, rgba(7, 11, 20, 0.94) 0%, rgba(7, 11, 20, 0.72) 52%, rgba(7, 11, 20, 0) 100%)",
          pointerEvents: "none",
        }}
      />

      {/* Broadcast B-roll credit pill */}
      {hasMedia ? (
        <div
          style={{
            position: "absolute",
            top: 288,
            right: 44,
            zIndex: 4,
            padding: "6px 14px",
            borderRadius: 8,
            background: "rgba(15, 23, 42, 0.72)",
            border: "1px solid rgba(255, 255, 255, 0.22)",
            fontSize: 20,
            fontWeight: 700,
            color: "#E2E8F0",
          }}
        >
          {mediaCredit || "자료화면"}
        </div>
      ) : null}
    </AbsoluteFill>
  );
};
