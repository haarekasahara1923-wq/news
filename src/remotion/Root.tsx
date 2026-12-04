import React from "react";
import { Composition, Still } from "remotion";
import { FlyerTemplate } from "./flyer/FlyerTemplate";
import { YtThumbnail, type YtThumbnailProps } from "./flyer/YtThumbnail";
import { V1BreakingNews } from "./video/V1BreakingNews";
import {
  VideoTemplateEngine,
  type VideoProjectProps,
} from "./video/VideoTemplateEngine";
import {
  EditorComposition,
  type EditorCompositionProps,
} from "./video/EditorComposition";
import { buildStarterVideoProject } from "../lib/video-timeline/presets";
import { getVideoDimensions } from "../lib/video-timeline/types";
import {
  DEFAULT_BRAND_PROPS,
  getDimensions,
  type FlyerProps,
  type VideoV1Props,
} from "./types";

const SAMPLE_FLYER_PROPS: FlyerProps = {
  templateCode: "F1",
  aspectRatio: "1:1",
  headline: "जयपुर में भारी बारिश के बाद कई इलाकों में जलभराव, प्रशासन अलर्ट पर",
  subheadline: "निचले इलाकों से लोगों को सुरक्षित स्थानों पर पहुंचाया गया",
  points: [
    "मुख्य मार्गों पर यातायात प्रभावित",
    "राहत और बचाव दल तैनात",
    "हेल्पलाइन नंबर जारी किए गए",
  ],
  location: "जयपुर",
  dateText: "01 दिसंबर 2026",
  reporterName: "गूंज डेस्क",
  showReporterCredit: true,
  fitMode: "fit",
  mediaLabel: "none",
  brand: DEFAULT_BRAND_PROPS,
};

const SAMPLE_VIDEO_PROPS: VideoV1Props = {
  aspectRatio: "9:16",
  headline: "जयपुर में तेज़ बारिश: मुख्य सड़कों पर भरा पानी, प्रशासन ने जारी किया अलर्ट",
  tickerText:
    "ताज़ा अपडेट: जयपुर और आसपास के क्षेत्रों में बारिश जारी • नागरिकों से सावधानी बरतने की अपील • गूंज न्यूज़ पर सबसे तेज़ ख़बरें",
  location: "जयपुर",
  dateText: "01 दिसंबर 2026",
  reporterName: "गूंज डेस्क",
  showReporterCredit: true,
  mediaLabel: "none",
  brand: DEFAULT_BRAND_PROPS,
};

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="GoonjVideoV1"
        component={V1BreakingNews as unknown as React.ComponentType<Record<string, unknown>>}
        durationInFrames={300}
        fps={30}
        width={1080}
        height={1920}
        defaultProps={SAMPLE_VIDEO_PROPS as unknown as Record<string, unknown>}
        calculateMetadata={({ props }) => {
          const p = props as unknown as VideoV1Props;
          const dims = getDimensions(p.aspectRatio ?? "9:16");
          return { width: dims.width, height: dims.height };
        }}
      />

      <Still
        id="GoonjFlyer"
        component={FlyerTemplate as unknown as React.ComponentType<Record<string, unknown>>}
        width={1080}
        height={1080}
        defaultProps={SAMPLE_FLYER_PROPS as unknown as Record<string, unknown>}
        calculateMetadata={({ props }) => {
          const p = props as unknown as FlyerProps;
          const dims = getDimensions(p.aspectRatio ?? "1:1");
          return { width: dims.width, height: dims.height };
        }}
      />

      <Composition
        id="GoonjVideoProject"
        component={VideoTemplateEngine as unknown as React.ComponentType<Record<string, unknown>>}
        durationInFrames={300}
        fps={30}
        width={1080}
        height={1920}
        defaultProps={{
          templateCode: "V1",
          aspectRatio: "9:16",
          headline: SAMPLE_VIDEO_PROPS.headline,
          tickerText: SAMPLE_VIDEO_PROPS.tickerText,
          scenes: [],
          brand: DEFAULT_BRAND_PROPS,
        } satisfies VideoProjectProps as unknown as Record<string, unknown>}
        calculateMetadata={({ props }) => {
          const p = props as unknown as VideoProjectProps;
          const dims = getDimensions(p.aspectRatio ?? "9:16");
          const totalSec = Math.max(
            5,
            (p.scenes ?? []).reduce((acc, s) => acc + (s.durationSec || 5), 0)
          );
          return {
            width: dims.width,
            height: dims.height,
            durationInFrames: Math.round(totalSec * 30),
          };
        }}
      />

      <Still
        id="GoonjYtThumb"
        component={YtThumbnail as unknown as React.ComponentType<Record<string, unknown>>}
        width={1280}
        height={720}
        defaultProps={{
          headline: SAMPLE_FLYER_PROPS.headline,
          badgeText: "बड़ी ख़बर",
          brand: DEFAULT_BRAND_PROPS,
        } satisfies YtThumbnailProps as unknown as Record<string, unknown>}
      />

      <Composition
        id="EditorComposition"
        component={EditorComposition as unknown as React.ComponentType<Record<string, unknown>>}
        durationInFrames={450}
        fps={30}
        width={1080}
        height={1920}
        defaultProps={{
          project: buildStarterVideoProject({ templateId: "V1", ratio: "9:16" }),
          useProxyMedia: false,
        } satisfies EditorCompositionProps as unknown as Record<string, unknown>}
        calculateMetadata={({ props }) => {
          const p = props as unknown as EditorCompositionProps;
          const dims = getVideoDimensions(p.project?.meta?.ratio ?? "9:16");
          const durSec = Math.max(5, p.project?.meta?.durationSec ?? 15);
          return {
            width: dims.width,
            height: dims.height,
            durationInFrames: Math.round(durSec * 30),
          };
        }}
      />
    </>
  );
};
