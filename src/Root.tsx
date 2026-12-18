import React from "react";
import { Composition } from "remotion";
import "./fonts";
import { AiTechReel } from "./compositions/AiTechReel";
import { PoliticsReel } from "./compositions/PoliticsReel";
import { DailyLifeReel } from "./compositions/DailyLifeReel";
import sampleAiTech from "../data/storyboards/sample-ai-tech.json";
import samplePolitics from "../data/storyboards/sample-politics.json";
import sampleDailyLife from "../data/storyboards/sample-daily-life.json";
import {
  FPS,
  HEIGHT,
  ReelStoryboard,
  WIDTH,
  getTotalDurationFrames,
} from "./types";

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="AiTechReel"
        component={AiTechReel}
        width={WIDTH}
        height={HEIGHT}
        fps={FPS}
        defaultProps={sampleAiTech as ReelStoryboard}
        calculateMetadata={({ props }: { props: ReelStoryboard }) => ({
          durationInFrames: getTotalDurationFrames(props),
        })}
      />
      <Composition
        id="PoliticsReel"
        component={PoliticsReel}
        width={WIDTH}
        height={HEIGHT}
        fps={FPS}
        defaultProps={samplePolitics as ReelStoryboard}
        calculateMetadata={({ props }: { props: ReelStoryboard }) => ({
          durationInFrames: getTotalDurationFrames(props),
        })}
      />
      <Composition
        id="DailyLifeReel"
        component={DailyLifeReel}
        width={WIDTH}
        height={HEIGHT}
        fps={FPS}
        defaultProps={sampleDailyLife as ReelStoryboard}
        calculateMetadata={({ props }: { props: ReelStoryboard }) => ({
          durationInFrames: getTotalDurationFrames(props),
        })}
      />
    </>
  );
};
