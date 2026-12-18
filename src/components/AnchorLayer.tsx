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

interface AnchorLayerProps {
  imagePath: string;
  videoPath?: string;
  objectPosition?: string;
}

export const AnchorLayer: React.FC<AnchorLayerProps> = ({
  imagePath,
  videoPath,
  objectPosition = "62% 18%",
}) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();

  // Subtle lifelike camera breathing motion when using static anchor image
  const scale = interpolate(frame, [0, Math.max(1, durationInFrames)], [1.0, 1.035], {
    extrapolateRight: "clamp",
  });
  const translateY = Math.sin(frame / 28) * 3;

  return (
    <AbsoluteFill style={{ overflow: "hidden", backgroundColor: "#dce6f2" }}>
      {videoPath ? (
        <OffthreadVideo
          src={staticFile(videoPath)}
          muted
          style={{
            width: "100%",
            height: "100%",
            objectFit: "cover",
            objectPosition,
          }}
        />
      ) : (
        <Img
          src={staticFile(imagePath)}
          style={{
            width: "100%",
            height: "100%",
            objectFit: "cover",
            objectPosition,
            transform: `scale(${scale}) translateY(${translateY}px)`,
          }}
        />
      )}

      {/* Subtle top scrim for progress bar & header readability */}
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          height: 290,
          background:
            "linear-gradient(180deg, rgba(15, 23, 42, 0.62) 0%, rgba(15, 23, 42, 0.25) 55%, rgba(15, 23, 42, 0) 100%)",
          pointerEvents: "none",
        }}
      />

      {/* Subtle bottom scrim so subtitles remain razor-sharp above Reels UI */}
      <div
        style={{
          position: "absolute",
          bottom: 0,
          left: 0,
          right: 0,
          height: 620,
          background:
            "linear-gradient(0deg, rgba(10, 16, 30, 0.84) 0%, rgba(10, 16, 30, 0.45) 58%, rgba(10, 16, 30, 0) 100%)",
          pointerEvents: "none",
        }}
      />
    </AbsoluteFill>
  );
};
