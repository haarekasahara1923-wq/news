import React from "react";
import {
  AbsoluteFill,
  Audio,
  Img,
  OffthreadVideo,
  Series,
  interpolate,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { DevanagariFontGate, MatraSafeText } from "../components/MatraSafeText";
import { BrandHeader } from "../components/BrandChrome";
import type { AspectRatio, BrandProps } from "../types";

export type VideoTemplateCode =
  | "V1"
  | "V2"
  | "V3"
  | "V4"
  | "V5"
  | "V6"
  | "V7"
  | "V8"
  | "V9"
  | "V10"
  | "V11"
  | "V12";

export interface SceneInput {
  id: string;
  kind: "image" | "video";
  url: string;
  durationSec: number;
  trimStartSec?: number;
  kenBurnsPreset?: "zoom_in" | "zoom_out" | "pan_left" | "none";
  caption?: string;
  fitMode?: "fit" | "fill";
  focalPoint?: { x: number; y: number };
  originalVolume?: number;
  mediaLabel?: "none" | "file_photo" | "symbolic";
}

export interface BlurBoxKeyframe {
  xPct: number;
  yPct: number;
  wPct: number;
  hPct: number;
  startSec: number;
  endSec: number;
}

export interface SubtitleCue {
  startSec: number;
  endSec: number;
  text: string;
}

export interface VideoProjectProps {
  templateCode: VideoTemplateCode;
  aspectRatio: AspectRatio;
  headline: string;
  subheadline?: string;
  tickerText: string;
  location?: string;
  dateText?: string;
  reporterName?: string;
  reporterPhotoUrl?: string;
  showReporterCredit?: boolean;
  speakerName?: string;
  speakerRole?: string;
  scenes: SceneInput[];
  voiceoverUrl?: string;
  musicUrl?: string;
  musicVolume?: number;
  subtitles?: SubtitleCue[];
  burnInSubtitles?: boolean;
  blurBoxes?: BlurBoxKeyframe[];
  brand: BrandProps;
}

const TEMPLATE_META: Record<
  VideoTemplateCode,
  { badge: string; accentBar: string; darkBg: string }
> = {
  V1: { badge: "BREAKING NEWS • बड़ी ख़बर", accentBar: "#dc2626", darkBg: "#090d16" },
  V2: { badge: "TOP HEADLINE • मुख्य समाचार", accentBar: "#1d4ed8", darkBg: "#0b1120" },
  V3: { badge: "GROUND REPORT • ग्राउंड रिपोर्ट", accentBar: "#f97316", darkBg: "#0f172a" },
  V4: { badge: "BYTE / INTERVIEW • बयान", accentBar: "#0284c7", darkBg: "#090d16" },
  V5: { badge: "PHOTO STORY • फ़ोटो स्टोरी", accentBar: "#7c3aed", darkBg: "#0f172a" },
  V6: { badge: "TOP 5 • आज की 5 बड़ी ख़बरें", accentBar: "#f97316", darkBg: "#090d16" },
  V7: { badge: "CITY NEWS • शहर की ख़बर", accentBar: "#0d9488", darkBg: "#0f172a" },
  V8: { badge: "CRIME / ALERT • सतर्कता", accentBar: "#991b1b", darkBg: "#030712" },
  V9: { badge: "POLITICS • राजनीति", accentBar: "#1e40af", darkBg: "#0f172a" },
  V10: { badge: "EDUCATION & JOBS • शिक्षा / रोज़गार", accentBar: "#059669", darkBg: "#062c22" },
  V11: { badge: "CULTURE / EVENT • संस्कृति", accentBar: "#d97706", darkBg: "#1c1008" },
  V12: { badge: "SPORTS / WEATHER • खेल / मौसम", accentBar: "#2563eb", darkBg: "#090d16" },
};

const SceneSlide: React.FC<{ scene: SceneInput }> = ({ scene }) => {
  const frame = useCurrentFrame();
  const { durationInFrames, fps } = useVideoConfig();

  const scale =
    scene.kenBurnsPreset === "zoom_out"
      ? interpolate(frame, [0, durationInFrames], [1.08, 1])
      : scene.kenBurnsPreset === "zoom_in"
        ? interpolate(frame, [0, durationInFrames], [1, 1.08])
        : 1;

  const objectPos = scene.focalPoint
    ? `${Math.round(scene.focalPoint.x * 100)}% ${Math.round(scene.focalPoint.y * 100)}%`
    : "50% 50%";

  return (
    <AbsoluteFill style={{ backgroundColor: "#0f172a", overflow: "hidden" }}>
      {scene.kind === "video" ? (
        <OffthreadVideo
          src={scene.url}
          startFrom={Math.round((scene.trimStartSec ?? 0) * fps)}
          volume={scene.originalVolume ?? 0.8}
          style={{
            width: "100%",
            height: "100%",
            objectFit: scene.fitMode === "fill" ? "cover" : "contain",
            objectPosition: objectPos,
          }}
        />
      ) : scene.fitMode === "fit" ? (
        <>
          <Img
            src={scene.url}
            style={{
              position: "absolute",
              inset: 0,
              width: "100%",
              height: "100%",
              objectFit: "cover",
              filter: "blur(24px) brightness(0.5)",
              transform: "scale(1.12)",
            }}
          />
          <Img
            src={scene.url}
            style={{
              position: "relative",
              width: "100%",
              height: "100%",
              objectFit: "contain",
              transform: `scale(${scale})`,
            }}
          />
        </>
      ) : (
        <Img
          src={scene.url}
          style={{
            width: "100%",
            height: "100%",
            objectFit: "cover",
            objectPosition: objectPos,
            transform: `scale(${scale})`,
          }}
        />
      )}

      {scene.mediaLabel && scene.mediaLabel !== "none" && (
        <div
          style={{
            position: "absolute",
            top: 16,
            right: 16,
            backgroundColor: "rgba(15,23,42,0.82)",
            color: "#ffffff",
            padding: "6px 14px",
            borderRadius: 6,
            fontSize: 18,
            fontWeight: 600,
          }}
        >
          {scene.mediaLabel === "file_photo" ? "फाइल फोटो" : "प्रतीकात्मक तस्वीर"}
        </div>
      )}

      {scene.caption && (
        <div
          style={{
            position: "absolute",
            bottom: 18,
            left: 20,
            right: 20,
            backgroundColor: "rgba(9, 13, 22, 0.78)",
            borderRadius: 10,
            padding: "8px 16px",
          }}
        >
          <MatraSafeText text={scene.caption} baseFontSize={24} maxLines={2} />
        </div>
      )}
    </AbsoluteFill>
  );
};

export const VideoTemplateEngine: React.FC<VideoProjectProps> = (props) => {
  const {
    templateCode,
    aspectRatio,
    headline,
    tickerText,
    location,
    dateText,
    reporterName,
    showReporterCredit = true,
    speakerName,
    speakerRole,
    scenes,
    voiceoverUrl,
    musicUrl,
    musicVolume = 0.18,
    subtitles = [],
    burnInSubtitles = true,
    blurBoxes = [],
    brand,
  } = props;

  const frame = useCurrentFrame();
  const { fps, width } = useVideoConfig();
  const currentSec = frame / fps;
  const meta = TEMPLATE_META[templateCode] ?? TEMPLATE_META.V1;
  const isPortrait = aspectRatio === "9:16";

  const tickerTranslate = interpolate(
    frame % 420,
    [0, 420],
    [width, -width * 1.5]
  );

  const activeSub = burnInSubtitles
    ? subtitles.find((s) => currentSec >= s.startSec && currentSec <= s.endSec)
    : undefined;

  const activeBlurs = blurBoxes.filter(
    (b) => currentSec >= b.startSec && currentSec <= b.endSec
  );

  return (
    <DevanagariFontGate>
      <AbsoluteFill
        style={{
          backgroundColor: meta.darkBg,
          fontFamily:
            '"Noto Sans Devanagari", "Mukta", "Hind", system-ui, sans-serif',
        }}
      >
        {voiceoverUrl && <Audio src={voiceoverUrl} />}
        {musicUrl && <Audio src={musicUrl} volume={musicVolume} />}

        {/* Media Stage */}
        <AbsoluteFill
          style={{
            padding: isPortrait
              ? "116px 28px 280px 28px"
              : "92px 44px 200px 44px",
          }}
        >
          <div
            style={{
              position: "relative",
              width: "100%",
              height: "100%",
              borderRadius: 18,
              overflow: "hidden",
              backgroundColor: "#0f172a",
            }}
          >
            {scenes.length > 0 ? (
              <Series>
                {scenes.map((sc) => (
                  <Series.Sequence
                    key={sc.id}
                    durationInFrames={Math.max(30, Math.round(sc.durationSec * fps))}
                  >
                    <SceneSlide scene={sc} />
                  </Series.Sequence>
                ))}
              </Series>
            ) : (
              <div
                style={{
                  width: "100%",
                  height: "100%",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "#64748b",
                  fontSize: 28,
                }}
              >
                ADD SCENES IN STEP 2
              </div>
            )}

            {/* Keyframed Blur Boxes burned into render */}
            {activeBlurs.map((b, i) => (
              <div
                key={i}
                style={{
                  position: "absolute",
                  left: `${b.xPct}%`,
                  top: `${b.yPct}%`,
                  width: `${b.wPct}%`,
                  height: `${b.hPct}%`,
                  backdropFilter: "blur(24px)",
                  WebkitBackdropFilter: "blur(24px)",
                  backgroundColor: "rgba(15, 23, 42, 0.35)",
                  borderRadius: 8,
                }}
              />
            ))}
          </div>
        </AbsoluteFill>

        {/* Header */}
        <div
          style={{
            position: "absolute",
            top: isPortrait ? 34 : 20,
            left: 36,
            right: 36,
          }}
        >
          <BrandHeader brand={brand} dateText={dateText} location={location} />
        </div>

        {/* Subtitle Zone */}
        {activeSub && (
          <div
            style={{
              position: "absolute",
              left: 48,
              right: 48,
              bottom: isPortrait ? 290 : 210,
              display: "flex",
              justifyContent: "center",
            }}
          >
            <div
              style={{
                backgroundColor: "rgba(9, 13, 22, 0.86)",
                padding: "8px 20px",
                borderRadius: 10,
                maxWidth: "90%",
              }}
            >
              <MatraSafeText
                text={activeSub.text}
                baseFontSize={28}
                textAlign="center"
                maxLines={2}
              />
            </div>
          </div>
        )}

        {/* Lower Third + Ticker */}
        <div
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            bottom: isPortrait ? 36 : 0,
            display: "flex",
            flexDirection: "column",
          }}
        >
          <div
            style={{
              margin: "0 32px 8px 32px",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
            }}
          >
            <span
              style={{
                backgroundColor: meta.accentBar,
                color: "#ffffff",
                padding: "6px 16px",
                borderRadius: 6,
                fontSize: 20,
                fontWeight: 800,
              }}
            >
              {meta.badge}
            </span>

            {templateCode === "V4" && speakerName ? (
              <span
                style={{
                  backgroundColor: "rgba(15,23,42,0.9)",
                  color: "#f8fafc",
                  padding: "6px 16px",
                  borderRadius: 6,
                  fontSize: 19,
                }}
              >
                {speakerName}
                {speakerRole ? ` (${speakerRole})` : ""}
              </span>
            ) : (
              showReporterCredit &&
              reporterName && (
                <span
                  style={{
                    backgroundColor: "rgba(15,23,42,0.9)",
                    color: "#f8fafc",
                    padding: "6px 16px",
                    borderRadius: 6,
                    fontSize: 19,
                  }}
                >
                  रिपोर्ट: {reporterName}
                </span>
              )
            )}
          </div>

          <div
            style={{
              margin: "0 32px 10px 32px",
              backgroundColor: "rgba(29, 78, 216, 0.94)",
              borderLeft: `8px solid ${brand.accentColor}`,
              borderRadius: 12,
              padding: "10px 22px",
            }}
          >
            <MatraSafeText
              text={headline}
              baseFontSize={isPortrait ? 36 : 34}
              maxLines={2}
            />
          </div>

          <div
            style={{
              backgroundColor: brand.accentColor,
              color: "#ffffff",
              height: 46,
              display: "flex",
              alignItems: "center",
              overflow: "hidden",
              whiteSpace: "nowrap",
              fontSize: 21,
              fontWeight: 700,
            }}
          >
            <div style={{ transform: `translateX(${tickerTranslate}px)` }}>
              {tickerText}
            </div>
          </div>
        </div>
      </AbsoluteFill>
    </DevanagariFontGate>
  );
};
