export type ReelTheme = "ai-tech" | "politics" | "daily-life";

export type SceneLayout = "anchor" | "media";

export type SceneVisualMode =
  | "media"
  | "article-highlight"
  | "spec-board"
  | "compare-card";

export type SceneRole =
  | "hook"
  | "case"
  | "problem"
  | "feature"
  | "compare"
  | "tip"
  | "fact"
  | "pro"
  | "con"
  | "outlook"
  | "cta";

export interface SubtitleChunk {
  text: string;
  highlight?: string;
  startSec?: number;
  endSec?: number;
}

export interface CompareItem {
  label: string;
  value: string;
}

export interface ReelScene {
  id: string;
  layout?: SceneLayout;
  visualMode?: SceneVisualMode;
  role: SceneRole;
  kicker?: string;
  visualTitle: string;
  caseDetail?: string;
  articleExcerpt?: string;
  highlightQuote?: string;
  articleSourceLabel?: string;
  visualBullets?: string[];
  compareLeft?: CompareItem;
  compareRight?: CompareItem;
  statValue?: string;
  statLabel?: string;
  narration: string;
  subtitles: SubtitleChunk[];
  mediaQuery?: string;
  imagePath?: string;
  videoPath?: string;
  mediaCredit?: string;
  anchorVideoPath?: string;
  audioPath?: string;
  durationSec?: number;
}

export type ReelStoryboard = {
  theme: ReelTheme;
  slug: string;
  date: string;
  categoryBadge: string;
  headline: string;
  headlineTop?: string;
  headlineBottom?: string;
  anchorImagePath?: string;
  anchorVideoPath?: string;
  voice?: string;
  voiceRate?: string;
  sources: string[];
  sourceUrls?: string[];
  sourceMedia?: Array<{
    url: string;
    kind: "image" | "video";
    credit?: string;
    alt?: string;
    priority?: number;
    sourcePage?: string;
  }>;
  caption?: string;
  hashtags?: string[];
  reviewNotes?: string[];
  totalDurationSec?: number;
  scenes: ReelScene[];
};

export const FPS = 30;
export const WIDTH = 1080;
export const HEIGHT = 1920;
export const CAROUSEL_WIDTH = 1080;
export const CAROUSEL_HEIGHT = 1350;

export interface CarouselNumberedItem {
  /** Short punchy point title (e.g., "방미 중 5명째 임명 재가") */
  headline: string;
  /** Expanded plain-Korean 1~2 sentence explanation (no repetition!) */
  detail?: string;
  /** Backward-compat short context line if detail is absent */
  context?: string;
  accentWord?: string;
}

export interface CarouselSideBlock {
  title: string;
  bullets: string[];
}

export interface CarouselDeck {
  date: string;
  slug: string;
  brandName?: string;
  brandSubtitle?: string;
  coverTag: string;
  coverLine1: string;
  coverLine2Yellow: string;
  coverLead?: string;
  coverTeaser: string;
  coverImagePath?: string;
  coverCredit?: string;
  storyImagePath?: string;
  storyCredit?: string;
  slide2Badge: string;
  slide2Title: string;
  slide2Items: CarouselNumberedItem[];
  slide2Bridge: string;
  slide3Title: string;
  slide3Question: string;
  slide3Pro: CarouselSideBlock;
  slide3Con: CarouselSideBlock;
  slide3Note?: string;
  slide3Bridge: string;
  slide4Title: string;
  slide4Question: string;
  slide4Items: CarouselNumberedItem[];
  sources: string[];
  caption: string;
  hashtags: string[];
}

export const HEADLINE_FONT =
  '"GmarketSans", "Pretendard", "Noto Sans KR", sans-serif';

export const FONT_FAMILY =
  '"Pretendard", "Noto Sans KR", "Apple SD Gothic Neo", sans-serif';

export function getSceneDurationFrames(scene: ReelScene): number {
  const fallbackSec = Math.max(2.6, (scene.narration?.length || 18) / 6 + 0.6);
  const sec = scene.durationSec && scene.durationSec > 0 ? scene.durationSec : fallbackSec;
  return Math.max(45, Math.round(sec * FPS));
}

export function getTotalDurationFrames(storyboard: ReelStoryboard): number {
  if (!storyboard.scenes || storyboard.scenes.length === 0) {
    return 150;
  }
  return storyboard.scenes.reduce((acc, scene) => acc + getSceneDurationFrames(scene), 0);
}
