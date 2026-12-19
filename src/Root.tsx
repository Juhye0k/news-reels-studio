import React from "react";
import { Composition } from "remotion";
import "./fonts";
import { AiTechReel } from "./compositions/AiTechReel";
import { PoliticsReel } from "./compositions/PoliticsReel";
import { DailyLifeReel } from "./compositions/DailyLifeReel";
import { PoliticsCarousel } from "./compositions/PoliticsCarousel";
import { ArchitectureDiagram } from "./compositions/ArchitectureDiagram";
import sampleAiTech from "../data/storyboards/sample-ai-tech.json";
import samplePolitics from "../data/storyboards/sample-politics.json";
import sampleDailyLife from "../data/storyboards/sample-daily-life.json";
import sampleCarousel from "../data/storyboards/sample-carousel.json";
import {
  CAROUSEL_HEIGHT,
  CAROUSEL_WIDTH,
  CarouselDeck,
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
      <Composition
        id="PoliticsCarousel"
        component={PoliticsCarousel}
        width={CAROUSEL_WIDTH}
        height={CAROUSEL_HEIGHT}
        fps={FPS}
        durationInFrames={6}
        defaultProps={sampleCarousel as CarouselDeck}
        calculateMetadata={({ props }: { props: CarouselDeck }) => ({
          durationInFrames: Math.max(3, (props.stories?.length || 4) + 2),
        })}
      />
      <Composition
        id="ArchitectureDiagram"
        component={ArchitectureDiagram}
        width={1600}
        height={980}
        fps={FPS}
        durationInFrames={1}
      />
    </>
  );
};
